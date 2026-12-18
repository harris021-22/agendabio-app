import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCircle2, Loader2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTenant } from '../context/TenantContext';
import { refreshMessagingServiceWorkerIfGranted, requestFcmToken } from '../lib/firebase';
import type { AppMode, Studio } from '../types/domain';
import { AuthModal } from './public/AuthModal';

interface PushNotificationBannerProps {
  studio: Studio;
  mode: AppMode;
  isDemo: boolean;
  compact?: boolean;
  hideWhenEnabled?: boolean;
}

function getSyncKey(studioId: string, mode: AppMode, uid?: string): string {
  return `agendabio_push_v3_${studioId}_${mode}_${uid || 'anon'}`;
}

export function PushNotificationBanner({
  studio,
  mode,
  isDemo,
  compact = false,
  hideWhenEnabled = true,
}: PushNotificationBannerProps) {
  const { user, saveUserFcmToken } = useAuth();
  const { salvarAdminFcmToken } = useTenant();

  const [status, setStatus] = useState<'idle' | 'loading' | 'enabled' | 'denied' | 'error'>('idle');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const refreshedKeyRef = useRef<string | null>(null);

  const browserPermission =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'default';

  useEffect(() => {
    if (browserPermission === 'denied') {
      setStatus('denied');
      return;
    }
    if (browserPermission === 'granted' && typeof window !== 'undefined') {
      const synced = window.localStorage.getItem(getSyncKey(studio.id, mode, user?.uid));
      if (synced === '1') {
        setStatus('enabled');
      }
      if (!isDemo && user) {
        const refreshKey = getSyncKey(studio.id, mode, user.uid);
        if (refreshedKeyRef.current === refreshKey) return;
        refreshedKeyRef.current = refreshKey;
        let cancelled = false;
        void refreshMessagingServiceWorkerIfGranted().then(async (freshToken) => {
          if (cancelled || !freshToken) return;
          if (mode === 'admin') {
            await salvarAdminFcmToken(freshToken).catch(() => undefined);
          } else {
            await saveUserFcmToken(freshToken).catch(() => undefined);
          }
          window.localStorage.setItem(refreshKey, '1');
          if (!cancelled) setStatus('enabled');
        });
        return () => {
          cancelled = true;
        };
      }
    }
  }, [browserPermission, isDemo, studio.id, mode, user, salvarAdminFcmToken, saveUserFcmToken]);

  if (dismissed) return null;
  if (hideWhenEnabled && status === 'enabled') return null;

  const activatePushForUser = async (targetUid?: string) => {
    if (isDemo) {
      setStatus('enabled');
      setFeedback(
        mode === 'admin'
          ? 'Notificações da administradora simuladas na prévia.'
          : 'Lembretes de agendamento simulados na prévia.'
      );
      return;
    }

    setStatus('loading');
    setFeedback(null);
    const { token, error } = await requestFcmToken();
    if (!token) {
      const deniedNow =
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'denied';
      setStatus(deniedNow ? 'denied' : 'error');
      setFeedback(error || 'Não foi possível ativar as notificações neste aparelho.');
      return;
    }

    if (mode === 'admin') {
      await salvarAdminFcmToken(token);
      setFeedback('Alertas ativos! Você será avisada sobre novos agendamentos e cancelamentos.');
    } else {
      await saveUserFcmToken(token);
      setFeedback('Notificações ativas! Você receberá lembretes dos seus horários.');
    }

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(getSyncKey(studio.id, mode, targetUid || user?.uid), '1');
    }
    setStatus('enabled');
  };

  const handleClick = async () => {
    if (mode === 'public' && !user && !isDemo) {
      setAuthModalOpen(true);
      return;
    }
    await activatePushForUser(user?.uid);
  };

  return (
    <>
      <div
        className={`flex items-start justify-between gap-3 rounded-2xl border border-zinc-200 bg-white ${
          compact ? 'px-3.5 py-2.5' : 'p-4'
        } shadow-xs`}
      >
        <div className="flex min-w-0 items-start gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: 'var(--studio-secondary)',
              color: 'var(--studio-primary)',
            }}
          >
            {status === 'enabled' ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : (
              <Bell className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-900">
              {status === 'enabled'
                ? 'Notificações ativadas'
                : mode === 'admin'
                  ? 'Notificações da administradora'
                  : 'Permitir notificações'}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {status === 'denied'
                ? 'Notificações bloqueadas neste navegador. Libere no ícone de cadeado da barra de endereço.'
                : feedback ||
                  (mode === 'admin'
                    ? 'Receba aviso imediato quando uma cliente agendar ou cancelar.'
                    : 'Receba confirmação e lembrete automático antes do seu horário.')}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {status !== 'enabled' && status !== 'denied' && (
            <button
              type="button"
              onClick={handleClick}
              disabled={status === 'loading'}
              className="transition-surface inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-60"
              style={{
                backgroundColor: 'var(--studio-primary)',
                color: 'var(--studio-primary-fg)',
              }}
            >
              {status === 'loading' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Bell className="h-3.5 w-3.5" />
              )}
              Permitir
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Fechar aviso de notificações"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {authModalOpen && (
        <AuthModal
          open={authModalOpen}
          isDemo={isDemo}
          subtitle="Entre rapidamente para vincular os lembretes deste aparelho à sua conta."
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={async (profile) => {
            setAuthModalOpen(false);
            await activatePushForUser(profile.uid);
          }}
        />
      )}
    </>
  );
}
