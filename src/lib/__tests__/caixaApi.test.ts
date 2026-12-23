import { describe, expect, it } from 'vitest';
import { addMonthsKey, getMonthDateClamped } from '../../components/caixa/CaixaLinearPanel';
import { mapAgendamentosToCaixaEntries, mapSaasToCaixaEntries } from '../caixaApi';
import type { Agendamento, SaasAssinatura, SaasFatura, Studio } from '../../types/domain';

const baseStudio = (id: string, nome: string, acessoStatus?: Studio['acessoStatus']): Studio => ({
  id,
  nome,
  slug: id,
  dominioProprio: null,
  ownerId: 'owner-1',
  nicho: 'cilios',
  bio: '',
  logoUrl: '',
  cores: { primaria: '#1B1815', secundaria: '#DFC286', fundo: '#F4EDE3' },
  linksBio: [],
  expediente: {
    '0': { ativo: false, inicio: '09:00', fim: '13:00' },
    '1': { ativo: true, inicio: '09:00', fim: '18:00' },
    '2': { ativo: true, inicio: '09:00', fim: '18:00' },
    '3': { ativo: true, inicio: '09:00', fim: '18:00' },
    '4': { ativo: true, inicio: '09:00', fim: '18:00' },
    '5': { ativo: true, inicio: '09:00', fim: '18:00' },
    '6': { ativo: false, inicio: '09:00', fim: '13:00' },
  },
  intervaloGradeMinutos: 30,
  adminFcmTokens: [],
  acessoStatus,
});

const baseAg = (overrides: Partial<Agendamento>): Agendamento => ({
  id: 'ag-1',
  studioId: 'st-1',
  studioNome: 'Studio',
  clienteUid: 'cli-1',
  clienteNome: 'Mariana',
  clienteWhatsapp: '11999990000',
  servicos: [{ id: 's1', nome: 'Volume Brasileiro', preco: 150, duracaoMinutos: 90 }],
  duracaoTotal: 90,
  valorTotal: 150,
  data: '2026-12-23',
  horaInicio: '10:00',
  horaFim: '11:30',
  timestampInicioMs: 0,
  status: 'concluido',
  origem: 'app_cliente',
  lembreteDiaEnviado: false,
  lembrete30minEnviado: false,
  criadoEmMs: 0,
  ...overrides,
});

describe('caixa date helpers', () => {
  it('handles year rollover and day clamping safely', () => {
    expect(addMonthsKey('2026-12', 1)).toBe('2027-01');
    expect(addMonthsKey('2027-01', -1)).toBe('2026-12');
    expect(getMonthDateClamped('2027-02', 31)).toBe('2027-02-28');
    expect(getMonthDateClamped('2026-11', 31)).toBe('2026-11-30');
  });
});

describe('mapAgendamentosToCaixaEntries', () => {
  const todayIso = '2026-12-23';

  it('converts reais to centavos and classifies status accurately', () => {
    const entries = mapAgendamentosToCaixaEntries(
      [
        baseAg({ id: '1', data: '2026-12-20', status: 'concluido', valorTotal: 150.5 }),
        baseAg({ id: '2', data: '2026-12-23', status: 'confirmado', valorTotal: 180 }),
        baseAg({ id: '3', data: '2026-12-28', status: 'confirmado', valorTotal: 220 }),
        baseAg({ id: '4', data: '2026-12-21', status: 'confirmado', valorTotal: 99 }), // past uncompleted -> ignored
        baseAg({ id: '5', data: '2026-12-22', status: 'cancelado_admin', valorTotal: 150 }), // canceled -> ignored
        baseAg({ id: '6', data: '2026-12-22', status: 'cancelado_cliente', valorTotal: 150 }), // canceled -> ignored
        baseAg({ id: '7', data: '2026-12-23', status: 'concluido', valorTotal: 0 }), // zero -> ignored
      ],
      todayIso
    );

    expect(entries).toHaveLength(3);
    expect(entries.find((e) => e.id === 'ag-1')).toMatchObject({
      valorCentavos: 15050,
      status: 'realizado',
      origem: 'automatico',
      tipo: 'entrada',
    });
    expect(entries.find((e) => e.id === 'ag-2')).toMatchObject({
      valorCentavos: 18000,
      status: 'previsto',
    });
    expect(entries.find((e) => e.id === 'ag-3')).toMatchObject({
      valorCentavos: 22000,
      status: 'previsto',
    });
  });
});

describe('mapSaasToCaixaEntries', () => {
  const todayIso = '2026-12-23';

  it('deduplicates paid months and skips exempt or blocked studios in forecasts', () => {
    const studios = [
      baseStudio('ativo1', 'Studio Ativo', 'ativo'),
      baseStudio('isento1', 'Studio Isento', 'ativo'),
      baseStudio('bloq1', 'Studio Bloqueado', 'bloqueado'),
    ];

    const assinaturas: Record<string, SaasAssinatura> = {
      ativo1: {
        studioId: 'ativo1',
        plano: 'Pro',
        valorCentavos: 9900,
        diaVencimento: 10,
        proximoVencimento: '2026-12-28',
        diasProrrogacao: 10,
        statusFinanceiro: 'em_dia',
        autoBloqueioAtivo: true,
        isento: false,
      },
      isento1: {
        studioId: 'isento1',
        plano: 'Parceria',
        valorCentavos: 9900,
        diaVencimento: 10,
        proximoVencimento: '2027-01-10',
        diasProrrogacao: 10,
        statusFinanceiro: 'isento',
        autoBloqueioAtivo: false,
        isento: true,
      },
      bloq1: {
        studioId: 'bloq1',
        plano: 'Pro',
        valorCentavos: 9900,
        diaVencimento: 10,
        proximoVencimento: '2026-11-10',
        diasProrrogacao: 10,
        statusFinanceiro: 'bloqueado',
        autoBloqueioAtivo: true,
        isento: false,
      },
    };

    const faturasPagas: SaasFatura[] = [
      {
        orderNsu: 'ord-1',
        studioId: 'ativo1',
        studioNome: 'Studio Ativo',
        referenciaMes: '2026-12',
        descricao: 'Mensalidade 2026-12',
        valorCentavos: 9900,
        paidAmount: 9900,
        status: 'paga',
        metodo: 'infinitepay',
        pagoEmMs: Date.parse('2026-12-10T14:00:00Z'),
      },
    ];

    const entries = mapSaasToCaixaEntries({
      studios,
      assinaturas,
      faturasPagas,
      todayIso,
      mesesProjecao: 3,
    });

    const realized = entries.filter((e) => e.status === 'realizado');
    const forecast = entries.filter((e) => e.status === 'previsto');

    expect(realized).toHaveLength(1);
    expect(realized[0]).toMatchObject({
      id: 'fat-ativo1-ord-1',
      data: '2026-12-10',
      hora: '11:00',
      valorCentavos: 9900,
      metodo: 'infinitepay',
    });

    // 2026-12 already paid -> only 2027-01 and 2027-02 should be forecasted for ativo1
    expect(forecast).toHaveLength(2);
    expect(forecast.map((e) => e.data)).toEqual(['2027-01-10', '2027-02-10']);
  });
});
