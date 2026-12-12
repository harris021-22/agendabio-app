import type {
  DiaSemanaKey,
  DisponibilidadeDia,
  Expediente,
  HorarioOcupado,
  BloqueioHorario,
} from '../types/domain';

export function timeToMinutes(hhmm: string): number {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return 0;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.floor(totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getTodayBrtISO(referenceDate: Date = new Date()): string {
  const brtMs = referenceDate.getTime() - 3 * 60 * 60 * 1000;
  const brt = new Date(brtMs);
  const y = brt.getUTCFullYear();
  const m = String(brt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(brt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowBrtMinutes(referenceDate: Date = new Date()): number {
  const brtMs = referenceDate.getTime() - 3 * 60 * 60 * 1000;
  const brt = new Date(brtMs);
  return brt.getUTCHours() * 60 + brt.getUTCMinutes();
}

export function getDayOfWeekKey(dateStr: string): DiaSemanaKey {
  const dt = new Date(`${dateStr}T12:00:00-03:00`);
  return String(dt.getUTCDay()) as DiaSemanaKey;
}

export interface DayOption {
  dateStr: string;
  weekdayShort: string;
  dayNumber: string;
  monthShort: string;
  isToday: boolean;
}

const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export function getNextDaysBrt(count = 14, referenceDate: Date = new Date()): DayOption[] {
  const baseBrtMs = referenceDate.getTime() - 3 * 60 * 60 * 1000;
  const result: DayOption[] = [];

  for (let i = 0; i < count; i++) {
    const dt = new Date(baseBrtMs + i * 24 * 60 * 60 * 1000);
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth();
    const d = dt.getUTCDate();
    const weekday = dt.getUTCDay();
    const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

    result.push({
      dateStr,
      weekdayShort: WEEKDAYS_PT[weekday],
      dayNumber: String(d).padStart(2, '0'),
      monthShort: MONTHS_PT[m],
      isToday: i === 0,
    });
  }

  return result;
}

export function brtDateTimeToMs(dateStr: string, hhmm: string): number {
  return new Date(`${dateStr}T${hhmm}:00-03:00`).getTime();
}

export function hasTimeOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export interface CalcularSlotsParams {
  dateStr: string;
  expediente: Expediente;
  intervaloGradeMinutos: number;
  duracaoTotalMinutos: number;
  disponibilidade?: DisponibilidadeDia | null;
  referenceDate?: Date;
  /** Margem mínima (em minutos) para horários no mesmo dia. Padrão: 15 min */
  minLeadMinutesToday?: number;
}

/**
 * Calcula todos os horários iniciais ("HH:mm") onde a duração total cabe sem
 * invadir almoço, fechamento, bloqueios ou agendamentos já ocupados.
 */
export function calcularHorariosDisponiveis(params: CalcularSlotsParams): string[] {
  const {
    dateStr,
    expediente,
    intervaloGradeMinutos,
    duracaoTotalMinutos,
    disponibilidade,
    referenceDate = new Date(),
    minLeadMinutesToday = 15,
  } = params;

  if (duracaoTotalMinutos <= 0 || intervaloGradeMinutos <= 0) {
    return [];
  }

  if (disponibilidade?.diaBloqueado) {
    return [];
  }

  const dayKey = getDayOfWeekKey(dateStr);
  const configDia = expediente[dayKey];
  if (!configDia || !configDia.ativo) {
    return [];
  }

  const openMin = timeToMinutes(configDia.inicio);
  const closeMin = timeToMinutes(configDia.fim);
  if (closeMin <= openMin) {
    return [];
  }

  const hasLunch = Boolean(configDia.almocoInicio && configDia.almocoFim);
  const lunchStart = hasLunch ? timeToMinutes(configDia.almocoInicio!) : -1;
  const lunchEnd = hasLunch ? timeToMinutes(configDia.almocoFim!) : -1;

  const blockedIntervals: Array<{ start: number; end: number }> = [];

  if (hasLunch && lunchEnd > lunchStart) {
    blockedIntervals.push({ start: lunchStart, end: lunchEnd });
  }

  const bloqueios: BloqueioHorario[] = disponibilidade?.bloqueios || [];
  for (const b of bloqueios) {
    const start = timeToMinutes(b.inicio);
    const end = timeToMinutes(b.fim);
    if (end > start) blockedIntervals.push({ start, end });
  }

  const ocupados: HorarioOcupado[] = disponibilidade?.ocupados || [];
  for (const o of ocupados) {
    const start = timeToMinutes(o.inicio);
    const end = timeToMinutes(o.fim);
    if (end > start) blockedIntervals.push({ start, end });
  }

  const todayIso = getTodayBrtISO(referenceDate);
  if (dateStr < todayIso) {
    return [];
  }

  const isToday = dateStr === todayIso;
  const minAllowedStartToday = isToday
    ? getNowBrtMinutes(referenceDate) + minLeadMinutesToday
    : -1;

  const availableSlots: string[] = [];

  for (
    let slotStart = openMin;
    slotStart + duracaoTotalMinutos <= closeMin;
    slotStart += intervaloGradeMinutos
  ) {
    if (isToday && slotStart < minAllowedStartToday) {
      continue;
    }

    const slotEnd = slotStart + duracaoTotalMinutos;
    const conflict = blockedIntervals.some((interval) =>
      hasTimeOverlap(slotStart, slotEnd, interval.start, interval.end)
    );

    if (!conflict) {
      availableSlots.push(minutesToTime(slotStart));
    }
  }

  return availableSlots;
}
