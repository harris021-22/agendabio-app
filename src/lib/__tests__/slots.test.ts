import { describe, expect, it } from 'vitest';
import {
  addDaysBrtISO,
  brtDateTimeToMs,
  calcularHorariosDisponiveis,
  formatDatePtShort,
  formatHorasAntecedenciaLabel,
  getNextDaysBrt,
  hasTimeOverlap,
  minutesToTime,
  normalizeDiasAntecedencia,
  normalizeHorasAntecedenciaAlteracao,
  podeClienteAlterarAgendamento,
  timeToMinutes,
} from '../slots';
import type { DisponibilidadeDia, Expediente } from '../../types/domain';

const expedienteBase: Expediente = {
  '0': { ativo: false, inicio: '09:00', fim: '13:00' },
  '1': { ativo: true, inicio: '09:00', fim: '18:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '2': { ativo: true, inicio: '09:00', fim: '18:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '3': { ativo: true, inicio: '09:00', fim: '18:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '4': { ativo: true, inicio: '09:00', fim: '18:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '5': { ativo: true, inicio: '09:00', fim: '18:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '6': { ativo: true, inicio: '09:00', fim: '14:00' },
};

describe('slots engine', () => {
  it('converts time strings and minutes accurately', () => {
    expect(timeToMinutes('09:30')).toBe(570);
    expect(minutesToTime(570)).toBe('09:30');
    expect(hasTimeOverlap(540, 600, 570, 630)).toBe(true);
    expect(hasTimeOverlap(540, 600, 600, 660)).toBe(false);
  });

  it('respects lunch break, closing time, bloqueios, and ocupados for 90-min service', () => {
    // 2027-03-08 é segunda-feira (dia 1)
    const refDate = new Date('2027-03-01T12:00:00Z');
    const disponibilidade: DisponibilidadeDia = {
      diaBloqueado: false,
      bloqueios: [{ id: 'b1', inicio: '15:00', fim: '16:00' }],
      ocupados: [{ agendamentoId: 'a1', inicio: '09:00', fim: '10:30' }],
    };

    const slots = calcularHorariosDisponiveis({
      dateStr: '2027-03-08',
      expediente: expedienteBase,
      intervaloGradeMinutos: 30,
      duracaoTotalMinutos: 90,
      disponibilidade,
      referenceDate: refDate,
    });

    // 09:00..10:30 ocupado -> 10:30..12:00 livre -> almoço 12:00..13:00
    // 13:00..14:30, 13:30..15:00 livres -> 15:00..16:00 bloqueado -> 16:00..17:30, 16:30..18:00 livres
    expect(slots).toEqual(['10:30', '13:00', '13:30', '16:00', '16:30']);
  });

  it('returns empty array when diaBloqueado is true or day is inactive', () => {
    const refDate = new Date('2027-03-01T12:00:00Z');
    expect(
      calcularHorariosDisponiveis({
        dateStr: '2027-03-08',
        expediente: expedienteBase,
        intervaloGradeMinutos: 30,
        duracaoTotalMinutos: 60,
        disponibilidade: { diaBloqueado: true, bloqueios: [], ocupados: [] },
        referenceDate: refDate,
      })
    ).toEqual([]);

    // 2027-03-07 é domingo (ativo: false)
    expect(
      calcularHorariosDisponiveis({
        dateStr: '2027-03-07',
        expediente: expedienteBase,
        intervaloGradeMinutos: 30,
        duracaoTotalMinutos: 60,
        referenceDate: refDate,
      })
    ).toEqual([]);
  });

  it('filters past slots on today with 15-min lead buffer in America/Sao_Paulo', () => {
    // 2027-03-08 13:20 BRT = 16:20 UTC
    const refDate = new Date('2027-03-08T16:20:00Z');
    const slots = calcularHorariosDisponiveis({
      dateStr: '2027-03-08',
      expediente: expedienteBase,
      intervaloGradeMinutos: 30,
      duracaoTotalMinutos: 60,
      referenceDate: refDate,
      minLeadMinutesToday: 15,
    });

    // 13:20 + 15 = 13:35 -> primeiro slot elegível é 14:00
    expect(slots[0]).toBe('14:00');
  });

  it('normalizes configurable booking advance days and generates dates across months', () => {
    expect(normalizeDiasAntecedencia(undefined)).toBe(30);
    expect(normalizeDiasAntecedencia(0)).toBe(30);
    expect(normalizeDiasAntecedencia(45)).toBe(45);
    expect(normalizeDiasAntecedencia(500)).toBe(180);

    // 2026-12-18 15:00 BRT = 18:00 UTC
    const refDate = new Date('2026-12-18T18:00:00Z');
    const days30 = getNextDaysBrt(normalizeDiasAntecedencia(undefined), refDate);
    expect(days30).toHaveLength(30);
    expect(days30[0].dateStr).toBe('2026-12-18');
    expect(days30[0].monthKey).toBe('2026-12');
    expect(days30[29].dateStr).toBe('2027-01-16');

    const days45 = getNextDaysBrt(45, refDate);
    expect(days45[44].dateStr).toBe('2027-01-31');
    expect(addDaysBrtISO('2026-12-18', 44)).toBe('2027-01-31');
    expect(formatDatePtShort('2027-01-31')).toBe('31/01/2027');
  });

  it('normalizes client cancel/reschedule cutoff hours preserving zero', () => {
    expect(normalizeHorasAntecedenciaAlteracao(undefined)).toBe(24);
    expect(normalizeHorasAntecedenciaAlteracao(0)).toBe(0);
    expect(normalizeHorasAntecedenciaAlteracao(-2)).toBe(0);
    expect(normalizeHorasAntecedenciaAlteracao(12)).toBe(12);
    expect(normalizeHorasAntecedenciaAlteracao(300)).toBe(168);

    expect(formatHorasAntecedenciaLabel(0)).toContain('sem limite');
    expect(formatHorasAntecedenciaLabel(24)).toContain('1 dia');
    expect(formatHorasAntecedenciaLabel(6)).toBe('6 horas antes');
  });

  it('enforces client alter/cancel cutoff accurately', () => {
    const startMs = brtDateTimeToMs('2027-03-10', '14:00');
    const hourMs = 60 * 60 * 1000;

    // 24h cutoff: 25h before -> allowed
    expect(podeClienteAlterarAgendamento(startMs, 24, startMs - 25 * hourMs).permitido).toBe(true);
    // Exact boundary (24h before) -> allowed
    expect(podeClienteAlterarAgendamento(startMs, 24, startMs - 24 * hourMs).permitido).toBe(true);
    // 23h59m before -> blocked
    expect(podeClienteAlterarAgendamento(startMs, 24, startMs - 24 * hourMs + 60 * 1000).permitido).toBe(false);
    // 0h cutoff: 5 min before -> allowed
    expect(podeClienteAlterarAgendamento(startMs, 0, startMs - 5 * 60 * 1000).permitido).toBe(true);
    // Past booking -> always blocked even with 0h cutoff
    expect(podeClienteAlterarAgendamento(startMs, 0, startMs).permitido).toBe(false);
    expect(podeClienteAlterarAgendamento(startMs, 0, startMs + 60 * 1000).permitido).toBe(false);
  });

  it('frees the booking own slot when ignoreAgendamentoId is provided', () => {
    const refDate = new Date('2027-03-01T12:00:00Z');
    const disponibilidade: DisponibilidadeDia = {
      diaBloqueado: false,
      bloqueios: [],
      ocupados: [
        { agendamentoId: 'self-1', inicio: '09:00', fim: '10:00' },
        { agendamentoId: 'other-2', inicio: '10:00', fim: '11:00' },
      ],
    };

    const withoutIgnore = calcularHorariosDisponiveis({
      dateStr: '2027-03-08',
      expediente: expedienteBase,
      intervaloGradeMinutos: 30,
      duracaoTotalMinutos: 60,
      disponibilidade,
      referenceDate: refDate,
    });
    expect(withoutIgnore).not.toContain('09:00');
    expect(withoutIgnore).not.toContain('10:00');

    const withIgnore = calcularHorariosDisponiveis({
      dateStr: '2027-03-08',
      expediente: expedienteBase,
      intervaloGradeMinutos: 30,
      duracaoTotalMinutos: 60,
      disponibilidade,
      referenceDate: refDate,
      ignoreAgendamentoId: 'self-1',
    });
    expect(withIgnore).toContain('09:00');
    expect(withIgnore).not.toContain('10:00');
  });
});
