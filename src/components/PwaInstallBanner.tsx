import { useEffect, useState } from 'react';
import { Download, Share, PlusSquare, X, Smartphone } from 'lucide-react';
import type { AppMode } from '../types/domain';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaInstallBannerProps {
  studioName: string;
  mode: AppMode;
  compact?: boolean;
}

function detectIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return isIos;
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean(nav.standalone)
  );
}

export function PwaInstallBanner({ studioName, mode, compact = false }: PwaInstallBannerProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosModal, setShowIosModal] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [installed, setInstalled] = useState(false);

  const isIos = detectIosSafari();
  const standalone = isStandaloneMode();

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const appInstalledHandler = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', appInstalledHandler);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', appInstalledHandler);
    };
  }, []);

  if (standalone || installed || dismissed) return null;
  if (!deferredPrompt && !isIos) return null;

  const appLabel = mode === 'admin' ? `Admin - ${studioName}` : studioName;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    if (isIos) {
      setShowIosModal(true);
    }
  };

  return (
    <>
      <div
        className={`flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white ${
          compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'
        } shadow-xs`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: 'var(--studio-secondary)',
              color: 'var(--studio-primary)',
            }}
          >
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-zinc-900">
              Instalar app {mode === 'admin' ? 'do painel' : 'do estúdio'}
            </p>
            <p className="truncate text-xs text-zinc-500">
              Acesso rápido na tela inicial para {appLabel}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleInstallClick}
            className="transition-surface inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--studio-primary)',
              color: 'var(--studio-primary-fg)',
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Instalar
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Fechar aviso de instalação"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showIosModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-zinc-900">
                  Instalar no iPhone / Safari
                </h3>
                <p className="mt-1 text-sm text-zinc-600">
                  Adicione <strong>{appLabel}</strong> à Tela de Início em 3 passos simples:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIosModal(false)}
                aria-label="Fechar"
                className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ol className="space-y-3 text-sm text-zinc-700">
              <li className="flex items-start gap-3 rounded-xl bg-zinc-50 p-3">
                <Share className="mt-0.5 h-5 w-5 shrink-0 text-zinc-700" />
                <span>
                  1. Toque no ícone de <strong>Compartilhar</strong> na barra inferior do Safari.
                </span>
              </li>
              <li className="flex items-start gap-3 rounded-xl bg-zinc-50 p-3">
                <PlusSquare className="mt-0.5 h-5 w-5 shrink-0 text-zinc-700" />
                <span>
                  2. Role a lista e escolha <strong>Adicionar à Tela de Início</strong>.
                </span>
              </li>
              <li className="rounded-xl bg-zinc-50 p-3">
                3. Confirme tocando em <strong>Adicionar</strong> e abra o app pelo ícone criado.
              </li>
            </ol>

            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
              Importante: no iOS, o recebimento de notificações de lembrete só funciona depois de instalar o app na Tela de Início e abri-lo por lá.
            </p>

            <button
              type="button"
              onClick={() => setShowIosModal(false)}
              className="mt-5 w-full rounded-xl py-3 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--studio-primary)',
                color: 'var(--studio-primary-fg)',
              }}
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
}
