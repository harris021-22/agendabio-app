import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarCheck,
  Clock,
  MapPin,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTenant } from '../../context/TenantContext';
import { formatCurrencyBRL, formatDatePtShort, formatDurationPt } from '../../lib/formatters';
import { getDayOfWeekKey, getTodayBrtISO } from '../../lib/slots';
import type { BookingUiStyle } from '../../lib/bookingTimeline';
import { PwaInstallBanner } from '../PwaInstallBanner';
import { PushNotificationBanner } from '../PushNotificationBanner';
import { StudioAvatar } from '../StudioAvatar';
import { PublicAppHomeEditorial } from './PublicAppHomeEditorial';
import { PublicAppHomeTimeline } from './PublicAppHomeTimeline';
import type { Agendamento, Servico, Studio } from '../../types/domain';

interface PublicAppHomeTabProps {
  studio: Studio;
  servicos: Servico[];
  isDemo?: boolean;
  uiStyle?: BookingUiStyle;
  onStartBooking: () => void;
  onSelectServiceAndBook: (servicoId: string) => void;
  onOpenMyBookings: () => void;
  onOpenBio?: () => void;
}

export function PublicAppHomeTab({
  studio,
  servicos,
  isDemo = false,
  uiStyle = 'editorial',
  onStartBooking,
  onSelectServiceAndBook,
  onOpenMyBookings,
  onOpenBio,
}: PublicAppHomeTabProps) {
  const { user } = useAuth();
  const { loadMeusAgendamentos } = useTenant();
  const [nextBooking, setNextBooking] = useState<Agendamento | null>(null);

  const activeServices = useMemo(() => servicos.filter((s) => s.ativo), [servicos]);

  const todayStatus = useMemo(() => {
    const todayIso = getTodayBrtISO();
    const dayKey = getDayOfWeekKey(todayIso);
    const exp = studio.expediente[dayKey];
    if (!exp || !exp.ativo) {
      return { open: false, label: 'Fechado hoje' };
    }
    return {
      open: true,
      label: `Aberto hoje · ${exp.inicio}–${exp.fim}`,
    };
  }, [studio.expediente]);

  useEffect(() => {
    let active = true;
    async function loadUpcoming() {
      if (!user) {
        setNextBooking(null);
        return;
      }
      try {
        const list = await loadMeusAgendamentos(user.uid);
        if (!active) return;
        const now = Date.now();
        const upcoming = list
          .filter((a) => a.status === 'confirmado' && a.timestampInicioMs >= now - 15 * 60 * 1000)
          .sort((a, b) => a.timestampInicioMs - b.timestampInicioMs)[0];
        setNextBooking(upcoming || null);
      } catch {
        if (active) setNextBooking(null);
      }
    }
    loadUpcoming();
    return () => {
      active = false;
    };
  }, [user, loadMeusAgendamentos]);

  const whatsappLink = studio.linksBio.find((l) => l.tipo === 'whatsapp');
  const mapsLink = studio.linksBio.find((l) => l.tipo === 'maps');

  if (uiStyle === 'editorial') {
    return (
      <PublicAppHomeEditorial
        studio={studio}
        servicos={servicos}
        onStartBooking={onStartBooking}
        onSelectServiceAndBook={onSelectServiceAndBook}
        onOpenBio={onOpenBio}
      />
    );
  }

  if (uiStyle === 'timeline') {
    return (
      <PublicAppHomeTimeline
        studio={studio}
        servicos={servicos}
        nextBooking={nextBooking}
        onStartBooking={onStartBooking}
        onSelectServiceAndBook={onSelectServiceAndBook}
        onOpenMyBookings={onOpenMyBookings}
        onOpenBio={onOpenBio}
      />
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Cabeçalho do App de Agendamento da Cliente */}
      <header className="flex items-center gap-3.5 rounded-3xl border border-zinc-200/90 bg-white p-4 shadow-xs">
        <StudioAvatar name={studio.nome} logoUrl={studio.logoUrl} size="md" />
        <div className="min-w-0 flex-1">
          <h1 className="text-[15px] font-bold leading-tight tracking-tight text-zinc-900">
            {studio.nome}
          </h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-zinc-600">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                todayStatus.open ? 'bg-emerald-500' : 'bg-zinc-400'
              }`}
            />
            <span>{todayStatus.label}</span>
          </p>
        </div>
        {onOpenBio && (
          <button
            type="button"
            onClick={onOpenBio}
            className="transition-surface shrink-0 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
          >
            Ver Bio
          </button>
        )}
      </header>

      {/* Banner principal de agendamento */}
      <section
        className="rounded-3xl p-5 shadow-xs"
        style={{
          backgroundColor: 'var(--studio-primary)',
          color: 'var(--studio-primary-fg)',
        }}
      >
        <div className="flex items-center gap-2 text-xs font-semibold opacity-85">
          <Sparkles className="h-3.5 w-3.5" />
          Agendamento online em tempo real
        </div>
        <h2 className="mt-1.5 text-xl font-bold leading-snug">
          Reserve seu próximo horário sem esperar resposta
        </h2>
        <p className="mt-1 text-xs leading-relaxed opacity-85">
          Veja os horários livres na hora, escolha seus procedimentos e receba lembrete automático.
        </p>

        <button
          type="button"
          onClick={onStartBooking}
          className="transition-surface mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3.5 text-sm font-bold text-zinc-900 shadow-xs hover:bg-zinc-50 active:scale-[0.99]"
        >
          <Calendar className="h-4 w-4" />
          Agendar agora
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      {/* Instalação do app do estúdio + Notificações para a cliente */}
      <section aria-label="Aplicativo e notificações" className="space-y-2.5">
        <PwaInstallBanner studioName={studio.nome} mode="public" compact />
        <PushNotificationBanner studio={studio} mode="public" isDemo={isDemo} compact />
      </section>

      {/* Próximo agendamento da cliente logada (se houver) */}
      {nextBooking && (
        <section className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CalendarCheck className="h-4 w-4" />
              Seu próximo horário
            </span>
            <button
              type="button"
              onClick={onOpenMyBookings}
              className="text-xs font-semibold underline"
              style={{ color: 'var(--studio-primary)' }}
            >
              Ver meus horários
            </button>
          </div>
          <p className="tabular-nums mt-2 text-sm font-bold text-zinc-900">
            {formatDatePtShort(nextBooking.data)} · {nextBooking.horaInicio} às {nextBooking.horaFim}
          </p>
          <p className="mt-0.5 truncate text-xs text-zinc-600">
            {nextBooking.servicos.map((s) => s.nome).join(' + ')}
          </p>
        </section>
      )}

      {/* Catálogo rápido de serviços */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-bold text-zinc-900">Serviços disponíveis</h2>
          <button
            type="button"
            onClick={onStartBooking}
            className="text-xs font-semibold"
            style={{ color: 'var(--studio-primary)' }}
          >
            Combinar vários
          </button>
        </div>

        <div className="space-y-2.5">
          {activeServices.map((srv) => (
            <div
              key={srv.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-xs"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-zinc-900">{srv.nome}</p>
                <p className="mt-1 flex items-center gap-3 text-xs text-zinc-600">
                  <span className="tabular-nums font-bold text-zinc-900">
                    {formatCurrencyBRL(srv.preco)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDurationPt(srv.duracaoMinutos)}
                  </span>
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSelectServiceAndBook(srv.id)}
                className="transition-surface shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--studio-secondary)',
                  color: 'var(--studio-primary)',
                }}
              >
                Reservar
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Atalhos rápidos de contato e instalação PWA */}
      {(whatsappLink || mapsLink) && (
        <section className="grid grid-cols-2 gap-2.5">
          {whatsappLink && (
            <a
              href={whatsappLink.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-3 py-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              WhatsApp
            </a>
          )}
          {mapsLink && (
            <a
              href={mapsLink.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-3 py-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
            >
              <MapPin className="h-4 w-4 text-zinc-700" />
              Como chegar
            </a>
          )}
        </section>
      )}
    </div>
  );
}
