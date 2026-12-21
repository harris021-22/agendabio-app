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

export const DEFAULT_DIAS_ANTECEDENCIA = 30;
export const DIAS_ANTECEDENCIA_OPTIONS = [15, 30, 45, 60, 90] as const;

export function normalizeDiasAntecedencia(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_DIAS_ANTECEDENCIA;
  }
  const rounded = Math.round(value);
  if (rounded < 1) return DEFAULT_DIAS_ANTECEDENCIA;
  return Math.min(rounded, 180);
}

export const DEFAULT_HORAS_ANTECEDENCIA_ALTERACAO = 24;
export const HORAS_ANTECEDENCIA_ALTERACAO_OPTIONS = [0, 2, 4, 6, 12, 24, 48, 72] as const;

export function normalizeHorasAntecedenciaAlteracao(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_HORAS_ANTECEDENCIA_ALTERACAO;
  }
  const rounded = Math.round(value);
  if (rounded < 0) return 0;
  return Math.min(rounded, 168);
}

export function formatHorasAntecedenciaLabel(horas: number): string {
  const normalized = normalizeHorasAntecedenciaAlteracao(horas);
  if (normalized === 0) return 'Qualquer horário antes (sem limite)';
  if (normalized === 1) return '1 hora antes';
  if (normalized === 24) return '24 horas (1 dia) antes';
  if (normalized === 48) return '48 horas (2 dias) antes';
  if (normalized === 72) return '72 horas (3 dias) antes';
  return `${normalized} horas antes`;
}

export function podeClienteAlterarAgendamento(
  timestampInicioMs: number,
  horasAntecedencia?: number,
  nowMs: number = Date.now()
): { permitido: boolean; horasMinimas: number; prazoLimiteMs: number } {
  const horasMinimas = normalizeHorasAntecedenciaAlteracao(horasAntecedencia);
  const prazoLimiteMs = timestampInicioMs - horasMinimas * 60 * 60 * 1000;
  if (timestampInicioMs <= nowMs) {
    return { permitido: false, horasMinimas, prazoLimiteMs };
  }
  if (horasMinimas === 0) {
    return { permitido: true, horasMinimas, prazoLimiteMs };
  }
  return { permitido: nowMs <= prazoLimiteMs, horasMinimas, prazoLimiteMs };
}

export function addDaysBrtISO(baseDateStr: string, daysToAdd: number): string {
  const baseMs = new Date(`${baseDateStr}T12:00:00-03:00`).getTime();
  const target = new Date(baseMs + daysToAdd * 24 * 60 * 60 * 1000 - 3 * 60 * 60 * 1000);
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  const d = String(target.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDatePtShort(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export interface DayOption {
  dateStr: string;
  weekdayKey: DiaSemanaKey;
  weekdayShort: string;
  dayNumber: string;
  monthShort: string;
  monthKey: string;
  isToday: boolean;
}

const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export function getNextDaysBrt(
  count = DEFAULT_DIAS_ANTECEDENCIA,
  referenceDate: Date = new Date()
): DayOption[] {
  const baseBrtMs = referenceDate.getTime() - 3 * 60 * 60 * 1000;
  const result: DayOption[] = [];

  for (let i = 0; i < count; i++) {
    const dt = new Date(baseBrtMs + i * 24 * 60 * 60 * 1000);
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth();
    const d = dt.getUTCDate();
    const weekday = dt.getUTCDay();
    const monthStr = String(m + 1).padStart(2, '0');
    const dateStr = `${y}-${monthStr}-${String(d).padStart(2, '0')}`;

    result.push({
      dateStr,
      weekdayKey: String(weekday) as DiaSemanaKey,
      weekdayShort: WEEKDAYS_PT[weekday],
      dayNumber: String(d).padStart(2, '0'),
      monthShort: MONTHS_PT[m],
      monthKey: `${y}-${monthStr}`,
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
  /** Ignora o próprio agendamento ao calcular horários para reagendamento */
  ignoreAgendamentoId?: string;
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
    ignoreAgendamentoId,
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
    if (ignoreAgendamentoId && o.agendamentoId === ignoreAgendamentoId) {
      continue;
    }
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
