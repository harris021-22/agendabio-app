import {
  addDaysBrtISO,
  getDayOfWeekKey,
  getNowBrtMinutes,
  getTodayBrtISO,
  hasTimeOverlap,
  minutesToTime,
  timeToMinutes,
  type DayOption,
} from './slots';
import type { DisponibilidadeDia, Expediente } from '../types/domain';

export type BookingUiStyle = 'atual' | 'editorial' | 'timeline';

export function parseBookingUiStyle(search: string, isDemo: boolean): BookingUiStyle {
  if (!isDemo) return 'editorial';
  const raw = new URLSearchParams(search).get('estilo')?.toLowerCase();
  if (raw === 'atual') return 'atual';
  if (raw === 'timeline') return 'timeline';
  return 'editorial';
}

export interface PeriodSlots {
  manha: string[];
  tarde: string[];
  noite: string[];
}

export function groupSlotsByPeriod(slots: string[]): PeriodSlots {
  const result: PeriodSlots = { manha: [], tarde: [], noite: [] };
  for (const slot of slots) {
    const min = timeToMinutes(slot);
    if (min < 12 * 60) {
      result.manha.push(slot);
    } else if (min < 18 * 60) {
      result.tarde.push(slot);
    } else {
      result.noite.push(slot);
    }
  }
  return result;
}

export interface MonthCalendarCell {
  dateStr: string;
  dayNumber: string;
  inMonth: boolean;
  isToday: boolean;
  isSelectable: boolean;
}

const MONTHS_LONG_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function formatMonthYearLongPt(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const mIdx = Number(mStr) - 1;
  const label = MONTHS_LONG_PT[mIdx] || mStr;
  return `${label} ${yStr}`;
}

/**
 * Monta grade 7 colunas (Dom–Sáb) para um mês YYYY-MM.
 */
export function buildMonthCalendarGrid(
  monthKey: string,
  availableDateSet: Set<string>,
  todayIso: string
): MonthCalendarCell[] {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const monthIndex0 = Number(mStr) - 1;
  const firstDayDt = new Date(Date.UTC(year, monthIndex0, 1, 12, 0, 0));
  const startWeekday = firstDayDt.getUTCDay(); // 0 = Dom
  const totalDaysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0, 12, 0, 0)).getUTCDate();

  const totalCells = Math.ceil((startWeekday + totalDaysInMonth) / 7) * 7;
  const cells: MonthCalendarCell[] = [];

  for (let i = 0; i < totalCells; i++) {
    const dayOffset = i - startWeekday;
    const dt = new Date(Date.UTC(year, monthIndex0, 1 + dayOffset, 12, 0, 0));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth();
    const d = dt.getUTCDate();
    const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const inMonth = m === monthIndex0 && y === year;

    cells.push({
      dateStr,
      dayNumber: String(d),
      inMonth,
      isToday: dateStr === todayIso,
      isSelectable: inMonth && availableDateSet.has(dateStr),
    });
  }

  return cells;
}

export interface WeekDayCell {
  dateStr: string;
  weekdayShort: string;
  dayNumber: string;
  monthShort: string;
  isToday: boolean;
  isSelectable: boolean;
}

export interface WeekBucket {
  weekStartIso: string;
  label: string;
  days: WeekDayCell[];
}

const WEEKDAYS_MON_FIRST = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MONTHS_SHORT_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/**
 * Agrupa datas em semanas fixas de 7 colunas (Seg–Dom).
 */
export function buildWeekBuckets(
  dayOptions: DayOption[],
  todayIso: string = getTodayBrtISO()
): WeekBucket[] {
  if (dayOptions.length === 0) return [];
  const availableSet = new Set(dayOptions.map((d) => d.dateStr));
  const sorted = [...dayOptions].map((d) => d.dateStr).sort();
  const minDate = sorted[0];
  const maxDate = sorted[sorted.length - 1];

  const minDt = new Date(`${minDate}T12:00:00-03:00`);
  const minUtcDay = minDt.getUTCDay(); // 0=Dom..6=Sáb
  const offsetToMonday = minUtcDay === 0 ? -6 : 1 - minUtcDay;
  let currentWeekStart = addDaysBrtISO(minDate, offsetToMonday);

  const buckets: WeekBucket[] = [];
  while (currentWeekStart <= maxDate) {
    const days: WeekDayCell[] = [];
    for (let i = 0; i < 7; i++) {
      const dateStr = addDaysBrtISO(currentWeekStart, i);
      const [, mStr, dStr] = dateStr.split('-');
      days.push({
        dateStr,
        weekdayShort: WEEKDAYS_MON_FIRST[i],
        dayNumber: dStr,
        monthShort: MONTHS_SHORT_PT[Number(mStr) - 1] || '',
        isToday: dateStr === todayIso,
        isSelectable: availableSet.has(dateStr),
      });
    }

    const first = days[0];
    const last = days[6];
    const label =
      first.monthShort === last.monthShort
        ? `${first.dayNumber} – ${last.dayNumber} de ${first.monthShort}`
        : `${first.dayNumber} ${first.monthShort} – ${last.dayNumber} ${last.monthShort}`;

    buckets.push({
      weekStartIso: currentWeekStart,
      label,
      days,
    });

    currentWeekStart = addDaysBrtISO(currentWeekStart, 7);
  }

  return buckets;
}

