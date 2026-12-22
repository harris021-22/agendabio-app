import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  Search,
} from 'lucide-react';
import { formatCurrencyBRL, formatDatePtShort, formatDurationPt } from '../../lib/formatters';
import { getDayOfWeekKey, getTodayBrtISO } from '../../lib/slots';
import { StudioAvatar } from '../StudioAvatar';
import type { Agendamento, Servico, Studio } from '../../types/domain';

interface PublicAppHomeTimelineProps {
  studio: Studio;
  servicos: Servico[];
  nextBooking: Agendamento | null;
  onStartBooking: () => void;
  onSelectServiceAndBook: (servicoId: string) => void;
  onOpenMyBookings: () => void;
  onOpenBio?: () => void;
}

export function PublicAppHomeTimeline({
  studio,
  servicos,
  nextBooking,
  onStartBooking,
  onSelectServiceAndBook,
  onOpenMyBookings,
  onOpenBio,
}: PublicAppHomeTimelineProps) {
  const [search, setSearch] = useState('');
  const activeServices = useMemo(() => servicos.filter((s) => s.ativo), [servicos]);
  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeServices;
    return activeServices.filter((s) => s.nome.toLowerCase().includes(q));
  }, [activeServices, search]);

  const expHoje = studio.expediente[getDayOfWeekKey(getTodayBrtISO())];
  const isOpen = Boolean(expHoje?.ativo);

  return (
    <div className="space-y-4 pb-10">
      {/* Header compacto com status de agenda */}
      <header className="flex items-center justify-between gap-3 rounded-3xl border border-zinc-200 bg-white p-4">
        <div className="flex min-w-0 items-center gap-3">
          <StudioAvatar name={studio.nome} logoUrl={studio.logoUrl} size="sm" />
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold text-zinc-900">{studio.nome}</h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
              <span
                className={`h-2 w-2 rounded-full ${isOpen ? 'bg-emerald-500' : 'bg-zinc-400'}`}
              />
              {isOpen ? `Agenda aberta · ${expHoje!.inicio}–${expHoje!.fim}` : 'Fechado hoje'}
            </p>
          </div>
        </div>
        {onOpenBio && (
          <button
            type="button"
            onClick={onOpenBio}
            className="shrink-0 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
          >
            Bio
          </button>
        )}
      </header>

      {/* Atalho direto para ver a linha do tempo */}
      <button
        type="button"
        onClick={onStartBooking}
        className="transition-surface flex w-full items-center justify-between gap-3 rounded-3xl p-4 text-left shadow-xs active:scale-[0.99]"
        style={{
          backgroundColor: 'var(--studio-primary)',
          color: 'var(--studio-primary-fg)',
        }}
      >
        <div>
          <p className="text-[11px] font-semibold opacity-80">Agenda semanal ao vivo</p>
          <p className="mt-0.5 text-base font-bold">Ver linha do tempo e agendar</p>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15">
          <ArrowRight className="h-5 w-5" />
        </span>
      </button>

      {nextBooking && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1 font-semibold text-emerald-800">
              <CalendarCheck className="h-3.5 w-3.5" />
              Próximo horário: {formatDatePtShort(nextBooking.data)} às {nextBooking.horaInicio}
            </p>
            <p className="truncate text-emerald-900/80">
              {nextBooking.servicos.map((s) => s.nome).join(' + ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenMyBookings}
            className="shrink-0 font-bold text-emerald-900 underline"
          >
            Abrir
          </button>
        </div>
      )}

      {/* Busca rápida + grade compacta */}
      <section className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar procedimento..."
            className="w-full rounded-2xl border border-zinc-200 bg-white py-2.5 pr-4 pl-10 text-sm outline-none focus:border-zinc-900"
          />
        </div>

        <div className="space-y-2">
          {filteredServices.length === 0 ? (
            <p className="rounded-2xl border border-zinc-200 bg-white py-6 text-center text-xs text-zinc-500">
              Nenhum procedimento encontrado para “{search}”.
            </p>
          ) : (
            filteredServices.map((srv) => (
              <button
                key={srv.id}
                type="button"
                onClick={() => onSelectServiceAndBook(srv.id)}
                className="transition-surface flex w-full items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3.5 text-left hover:border-zinc-300"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-zinc-900">{srv.nome}</p>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatDurationPt(srv.duracaoMinutos)}
                    </span>
                    <span>·</span>
                    <span className="tabular-nums font-bold text-zinc-900">
                      {formatCurrencyBRL(srv.preco)}
                    </span>
                  </p>
                </div>
                <span
                  className="shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--studio-secondary)',
                    color: 'var(--studio-primary)',
                  }}
                >
                  Agendar
                </span>
              </button>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
