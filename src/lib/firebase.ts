import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getFunctions, type Functions } from 'firebase/functions';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { resolveFirebaseAuthDomain } from './authDomain';

const defaultAuthDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '';
const runtimeHostname =
  typeof window !== 'undefined' ? window.location.hostname : undefined;

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: resolveFirebaseAuthDomain(runtimeHostname, defaultAuthDomain),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let app: FirebaseApp | null = null;
let appCheck: AppCheck | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let functions: Functions | null = null;
let googleProvider: GoogleAuthProvider | null = null;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

  const recaptchaSiteKey = (import.meta.env.VITE_FIREBASE_RECAPTCHA_KEY || '').trim();
  if (typeof window !== 'undefined' && recaptchaSiteKey) {
    try {
      appCheck = initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch {
      // Evita que erro de inicialização repetida (HMR) bloqueie o app
    }
  }

  auth = getAuth(app);
  auth.languageCode = 'pt-BR';
  db = getFirestore(app);
  functions = getFunctions(app, 'southamerica-east1');
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });
}

export { app, appCheck, auth, db, functions, googleProvider };

const FCM_SW_SCOPE = '/firebase-cloud-messaging-push-scope';
const FCM_SW_VERSION = '3';

function buildMessagingSwUrl(): string {
  const swParams = new URLSearchParams({
    apiKey: firebaseConfig.apiKey,
    authDomain: firebaseConfig.authDomain,
    projectId: firebaseConfig.projectId,
    storageBucket: firebaseConfig.storageBucket,
    messagingSenderId: firebaseConfig.messagingSenderId,
    appId: firebaseConfig.appId,
    swv: FCM_SW_VERSION,
  });
  return `/firebase-messaging-sw.js?${swParams.toString()}`;
}

async function waitForServiceWorkerActive(registration: ServiceWorkerRegistration): Promise<void> {
  if (registration.active && !registration.installing && !registration.waiting) {
    return;
  }
  await new Promise<void>((resolve) => {
    const sw = registration.installing || registration.waiting;
    if (!sw) {
      resolve();
      return;
    }
    const timer = window.setTimeout(resolve, 4000);
    sw.addEventListener('statechange', () => {
      if (sw.state === 'activated' || sw.state === 'redundant') {
        window.clearTimeout(timer);
        resolve();
      }
    });
  });
}

async function registerMessagingServiceWorker(): Promise<ServiceWorkerRegistration> {
  // Remove registros antigos do firebase-messaging-sw.js fora do escopo isolado
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      regs
        .filter((reg) => {
          const scriptUrl = reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || '';
          return (
            scriptUrl.includes('firebase-messaging-sw.js') &&
            !reg.scope.includes(FCM_SW_SCOPE)
          );
        })
        .map((reg) => reg.unregister().catch(() => false))
    );
  } catch {
    // Ignora caso o navegador restrinja leitura de registros
  }

  const registration = await navigator.serviceWorker.register(buildMessagingSwUrl(), {
    scope: FCM_SW_SCOPE,
  });

  await registration.update().catch(() => undefined);
  await waitForServiceWorkerActive(registration);
  return registration;
}

/**
 * Atualiza silenciosamente o Service Worker do FCM em aparelhos que já deram permissão,
 * garantindo que correções de ícone/notificação cheguem sem exigir novo clique.
 */
export async function refreshMessagingServiceWorkerIfGranted(): Promise<string | null> {
  if (!isFirebaseConfigured || !app) return null;
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return null;
  }
  if (Notification.permission !== 'granted') return null;

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) return null;

  const supported = await isSupported().catch(() => false);
  if (!supported) return null;

  try {
    const registration = await registerMessagingServiceWorker();
    const messaging = getMessaging(app);
    return (await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration })) || null;
  } catch {
    return null;
  }
}

/**
 * Solicita permissão de notificações e obtém token FCM via Service Worker dedicado.
 */
export async function requestFcmToken(): Promise<{
  token: string | null;
  error?: string;
}> {
  if (!isFirebaseConfigured || !app) {
    return {
      token: null,
      error: 'Firebase não configurado neste ambiente.',
    };
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      token: null,
      error: 'Este navegador não suporta notificações push.',
    };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return {
      token: null,
      error:
        'Notificações push não disponíveis neste navegador. No iPhone, instale o app na Tela de Início primeiro.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      token: null,
      error: 'Permissão de notificação recusada no navegador.',
    };
  }

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) {
    return {
      token: null,
      error: 'Chave VAPID (VITE_FIREBASE_VAPID_KEY) não configurada.',
    };
  }

  try {
    const registration = await registerMessagingServiceWorker();
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      return { token: null, error: 'Não foi possível gerar o token de notificação.' };
    }

    return { token };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao registrar notificações.';
    return { token: null, error: message };
  }
}