export type TimelineBlockKind = 'free' | 'occupied' | 'lunch' | 'blocked' | 'past';

export interface TimelineBlock {
  id: string;
  kind: TimelineBlockKind;
  inicio: string;
  fim: string;
  startMin: number;
  endMin: number;
  label: string;
  slotStart?: string;
}

export interface BuildDayTimelineParams {
  dateStr: string;
  expediente: Expediente;
  intervaloGradeMinutos: number;
  duracaoTotalMinutos: number;
  disponibilidade?: DisponibilidadeDia | null;
  availableSlots: string[];
  referenceDate?: Date;
}

/**
 * Monta uma linha do tempo visual do dia combinando expediente, almoço, bloqueios,
 * horários ocupados (sem expor nomes de clientes!) e horários livres clicáveis.
 */
export function buildDayTimelineBlocks(params: BuildDayTimelineParams): TimelineBlock[] {
  const {
    dateStr,
    expediente,
    duracaoTotalMinutos,
    disponibilidade,
    availableSlots,
    referenceDate = new Date(),
  } = params;

  const dayKey = getDayOfWeekKey(dateStr);
  const expDia = expediente[dayKey];
  if (!expDia || !expDia.ativo) return [];

  const openMin = timeToMinutes(expDia.inicio);
  const closeMin = timeToMinutes(expDia.fim);
  if (closeMin <= openMin) return [];

  const blocks: TimelineBlock[] = [];

  if (expDia.almocoInicio && expDia.almocoFim) {
    const startMin = Math.max(openMin, timeToMinutes(expDia.almocoInicio));
    const endMin = Math.min(closeMin, timeToMinutes(expDia.almocoFim));
    if (endMin > startMin) {
      blocks.push({
        id: `lunch-${startMin}`,
        kind: 'lunch',
        inicio: minutesToTime(startMin),
        fim: minutesToTime(endMin),
        startMin,
        endMin,
        label: 'Intervalo',
      });
    }
  }

  for (const b of disponibilidade?.bloqueios || []) {
    const startMin = Math.max(openMin, timeToMinutes(b.inicio));
    const endMin = Math.min(closeMin, timeToMinutes(b.fim));
    if (endMin > startMin) {
      blocks.push({
        id: `blk-${b.id || startMin}`,
        kind: 'blocked',
        inicio: minutesToTime(startMin),
        fim: minutesToTime(endMin),
        startMin,
        endMin,
        label: b.motivo?.trim() || 'Indisponível',
      });
    }
  }

  for (const o of disponibilidade?.ocupados || []) {
    const startMin = Math.max(openMin, timeToMinutes(o.inicio));
    const endMin = Math.min(closeMin, timeToMinutes(o.fim));
    if (endMin > startMin) {
      blocks.push({
        id: `occ-${o.agendamentoId || startMin}`,
        kind: 'occupied',
        inicio: minutesToTime(startMin),
        fim: minutesToTime(endMin),
        startMin,
        endMin,
        label: 'Reservado',
      });
    }
  }

  const todayIso = getTodayBrtISO(referenceDate);
  if (dateStr === todayIso) {
    const nowMin = getNowBrtMinutes(referenceDate);
    if (nowMin > openMin) {
      const clampedEnd = Math.min(closeMin, nowMin);
      const overlapsNonFree = blocks.some((bl) =>
        hasTimeOverlap(openMin, clampedEnd, bl.startMin, bl.endMin)
      );
      if (!overlapsNonFree && clampedEnd - openMin >= 30) {
        blocks.push({
          id: `past-${openMin}`,
          kind: 'past',
          inicio: minutesToTime(openMin),
          fim: minutesToTime(clampedEnd),
          startMin: openMin,
          endMin: clampedEnd,
          label: 'Já passou',
        });
      }
    }
  }

  for (const slot of availableSlots) {
    const startMin = timeToMinutes(slot);
    const endMin = startMin + Math.max(15, duracaoTotalMinutos);
    blocks.push({
      id: `free-${slot}`,
      kind: 'free',
      inicio: slot,
      fim: minutesToTime(endMin),
      startMin,
      endMin,
      label: 'Disponível',
      slotStart: slot,
    });
  }

  const kindOrder: Record<TimelineBlockKind, number> = {
    past: 0,
    lunch: 1,
    blocked: 2,
    occupied: 3,
    free: 4,
  };

  return blocks.sort((a, b) => a.startMin - b.startMin || kindOrder[a.kind] - kindOrder[b.kind]);
}
