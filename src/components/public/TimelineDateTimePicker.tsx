import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Coffee, Loader2, Lock } from 'lucide-react';
import { buildDayTimelineBlocks, buildWeekBuckets } from '../../lib/bookingTimeline';
import { formatDatePtLong, formatDurationPt } from '../../lib/formatters';
import { getTodayBrtISO, type DayOption } from '../../lib/slots';
import type { DisponibilidadeDia, Expediente } from '../../types/domain';

interface TimelineDateTimePickerProps {
  dayOptions: DayOption[];
  selectedDate: string;
  onSelectDate: (dateStr: string, monthKey: string) => void;
  selectedTime: string;
  onSelectTime: (slot: string) => void;
  expediente: Expediente;
  intervaloGradeMinutos: number;
  totalDuracao: number;
  disponibilidade: DisponibilidadeDia | null;
  availableSlots: string[];
  loadingSlots: boolean;
}

export function TimelineDateTimePicker({
  dayOptions,
  selectedDate,
  onSelectDate,
  selectedTime,
  onSelectTime,
  expediente,
  intervaloGradeMinutos,
  totalDuracao,
  disponibilidade,
  availableSlots,
  loadingSlots,
}: TimelineDateTimePickerProps) {
  const todayIso = getTodayBrtISO();
  const weekBuckets = useMemo(
    () => buildWeekBuckets(dayOptions, todayIso),
    [dayOptions, todayIso]
  );

  const [weekIdx, setWeekIdx] = useState(0);
  const [onlyFree, setOnlyFree] = useState(false);

  // Sincroniza a semana visível com a data selecionada
  useEffect(() => {
    if (!selectedDate || weekBuckets.length === 0) return;
    const found = weekBuckets.findIndex((b) =>
      b.days.some((d) => d.dateStr === selectedDate)
    );
    if (found >= 0) setWeekIdx(found);
  }, [selectedDate, weekBuckets]);

  const activeWeek = weekBuckets[weekIdx] || weekBuckets[0];

  const blocks = useMemo(
    () =>
      buildDayTimelineBlocks({
        dateStr: selectedDate,
        expediente,
        intervaloGradeMinutos,
        duracaoTotalMinutos: totalDuracao,
        disponibilidade,
        availableSlots,
      }),
    [selectedDate, expediente, intervaloGradeMinutos, totalDuracao, disponibilidade, availableSlots]
  );

  const visibleBlocks = onlyFree ? blocks.filter((b) => b.kind === 'free') : blocks;

  return (
    <div className="space-y-4">
      {/* Calendário semanal (Seg–Dom) */}
      {activeWeek && (
        <div className="rounded-3xl border border-zinc-200 bg-white p-3.5">
          <div className="mb-3 flex items-center justify-between px-1">
            <button
              type="button"
              disabled={weekIdx <= 0}
              onClick={() => setWeekIdx((i) => Math.max(0, i - 1))}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 text-zinc-700 hover:bg-zinc-50 disabled:opacity-30"
              aria-label="Semana anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-bold text-zinc-800">{activeWeek.label}</span>
            <button
              type="button"
              disabled={weekIdx >= weekBuckets.length - 1}
              onClick={() => setWeekIdx((i) => Math.min(weekBuckets.length - 1, i + 1))}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 text-zinc-700 hover:bg-zinc-50 disabled:opacity-30"
              aria-label="Próxima semana"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {activeWeek.days.map((day) => {
              const active = day.dateStr === selectedDate;
              return (
                <button
                  key={day.dateStr}
                  type="button"
                  disabled={!day.isSelectable}
                  onClick={() => onSelectDate(day.dateStr, day.dateStr.slice(0, 7))}
                  className={`transition-surface flex flex-col items-center rounded-2xl border py-2 text-center ${
                    day.isSelectable
                      ? 'hover:bg-zinc-50'
                      : 'cursor-not-allowed border-transparent bg-zinc-50/70 text-zinc-300'
                  }`}
                  style={
                    active
                      ? {
                          borderColor: 'var(--studio-primary)',
                          backgroundColor: 'var(--studio-primary)',
                          color: 'var(--studio-primary-fg)',
                        }
                      : day.isToday && day.isSelectable
                        ? {
                            borderColor: 'color-mix(in srgb, var(--studio-primary) 50%, transparent)',
                            color: 'var(--studio-primary)',
                          }
                        : undefined
                  }
                >
                  <span className="text-[10px] font-medium opacity-80">{day.weekdayShort}</span>
                  <span className="tabular-nums mt-0.5 text-sm font-bold leading-none">
                    {day.dayNumber}
                  </span>
                  {day.isToday && (
                    <span
                      className="mt-1 h-1 w-1 rounded-full"
                      style={{
                        backgroundColor: active
                          ? 'var(--studio-primary-fg)'
                          : 'var(--studio-primary)',
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Linha do tempo visual do dia */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
          <div>
            <p className="text-sm font-bold capitalize text-zinc-900">
              {selectedDate ? formatDatePtLong(selectedDate) : 'Escolha um dia'}
            </p>
            <p className="text-[11px] text-zinc-500">
              {availableSlots.length} {availableSlots.length === 1 ? 'horário livre' : 'horários livres'} para{' '}
              {formatDurationPt(totalDuracao)}
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setOnlyFree(false)}
              className={`rounded-lg px-2.5 py-1 transition ${
                !onlyFree ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-500'
              }`}
            >
              Completa
            </button>
            <button
              type="button"
              onClick={() => setOnlyFree(true)}
              className={`rounded-lg px-2.5 py-1 transition ${
                onlyFree ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-500'
              }`}
            >
              Só livres
            </button>
          </div>
        </div>

        {/* Legenda compacta */}
        {!onlyFree && (
          <div className="mb-3 flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: 'var(--studio-secondary)', border: '1px solid var(--studio-primary)' }}
              />
              Livre
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-zinc-200" />
              Reservado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-100" />
              Intervalo
            </span>
          </div>
        )}

        {loadingSlots ? (
          <div className="flex items-center justify-center py-8 text-xs text-zinc-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Carregando linha do tempo...
          </div>
        ) : disponibilidade?.diaBloqueado ? (
          <div className="rounded-2xl bg-zinc-50 p-5 text-center text-xs text-zinc-600">
            <p className="font-semibold text-zinc-900">Agenda fechada nesta data</p>
            {disponibilidade.motivoBloqueio && (
              <p className="mt-1 text-zinc-500">{disponibilidade.motivoBloqueio}</p>
            )}
          </div>
        ) : visibleBlocks.length === 0 ? (
          <p className="rounded-2xl bg-zinc-50 p-5 text-center text-xs text-zinc-600">
            Nenhum horário disponível para {formatDurationPt(totalDuracao)} nesta data.
          </p>
        ) : (
          <div className="space-y-2">
            {visibleBlocks.map((block) => {
              if (block.kind === 'free' && block.slotStart) {
                const picked = selectedTime === block.slotStart;
                return (
                  <button
                    key={block.id}
                    type="button"
                    onClick={() => onSelectTime(block.slotStart!)}
                    className="transition-surface flex w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left"
                    style={{
                      borderColor: picked ? 'var(--studio-primary)' : '#e4e4e7',
                      backgroundColor: picked ? 'var(--studio-primary)' : '#ffffff',
                      color: picked ? 'var(--studio-primary-fg)' : '#18181b',
                    }}
                  >
                    <span className="tabular-nums w-12 shrink-0 text-sm font-bold">
                      {block.inicio}
                    </span>
                    <span
                      className="h-6 w-0.5 rounded-full opacity-50"
                      style={{
                        backgroundColor: picked
                          ? 'var(--studio-primary-fg)'
                          : 'var(--studio-primary)',
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold">
                        {picked ? 'Horário selecionado' : 'Disponível'}
                      </p>
                      <p className="tabular-nums text-[11px] opacity-75">
                        {block.inicio} às {block.fim} ({formatDurationPt(totalDuracao)})
                      </p>
                    </div>
                  </button>
                );
              }

              if (block.kind === 'lunch') {
                return (
                  <div
                    key={block.id}
                    className="flex items-center gap-3 rounded-2xl border border-amber-100 bg-amber-50/70 px-3.5 py-2 text-amber-900"
                  >
                    <span className="tabular-nums w-12 shrink-0 text-xs font-semibold">
                      {block.inicio}
                    </span>
                    <Coffee className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span className="text-xs font-medium">
                      Intervalo · {block.inicio}–{block.fim}
                    </span>
                  </div>
                );
              }

              return (
                <div
                  key={block.id}
                  className="flex items-center gap-3 rounded-2xl border border-zinc-200/70 bg-zinc-100/80 px-3.5 py-2 text-zinc-500"
                >
                  <span className="tabular-nums w-12 shrink-0 text-xs font-semibold">
                    {block.inicio}
                  </span>
                  <Lock className="h-3.5 w-3.5 shrink-0 opacity-60" />
                  <span className="text-xs font-medium">
                    {block.label} · {block.inicio}–{block.fim}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
