import { useEffect, useState } from 'react';
import { Calendar, CalendarCheck, Home, Loader2 } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { TopModeSwitcher } from '../components/TopModeSwitcher';
import { PublicAppHomeTab } from '../components/public/PublicAppHomeTab';
import { PublicBioTab } from '../components/public/PublicBioTab';
import { PublicBookingTab } from '../components/public/PublicBookingTab';
import { PublicMyBookingsTab } from '../components/public/PublicMyBookingsTab';
import { useTenant } from '../context/TenantContext';
import { useDynamicPwaMeta } from '../hooks/useDynamicPwaMeta';

type PublicSurface = 'bio' | 'app';
type BookingAppTab = 'home' | 'book' | 'mine';

function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean(nav.standalone)
  );
}

export function PublicStudioApp() {
  const { resolution, studio, servicos, loading, error, isDemo, basePath } = useTenant();
  const location = useLocation();
  const navigate = useNavigate();

  const abaParam = new URLSearchParams(location.search).get('aba');
  const initialSurface: PublicSurface =
    abaParam === 'agendar'
      ? 'app'
      : abaParam === 'bio'
        ? 'bio'
        : isStandaloneApp()
          ? 'app'
          : 'bio';

  const [surface, setSurface] = useState<PublicSurface>(initialSurface);
  const [appTab, setAppTab] = useState<BookingAppTab>('home');
  const [preselectedServiceId, setPreselectedServiceId] = useState<string | null>(null);

  useEffect(() => {
    const aba = new URLSearchParams(location.search).get('aba');
    if (aba === 'agendar') {
      setSurface('app');
      setAppTab('home');
    } else if (aba === 'bio') {
      setSurface('bio');
    }
  }, [location.search]);

  useDynamicPwaMeta(resolution, studio, 'public');

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <div className="flex items-center gap-2.5 text-sm text-zinc-600">
          <Loader2 className="h-5 w-5 animate-spin" />
          Carregando estúdio...
        </div>
      </div>
    );
  }

  if (error || !studio) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-xs">
          <h1 className="text-lg font-bold text-zinc-900">Estúdio não encontrado</h1>
          <p className="mt-2 text-sm text-zinc-600">
            {error || 'Verifique o endereço digitado e tente novamente.'}
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex rounded-2xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white"
          >
            Ir para página inicial
          </Link>
        </div>
      </div>
    );
  }

  const cleanSearchParams = new URLSearchParams(location.search);
  cleanSearchParams.delete('aba');
  const preservedQuery = cleanSearchParams.toString();
  const adminHref = `${basePath}/admin${preservedQuery ? `?${preservedQuery}` : ''}`;
  const customizeHref = `/${preservedQuery ? `?${preservedQuery}` : ''}`;

  const openBioSurface = () => {
    setSurface('bio');
  };

  const openAppSurface = (tab: BookingAppTab = 'home') => {
    setSurface('app');
    setAppTab(tab);
  };

  return (
    <div className={surface === 'app' ? 'min-h-dvh pb-20' : 'min-h-dvh pb-6'}>
      {isDemo && (
        <TopModeSwitcher
          activeView={surface === 'bio' ? 'bio' : 'book'}
          onSelectBio={openBioSurface}
          onSelectBook={() => openAppSurface('home')}
          onSelectAdmin={() => navigate(adminHref)}
          onCustomizeDemo={() => navigate(customizeHref)}
        />
      )}

      <main className="mx-auto w-full max-w-lg px-4 pt-5">
        {surface === 'bio' ? (
          <PublicBioTab
            studio={studio}
            onStartBooking={() => openAppSurface('book')}
            onOpenProcedures={() => openAppSurface('home')}
          />
        ) : (
          <>
            {appTab === 'home' && (
              <PublicAppHomeTab
                studio={studio}
                servicos={servicos}
                isDemo={isDemo}
                onStartBooking={() => setAppTab('book')}
                onSelectServiceAndBook={(servicoId) => {
                  setPreselectedServiceId(servicoId);
                  setAppTab('book');
                }}
                onOpenMyBookings={() => setAppTab('mine')}
                onOpenBio={!isDemo ? openBioSurface : undefined}
              />
            )}

            {appTab === 'book' && (
              <PublicBookingTab
                studio={studio}
                servicos={servicos}
                isDemo={isDemo}
                preselectedServiceId={preselectedServiceId}
                onClearPreselection={() => setPreselectedServiceId(null)}
                onGoToMyBookings={() => setAppTab('mine')}
              />
            )}

            {appTab === 'mine' && (
              <PublicMyBookingsTab
                studio={studio}
                isDemo={isDemo}
                onBookNew={() => setAppTab('book')}
              />
            )}
          </>
        )}
      </main>

      {/* Navegação inferior exclusiva do App de Agendamento da Cliente */}
      {surface === 'app' && (
        <nav
          aria-label="Navegação do aplicativo de agendamento"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 backdrop-blur-xs"
        >
          <div className="mx-auto grid h-16 max-w-lg grid-cols-3">
            <button
              type="button"
              onClick={() => setAppTab('home')}
              className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
              style={{
                color: appTab === 'home' ? 'var(--studio-primary)' : '#71717a',
              }}
            >
              <Home className="h-5 w-5" />
              Início
            </button>

            <button
              type="button"
              onClick={() => setAppTab('book')}
              className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
              style={{
                color: appTab === 'book' ? 'var(--studio-primary)' : '#71717a',
              }}
            >
              <Calendar className="h-5 w-5" />
              Agendar
            </button>

            <button
              type="button"
              onClick={() => setAppTab('mine')}
              className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
              style={{
                color: appTab === 'mine' ? 'var(--studio-primary)' : '#71717a',
              }}
            >
              <CalendarCheck className="h-5 w-5" />
              Meus horários
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
