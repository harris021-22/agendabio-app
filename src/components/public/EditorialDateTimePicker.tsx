import { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Moon, Sun, Sunset } from 'lucide-react';
import {
  buildMonthCalendarGrid,
  formatMonthYearLongPt,
  groupSlotsByPeriod,
} from '../../lib/bookingTimeline';
import { formatDatePtLong, formatDurationPt } from '../../lib/formatters';
import { getTodayBrtISO, minutesToTime, timeToMinutes, type DayOption } from '../../lib/slots';
import type { DisponibilidadeDia } from '../../types/domain';

interface EditorialDateTimePickerProps {
  dayOptions: DayOption[];
  monthOptions: Array<{ key: string; label: string }>;
  effectiveMonthKey: string;
  onChangeMonth: (monthKey: string) => void;
  selectedDate: string;
  onSelectDate: (dateStr: string, monthKey: string) => void;
  selectedTime: string;
  onSelectTime: (slot: string) => void;
  availableSlots: string[];
  disponibilidade: DisponibilidadeDia | null;
  loadingSlots: boolean;
  totalDuracao: number;
}

const WEEK_HEADER = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export function EditorialDateTimePicker({
  dayOptions,
  monthOptions,
  effectiveMonthKey,
  onChangeMonth,
  selectedDate,
  onSelectDate,
  selectedTime,
  onSelectTime,
  availableSlots,
  disponibilidade,
  loadingSlots,
  totalDuracao,
}: EditorialDateTimePickerProps) {
  const todayIso = getTodayBrtISO();
  const availableDateSet = useMemo(
    () => new Set(dayOptions.map((d) => d.dateStr)),
    [dayOptions]
  );

  const monthIdx = monthOptions.findIndex((m) => m.key === effectiveMonthKey);
  const canPrev = monthIdx > 0;
  const canNext = monthIdx >= 0 && monthIdx < monthOptions.length - 1;

  const calendarCells = useMemo(
    () => buildMonthCalendarGrid(effectiveMonthKey, availableDateSet, todayIso),
    [effectiveMonthKey, availableDateSet, todayIso]
  );

  const periodSlots = useMemo(() => groupSlotsByPeriod(availableSlots), [availableSlots]);
  const isBrowsingOtherMonth =
    Boolean(selectedDate) && selectedDate.slice(0, 7) !== effectiveMonthKey;

  const periodSections = [
    { key: 'manha', label: 'Manhã', icon: Sun, slots: periodSlots.manha },
    { key: 'tarde', label: 'Tarde', icon: Sunset, slots: periodSlots.tarde },
    { key: 'noite', label: 'Noite', icon: Moon, slots: periodSlots.noite },
  ].filter((sec) => sec.slots.length > 0);

  return (
    <div className="space-y-4">
      {/* Calendário mensal editorial */}
      <div className="bio-card-shadow rounded-[28px] border border-white/95 bg-white/92 p-4">
        <div className="mb-3 flex items-center justify-between px-1">
          <button
            type="button"
            disabled={!canPrev}
            onClick={() => canPrev && onChangeMonth(monthOptions[monthIdx - 1].key)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 text-zinc-700 hover:bg-zinc-50 disabled:opacity-30"
            aria-label="Mês anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <h3
            className="font-editorial text-[22px] font-semibold capitalize"
            style={{ color: 'var(--studio-primary)' }}
          >
            {formatMonthYearLongPt(effectiveMonthKey)}
          </h3>

          <button
            type="button"
            disabled={!canNext}
            onClick={() => canNext && onChangeMonth(monthOptions[monthIdx + 1].key)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 text-zinc-700 hover:bg-zinc-50 disabled:opacity-30"
            aria-label="Próximo mês"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 pb-2 text-center">
          {WEEK_HEADER.map((lbl, idx) => (
            <span
              key={idx}
              className="text-[10px] font-semibold tracking-[0.14em] text-zinc-400 uppercase"
            >
              {lbl}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {calendarCells.map((cell) => {
            const isSelected = cell.dateStr === selectedDate && cell.inMonth;
            return (
              <button
                key={cell.dateStr}
                type="button"
                disabled={!cell.isSelectable}
                onClick={() => onSelectDate(cell.dateStr, cell.dateStr.slice(0, 7))}
                className={`transition-surface tabular-nums relative flex h-10 items-center justify-center rounded-full text-sm font-medium ${
                  !cell.inMonth
                    ? 'invisible'
                    : cell.isSelectable
                      ? 'hover:bg-zinc-100'
                      : 'cursor-not-allowed text-zinc-300 line-through'
                }`}
                style={
                  isSelected
                    ? {
                        backgroundColor: 'var(--studio-primary)',
                        color: 'var(--studio-primary-fg)',
                        fontWeight: 700,
                      }
                    : cell.isToday && cell.inMonth
                      ? {
                          color: 'var(--studio-primary)',
                          boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--studio-primary) 45%, transparent)',
                        }
                      : undefined
                }
              >
                {cell.dayNumber}
              </button>
            );
          })}
        </div>
      </div>

      {/* Horários agrupados por período */}
      <div className="bio-card-shadow rounded-[28px] border border-white/95 bg-white/92 p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-100 pb-3">
          <p className="font-editorial text-xl font-semibold capitalize text-zinc-900">
            {isBrowsingOtherMonth
              ? 'Selecione uma data no calendário'
              : selectedDate
                ? formatDatePtLong(selectedDate)
                : 'Selecione uma data'}
          </p>
          {selectedTime && !isBrowsingOtherMonth && (
            <span
              className="tabular-nums rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--studio-secondary)',
                color: 'var(--studio-primary)',
              }}
            >
              {selectedTime} → {minutesToTime(timeToMinutes(selectedTime) + totalDuracao)}
            </span>
          )}
        </div>

        {isBrowsingOtherMonth ? (
          <p className="py-5 text-center text-xs text-zinc-500">
            Toque em um dia disponível acima para carregar os horários.
          </p>
        ) : loadingSlots ? (
          <div className="flex items-center justify-center py-8 text-xs text-zinc-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Consultando horários livres...
          </div>
        ) : disponibilidade?.diaBloqueado ? (
          <div className="rounded-2xl bg-zinc-50 p-5 text-center text-xs text-zinc-600">
            <p className="font-semibold text-zinc-900">Agenda fechada nesta data</p>
            {disponibilidade.motivoBloqueio && (
              <p className="mt-1 text-zinc-500">{disponibilidade.motivoBloqueio}</p>
            )}
          </div>
        ) : periodSections.length === 0 ? (
          <p className="rounded-2xl bg-zinc-50 p-5 text-center text-xs text-zinc-600">
            Sem horários disponíveis para {formatDurationPt(totalDuracao)} neste dia.
          </p>
        ) : (
          <div className="space-y-4">
            {periodSections.map((sec) => {
              const Icon = sec.icon;
              return (
                <div key={sec.key}>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.12em] text-zinc-500 uppercase">
                      <Icon className="h-3.5 w-3.5" style={{ color: 'var(--studio-primary)' }} />
                      {sec.label}
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      {sec.slots.length} {sec.slots.length === 1 ? 'vaga' : 'vagas'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {sec.slots.map((slot) => {
                      const picked = slot === selectedTime;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => onSelectTime(slot)}
                          className="transition-surface tabular-nums rounded-full border py-2.5 text-sm font-medium"
                          style={{
                            borderColor: picked ? 'var(--studio-primary)' : '#e4e4e7',
                            backgroundColor: picked ? 'var(--studio-primary)' : '#ffffff',
                            color: picked ? 'var(--studio-primary-fg)' : '#18181b',
                          }}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
