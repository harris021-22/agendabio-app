import { describe, expect, it } from 'vitest';
import {
  addMonthsKeepingDayISO,
  calcularProximoVencimentoAposPagamento,
  calcularStatusAssinatura,
  diffDaysISO,
  formatCentavosBRL,
  normalizeSlug,
} from '../saasBilling';

describe('saasBilling', () => {
  it('calculates date differences safely across months and leap years', () => {
    expect(diffDaysISO('2026-01-10', '2026-01-10')).toBe(0);
    expect(diffDaysISO('2026-01-10', '2026-01-20')).toBe(10);
    expect(diffDaysISO('2024-02-28', '2024-03-01')).toBe(2);
    expect(diffDaysISO('2026-02-28', '2026-03-01')).toBe(1);
  });

  it('keeps billing day across short months and leap years', () => {
    expect(addMonthsKeepingDayISO('2026-01-31', 31, 1)).toBe('2026-02-28');
    expect(addMonthsKeepingDayISO('2024-01-31', 31, 1)).toBe('2024-02-29');
    expect(addMonthsKeepingDayISO('2026-02-28', 31, 1)).toBe('2026-03-31');
    expect(addMonthsKeepingDayISO('2026-12-15', 15, 1)).toBe('2027-01-15');
  });

  it('follows the 10-day grace period state machine', () => {
    // D-6 -> em_dia / ativo
    expect(
      calcularStatusAssinatura({
        proximoVencimento: '2026-12-20',
        diasProrrogacao: 10,
        todayBrt: '2026-12-14',
      })
    ).toMatchObject({ statusFinanceiro: 'em_dia', acessoStatus: 'ativo', diasAtraso: 0 });

    // D-5 -> vencendo / ativo
    expect(
      calcularStatusAssinatura({
        proximoVencimento: '2026-12-20',
        diasProrrogacao: 10,
        todayBrt: '2026-12-15',
      })
    ).toMatchObject({ statusFinanceiro: 'vencendo', acessoStatus: 'ativo', diasAteVencimento: 5 });

    // D0 -> vencendo / ativo
    expect(
      calcularStatusAssinatura({
        proximoVencimento: '2026-12-20',
        diasProrrogacao: 10,
        todayBrt: '2026-12-20',
      })
    ).toMatchObject({ statusFinanceiro: 'vencendo', acessoStatus: 'ativo', diasAteVencimento: 0 });

    // D+1 -> prorrogacao / aviso (10 dias restantes)
    expect(
      calcularStatusAssinatura({
        proximoVencimento: '2026-12-20',
        diasProrrogacao: 10,
        todayBrt: '2026-12-21',
      })
    ).toMatchObject({
      statusFinanceiro: 'prorrogacao',
      acessoStatus: 'aviso',
      diasAtraso: 1,
      diasRestantesProrrogacao: 10,
      prorrogacaoAte: '2026-12-30',
    });

    // D+10 -> prorrogacao / aviso (último dia)
    expect(
      calcularStatusAssinatura({
        proximoVencimento: '2026-12-20',
        diasProrrogacao: 10,
        todayBrt: '2026-12-30',
      })
    ).toMatchObject({
      statusFinanceiro: 'prorrogacao',
      acessoStatus: 'aviso',
      diasAtraso: 10,
      diasRestantesProrrogacao: 1,
      prorrogacaoAte: '2026-12-30',
    });

    // D+11 -> bloqueado / bloqueado
    expect(
      calcularStatusAssinatura({
        proximoVencimento: '2026-12-20',
        diasProrrogacao: 10,
        todayBrt: '2026-12-31',
      })
    ).toMatchObject({
      statusFinanceiro: 'bloqueado',
      acessoStatus: 'bloqueado',
      diasAtraso: 11,
      diasRestantesProrrogacao: 0,
      prorrogacaoAte: '2026-12-30',
    });

    // Isento nunca bloqueia
    expect(
      calcularStatusAssinatura({
        proximoVencimento: '2020-01-01',
        diasProrrogacao: 10,
        todayBrt: '2026-12-31',
        isento: true,
      })
    ).toMatchObject({ statusFinanceiro: 'isento', acessoStatus: 'ativo' });
  });

  it('advances next due date properly on payment during grace vs after long block', () => {
    // Pago em dia
    expect(
      calcularProximoVencimentoAposPagamento({
        proximoVencimentoAtual: '2026-12-20',
        diaVencimento: 20,
        diasProrrogacao: 10,
        todayBrt: '2026-12-18',
      })
    ).toBe('2027-01-20');

    // Pago durante prorrogação (D+5)
    expect(
      calcularProximoVencimentoAposPagamento({
        proximoVencimentoAtual: '2026-12-20',
        diaVencimento: 20,
        diasProrrogacao: 10,
        todayBrt: '2026-12-25',
      })
    ).toBe('2027-01-20');

    // Pago após longo bloqueio (D+45)
    expect(
      calcularProximoVencimentoAposPagamento({
        proximoVencimentoAtual: '2026-10-20',
        diaVencimento: 20,
        diasProrrogacao: 10,
        todayBrt: '2026-12-04',
      })
    ).toBe('2027-01-03');
  });

  it('formats BRL and normalizes slugs', () => {
    expect(formatCentavosBRL(9900)).toContain('99,00');
    expect(normalizeSlug('Studio Gabriela Cordeiro!')).toBe('studiogabrielacordeiro');
  });
});
