export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaInstallState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  installed: boolean;
}

const state: PwaInstallState = {
  deferredPrompt: null,
  installed: false,
};

const listeners = new Set<(next: PwaInstallState) => void>();

function notify() {
  const snapshot = { ...state };
  listeners.forEach((cb) => cb(snapshot));
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    state.deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    state.installed = true;
    state.deferredPrompt = null;
    notify();
  });

  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => {
      const path = window.location.pathname;
      const isMasterRoute = /^\/master(\/|$)/.test(path);
      const isAdminRoute = /\/admin\/?$/.test(path);
      if (isMasterRoute) {
        navigator.serviceWorker
          .register('/sw-admin.js', { scope: '/master' })
          .catch(() => {});
      } else if (isAdminRoute) {
        const adminScope = path.endsWith('/') ? path : `${path}/`;
        navigator.serviceWorker
          .register('/sw-admin.js', { scope: adminScope })
          .catch(() => {});
      } else {
        navigator.serviceWorker
          .register('/sw.js', { scope: '/' })
          .catch(() => {});
      }
    });
  }
}

export function getPwaInstallState(): PwaInstallState {
  return { ...state };
}

export function subscribePwaInstall(cb: (next: PwaInstallState) => void): () => void {
  listeners.add(cb);
  cb({ ...state });
  return () => {
    listeners.delete(cb);
  };
}

export async function triggerNativePwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!state.deferredPrompt) return 'unavailable';
  await state.deferredPrompt.prompt();
  const choice = await state.deferredPrompt.userChoice;
  state.deferredPrompt = null;
  if (choice.outcome === 'accepted') {
    state.installed = true;
  }
  notify();
  return choice.outcome;
}
