import { Timestamp } from 'firebase-admin/firestore';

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

export function hasTimeOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export function getDayOfWeekKeyBrt(dateStr: string): string {
  const dt = new Date(`${dateStr}T12:00:00-03:00`);
  return String(dt.getUTCDay());
}

export function getTodayBrtISO(referenceDate: Date = new Date()): string {
  const brtMs = referenceDate.getTime() - 3 * 60 * 60 * 1000;
  const brt = new Date(brtMs);
  const y = brt.getUTCFullYear();
  const m = String(brt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(brt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DEFAULT_DIAS_ANTECEDENCIA = 30;

export function normalizeDiasAntecedencia(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_DIAS_ANTECEDENCIA;
  }
  const rounded = Math.round(value);
  if (rounded < 1) return DEFAULT_DIAS_ANTECEDENCIA;
  return Math.min(rounded, 180);
}

export const DEFAULT_HORAS_ANTECEDENCIA_ALTERACAO = 24;

export function normalizeHorasAntecedenciaAlteracao(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_HORAS_ANTECEDENCIA_ALTERACAO;
  }
  const rounded = Math.round(value);
  if (rounded < 0) return 0;
  return Math.min(rounded, 168);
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

export function brtDateTimeToTimestamp(dateStr: string, hhmm: string): Timestamp {
  const dt = new Date(`${dateStr}T${hhmm}:00-03:00`);
  return Timestamp.fromDate(dt);
}
