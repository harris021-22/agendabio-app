import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Calendar,
  CalendarCheck,
  Clock,
  Home,
  LayoutGrid,
  Settings,
  Shield,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { AdminTab, BookingAppTab, BookingStep } from '../../lib/navigationState';
import { AdminAgendaTab } from '../admin/AdminAgendaTab';
import { AdminConfigTab } from '../admin/AdminConfigTab';
import { AdminHorariosTab } from '../admin/AdminHorariosTab';
import { AdminServicosTab } from '../admin/AdminServicosTab';
import { PublicAppHomeTab } from '../public/PublicAppHomeTab';
import { PublicBioTab } from '../public/PublicBioTab';
import { PublicBookingTab } from '../public/PublicBookingTab';
import { PublicMyBookingsTab } from '../public/PublicMyBookingsTab';
import { DemoPushNotificationCard } from './DemoPushNotificationCard';
import type { Servico, Studio } from '../../types/domain';

interface PresentationTourViewProps {
  studio: Studio;
  servicos: Servico[];
}

type TourStage = 'bio' | 'app' | 'admin';

const STAGE_COPY: Record<TourStage, { label: string; hint: string; nextLabel: string; icon: typeof LayoutGrid }> = {
  bio: {
    label: '1. Link na Bio',
    hint: 'Assim sua cliente te encontra no Instagram.',
    nextLabel: 'Ver App',
    icon: LayoutGrid,
  },
  app: {
    label: '2. App Cliente',
    hint: 'Explore lá embaixo: Início, Agendar e Meus horários.',
    nextLabel: 'Ver Painel',
    icon: Calendar,
  },
  admin: {
    label: '3. Seu Painel',
    hint: 'Explore lá embaixo: Agenda, Serviços, Horários e Ajustes.',
    nextLabel: 'Rever Bio',
    icon: Shield,
  },
};

