import { describe, expect, it } from 'vitest';
import { DEFAULT_EXPEDIENTE } from '../demoPresets';
import {
  buildDayTimelineBlocks,
  buildMonthCalendarGrid,
  buildWeekBuckets,
  groupSlotsByPeriod,
  parseBookingUiStyle,
} from '../bookingTimeline';
import { getNextDaysBrt } from '../slots';

describe('bookingTimeline', () => {
  it('defaults to editorial in production and demo, allowing overrides in demo only', () => {
    expect(parseBookingUiStyle('', false)).toBe('editorial');
    expect(parseBookingUiStyle('?estilo=atual', false)).toBe('editorial');
    expect(parseBookingUiStyle('?estilo=timeline', false)).toBe('editorial');
    expect(parseBookingUiStyle('', true)).toBe('editorial');
    expect(parseBookingUiStyle('?estilo=atual', true)).toBe('atual');
    expect(parseBookingUiStyle('?estilo=timeline', true)).toBe('timeline');
    expect(parseBookingUiStyle('?estilo=outro', true)).toBe('editorial');
  });

  it('groups slots into manha, tarde and noite', () => {
    expect(groupSlotsByPeriod(['09:00', '11:30', '12:00', '17:30', '18:00', '19:30'])).toEqual({
      manha: ['09:00', '11:30'],
      tarde: ['12:00', '17:30'],
      noite: ['18:00', '19:30'],
    });
  });

  it('builds a 7-column month calendar grid aligned to weekdays', () => {
    const available = new Set(['2026-12-22', '2026-12-23']);
    const grid = buildMonthCalendarGrid('2026-12', available, '2026-12-22');
    expect(grid.length % 7).toBe(0);
    const dec22 = grid.find((c) => c.dateStr === '2026-12-22');
    expect(dec22).toMatchObject({ inMonth: true, isToday: true, isSelectable: true });
    const dec21 = grid.find((c) => c.dateStr === '2026-12-21');
    expect(dec21).toMatchObject({ inMonth: true, isToday: false, isSelectable: false });
  });

  it('builds Mon-Sun week buckets filling closed days as non-selectable', () => {
    const days = getNextDaysBrt(10, new Date('2026-12-22T12:00:00-03:00')).filter(
      (d) => DEFAULT_EXPEDIENTE[d.weekdayKey].ativo
    );
    const buckets = buildWeekBuckets(days, '2026-12-22');
    expect(buckets.length).toBeGreaterThanOrEqual(2);
    expect(buckets[0].days).toHaveLength(7);
    expect(buckets[0].days[0].weekdayShort).toBe('Seg');
    expect(buckets[0].days[6].weekdayShort).toBe('Dom');
    expect(buckets[0].days[6].isSelectable).toBe(false);
  });

  it('builds sorted timeline blocks without exposing client names', () => {
    const blocks = buildDayTimelineBlocks({
      dateStr: '2026-12-23',
      expediente: DEFAULT_EXPEDIENTE,
      intervaloGradeMinutos: 30,
      duracaoTotalMinutos: 60,
      disponibilidade: {
        diaBloqueado: false,
        bloqueios: [{ id: 'b1', inicio: '15:00', fim: '16:00', motivo: 'Curso' }],
        ocupados: [{ agendamentoId: 'ag1', inicio: '10:00', fim: '11:30' }],
      },
      availableSlots: ['09:00', '13:00', '16:00'],
      referenceDate: new Date('2026-12-22T10:00:00-03:00'),
    });

    expect(blocks.some((b) => b.kind === 'free' && b.slotStart === '09:00' && b.fim === '10:00')).toBe(true);
    expect(blocks.some((b) => b.kind === 'occupied' && b.label === 'Reservado')).toBe(true);
    expect(blocks.some((b) => b.kind === 'lunch' && b.inicio === '12:00')).toBe(true);
    expect(blocks.some((b) => b.kind === 'blocked' && b.label === 'Curso')).toBe(true);
  });
});
