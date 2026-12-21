import { useCallback, useState } from 'react';
import { Calendar, CalendarCheck, Home, Loader2 } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { TopModeSwitcher } from '../components/TopModeSwitcher';
import { PublicAppHomeTab } from '../components/public/PublicAppHomeTab';
import { PublicBioTab } from '../components/public/PublicBioTab';
import { PublicBookingTab } from '../components/public/PublicBookingTab';
import { PublicMyBookingsTab } from '../components/public/PublicMyBookingsTab';
import { useTenant } from '../context/TenantContext';
import { useDynamicPwaMeta } from '../hooks/useDynamicPwaMeta';
import {
  buildPublicSearch,
  canHistoryGoBack,
  parsePublicNavState,
  type BookingAppTab,
  type BookingStep,
  type PublicSurface,
} from '../lib/navigationState';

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

  const standalone = isStandaloneApp();
  const { surface, appTab, bookingStep } = parsePublicNavState(location.search, standalone);
  const [preselectedServiceId, setPreselectedServiceId] = useState<string | null>(null);

  const navigatePublic = useCallback(
    (
      next: { surface: PublicSurface; appTab?: BookingAppTab; bookingStep?: BookingStep },
      replace = false
    ) => {
      const nextSearch = buildPublicSearch(location.search, next);
      if (nextSearch === location.search) return;
      navigate({ pathname: location.pathname, search: nextSearch }, { replace });
    },
    [location.pathname, location.search, navigate]
  );

  const handleStepBack = useCallback(() => {
    if (canHistoryGoBack()) {
      navigate(-1);
      return;
    }
    const fallbackStep: BookingStep = bookingStep === 'confirm' ? 'datetime' : 'services';
    navigatePublic({ surface: 'app', appTab: 'book', bookingStep: fallbackStep }, true);
  }, [bookingStep, navigate, navigatePublic]);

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
  cleanSearchParams.delete('tab');
  cleanSearchParams.delete('passo');
  const preservedQuery = cleanSearchParams.toString();
  const adminHref = `${basePath}/admin${preservedQuery ? `?${preservedQuery}` : ''}`;
  const customizeHref = `/${preservedQuery ? `?${preservedQuery}` : ''}`;

  const openBioSurface = () => {
    navigatePublic({ surface: 'bio' });
  };

  const openAppSurface = (tab: BookingAppTab = 'home') => {
    navigatePublic({ surface: 'app', appTab: tab });
  };

  const handleSelectServiceAndBook = (servicoId: string) => {
    setPreselectedServiceId(servicoId);
    try {
      window.sessionStorage.setItem(
        `agendabio_booking_draft_${studio.id}`,
        JSON.stringify({ selectedIds: [servicoId], selectedDate: '', selectedTime: '' })
      );
    } catch {
      // Ignora se sessionStorage não estiver disponível
    }
    navigatePublic({ surface: 'app', appTab: 'book', bookingStep: 'datetime' });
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
                onStartBooking={() => openAppSurface('book')}
                onSelectServiceAndBook={handleSelectServiceAndBook}
                onOpenMyBookings={() => openAppSurface('mine')}
                onOpenBio={!isDemo ? openBioSurface : undefined}
              />
            )}

            {appTab === 'book' && (
              <PublicBookingTab
                studio={studio}
                servicos={servicos}
                isDemo={isDemo}
                step={bookingStep}
                onChangeStep={(nextStep, opts) =>
                  navigatePublic(
                    { surface: 'app', appTab: 'book', bookingStep: nextStep },
                    Boolean(opts?.replace)
                  )
                }
                onStepBack={handleStepBack}
                preselectedServiceId={preselectedServiceId}
                onClearPreselection={() => setPreselectedServiceId(null)}
                onGoToMyBookings={(replace) =>
                  navigatePublic({ surface: 'app', appTab: 'mine' }, Boolean(replace))
                }
              />
            )}

            {appTab === 'mine' && (
              <PublicMyBookingsTab
                studio={studio}
                servicos={servicos}
                isDemo={isDemo}
                onBookNew={() => openAppSurface('book')}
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
              onClick={() => openAppSurface('home')}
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
              onClick={() => openAppSurface('book')}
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
              onClick={() => openAppSurface('mine')}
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