export function PresentationTourView({ studio, servicos }: PresentationTourViewProps) {
  const { user, signInDemoUser } = useAuth();
  const [stage, setStage] = useState<TourStage>('bio');
  const [appTab, setAppTab] = useState<BookingAppTab>('home');
  const [bookingStep, setBookingStep] = useState<BookingStep>('services');
  const [preselectedServiceId, setPreselectedServiceId] = useState<string | null>(null);
  const [adminTab, setAdminTab] = useState<AdminTab>('agenda');
  const [showPushHint, setShowPushHint] = useState(true);

  // Autenticação demo silenciosa para a cliente ver "Meus horários" e concluir
  // agendamentos sem nenhuma tela de login interrompendo o preview.
  useEffect(() => {
    if (!user) {
      signInDemoUser({
        uid: 'demo-cliente-uid',
        nome: 'Mariana Souza',
        email: 'cliente@previa.app',
        whatsapp: '11999990000',
      });
    }
  }, [user, signInDemoUser]);

  const handleGoStage = (next: TourStage) => {
    setStage(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleNext = () => {
    if (stage === 'bio') handleGoStage('app');
    else if (stage === 'app') handleGoStage('admin');
    else handleGoStage('bio');
  };

  const handleSelectServiceAndBook = (servicoId: string) => {
    setPreselectedServiceId(servicoId);
    setAppTab('book');
    setBookingStep('datetime');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const meta = STAGE_COPY[stage];

  return (
    <div className={stage === 'bio' ? 'min-h-dvh pb-8' : 'min-h-dvh pb-20'}>
      {/* Barra superior limpa do tour guiado */}
      <div className="sticky top-0 z-50 border-b border-black/8 bg-white/95 px-3 py-2 backdrop-blur-md">
        <div className="mx-auto max-w-lg space-y-1.5">
          <div className="flex items-center gap-1.5">
            <div className="grid flex-1 grid-cols-3 gap-1 rounded-xl bg-zinc-100 p-0.5">
              {(['bio', 'app', 'admin'] as TourStage[]).map((key) => {
                const Icon = STAGE_COPY[key].icon;
                const active = stage === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleGoStage(key)}
                    className={`transition-surface flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] font-semibold ${
                      active ? 'shadow-2xs' : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--studio-primary)',
                            color: 'var(--studio-primary-fg)',
                          }
                        : undefined
                    }
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span className="truncate">{STAGE_COPY[key].label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleNext}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-50"
            >
              <span className="hidden sm:inline">{meta.nextLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="truncate px-1 text-center text-[11px] text-zinc-500">{meta.hint}</p>
        </div>
      </div>

      {/* PASSO 1: Link na Bio completo */}
      {stage === 'bio' && (
        <main className="mx-auto w-full max-w-lg px-4 pt-5">
          <PublicBioTab
            studio={studio}
            onStartBooking={() => {
              setAppTab('book');
              setBookingStep('services');
              handleGoStage('app');
            }}
            onOpenProcedures={() => {
              setAppTab('home');
              handleGoStage('app');
            }}
          />
        </main>
      )}

      {/* PASSO 2: App da Cliente 100% completo */}
      {stage === 'app' && (
        <>
          <main className="mx-auto w-full max-w-lg px-4 pt-5">
            {appTab === 'home' && (
              <PublicAppHomeTab
                studio={studio}
                servicos={servicos}
                isDemo
                uiStyle="editorial"
                onStartBooking={() => {
                  setAppTab('book');
                  setBookingStep('services');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                onSelectServiceAndBook={handleSelectServiceAndBook}
                onOpenMyBookings={() => {
                  setAppTab('mine');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                onOpenBio={() => handleGoStage('bio')}
              />
            )}

            {appTab === 'book' && (
              <PublicBookingTab
                studio={studio}
                servicos={servicos}
                isDemo
                uiStyle="editorial"
                step={bookingStep}
                onChangeStep={(nextStep) => {
                  setBookingStep(nextStep);
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                onStepBack={() =>
                  setBookingStep((cur) => (cur === 'confirm' ? 'datetime' : 'services'))
                }
                preselectedServiceId={preselectedServiceId}
                onClearPreselection={() => setPreselectedServiceId(null)}
                onGoToMyBookings={() => {
                  setAppTab('mine');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
              />
            )}

            {appTab === 'mine' && (
              <PublicMyBookingsTab
                studio={studio}
                servicos={servicos}
                isDemo
                onBookNew={() => {
                  setAppTab('book');
                  setBookingStep('services');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
              />
            )}
          </main>

          <nav
            aria-label="Navegação do aplicativo de agendamento"
            className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 backdrop-blur-xs"
          >
            <div className="mx-auto grid h-16 max-w-lg grid-cols-3">
              <button
                type="button"
                onClick={() => {
                  setAppTab('home');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
                style={{ color: appTab === 'home' ? 'var(--studio-primary)' : '#71717a' }}
              >
                <Home className="h-5 w-5" />
                Início
              </button>
              <button
                type="button"
                onClick={() => {
                  setAppTab('book');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
                style={{ color: appTab === 'book' ? 'var(--studio-primary)' : '#71717a' }}
              >
                <Calendar className="h-5 w-5" />
                Agendar
              </button>
              <button
                type="button"
                onClick={() => {
                  setAppTab('mine');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
                style={{ color: appTab === 'mine' ? 'var(--studio-primary)' : '#71717a' }}
              >
                <CalendarCheck className="h-5 w-5" />
                Meus horários
              </button>
            </div>
          </nav>
        </>
      )}

      {/* PASSO 3: Painel Admin 100% completo (sem login) */}
      {stage === 'admin' && (
        <>
          <header className="border-b border-zinc-200 bg-white/90">
            <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-zinc-900">{studio.nome}</p>
                <p className="text-xs text-zinc-500">Painel da administradora</p>
              </div>
              <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-600">
                Prévia interativa
              </span>
            </div>
          </header>

          <main className="mx-auto w-full max-w-2xl space-y-4 px-4 pt-5">
            {adminTab === 'agenda' && showPushHint && (
              <div className="relative">
                <DemoPushNotificationCard studio={studio} firstService={servicos[0]} compact />
                <button
                  type="button"
                  onClick={() => setShowPushHint(false)}
                  aria-label="Fechar exemplo de notificação"
                  className="absolute top-2 right-2 rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {adminTab === 'agenda' && <AdminAgendaTab studio={studio} servicos={servicos} />}
            {adminTab === 'servicos' && <AdminServicosTab servicos={servicos} />}
            {adminTab === 'horarios' && <AdminHorariosTab studio={studio} />}
            {adminTab === 'config' && <AdminConfigTab studio={studio} isDemo />}
          </main>

          <nav
            aria-label="Navegação administrativa"
            className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 backdrop-blur-xs"
          >
            <div className="mx-auto grid h-16 max-w-2xl grid-cols-4">
              <button
                type="button"
                onClick={() => {
                  setAdminTab('agenda');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
                style={{ color: adminTab === 'agenda' ? 'var(--studio-primary)' : '#71717a' }}
              >
                <Calendar className="h-5 w-5" />
                Agenda
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminTab('servicos');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
                style={{ color: adminTab === 'servicos' ? 'var(--studio-primary)' : '#71717a' }}
              >
                <Briefcase className="h-5 w-5" />
                Serviços
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminTab('horarios');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
                style={{ color: adminTab === 'horarios' ? 'var(--studio-primary)' : '#71717a' }}
              >
                <Clock className="h-5 w-5" />
                Horários
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminTab('config');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
                style={{ color: adminTab === 'config' ? 'var(--studio-primary)' : '#71717a' }}
              >
                <Settings className="h-5 w-5" />
                Ajustes
              </button>
            </div>
          </nav>
        </>
      )}
    </div>
  );
}
