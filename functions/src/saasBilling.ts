export type StudioAcessoStatus = 'ativo' | 'aviso' | 'bloqueado';

export type SaasStatusFinanceiro =
  | 'em_dia'
  | 'vencendo'
  | 'prorrogacao'
  | 'bloqueado'
  | 'trial'
  | 'isento';

export type StudioNicho = 'cilios' | 'unhas' | 'barbearia' | 'estetica';

export const DEFAULT_DIAS_PRORROGACAO = 10;
export const DEFAULT_DIAS_AVISO_PREVIO = 5;
export const RESERVED_SLUGS = new Set(['demo', 'master', 'api', '__']);

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isoToUtcNoonMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

function utcNoonMsToIso(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseIso: string, daysToAdd: number): string {
  return utcNoonMsToIso(isoToUtcNoonMs(baseIso) + Math.round(daysToAdd) * MS_PER_DAY);
}

export function diffDaysISO(fromIso: string, toIso: string): number {
  return Math.round((isoToUtcNoonMs(toIso) - isoToUtcNoonMs(fromIso)) / MS_PER_DAY);
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0, 12, 0, 0)).getUTCDate();
}

export function addMonthsKeepingDayISO(
  baseIso: string,
  diaVencimento: number,
  monthsToAdd = 1
): string {
  const [yRaw, mRaw] = baseIso.split('-').map(Number);
  const totalMonths = yRaw * 12 + (mRaw - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth0 = totalMonths % 12;
  const clampedDay = Math.max(
    1,
    Math.min(Math.round(diaVencimento) || 1, daysInMonth(targetYear, targetMonth0))
  );
  return `${targetYear}-${String(targetMonth0 + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function normalizeDiasProrrogacao(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_DIAS_PRORROGACAO;
  }
  return Math.max(0, Math.min(90, Math.round(value)));
}

export interface CalcularStatusAssinaturaInput {
  proximoVencimento: string;
  diasProrrogacao?: number;
  todayBrt: string;
  isento?: boolean;
}

export interface CalcularStatusAssinaturaResult {
  statusFinanceiro: SaasStatusFinanceiro;
  acessoStatus: StudioAcessoStatus;
  diasAtraso: number;
  diasAteVencimento: number;
  diasRestantesProrrogacao: number;
  prorrogacaoAte?: string;
}

export function calcularStatusAssinatura(
  input: CalcularStatusAssinaturaInput
): CalcularStatusAssinaturaResult {
  if (input.isento) {
    return {
      statusFinanceiro: 'isento',
      acessoStatus: 'ativo',
      diasAtraso: 0,
      diasAteVencimento: 0,
      diasRestantesProrrogacao: 0,
      prorrogacaoAte: undefined,
    };
  }

  const diasProrrogacao = normalizeDiasProrrogacao(input.diasProrrogacao);
  const diffFromTodayToDue = diffDaysISO(input.todayBrt, input.proximoVencimento);

  if (diffFromTodayToDue >= 0) {
    return {
      statusFinanceiro: diffFromTodayToDue <= DEFAULT_DIAS_AVISO_PREVIO ? 'vencendo' : 'em_dia',
      acessoStatus: 'ativo',
      diasAtraso: 0,
      diasAteVencimento: diffFromTodayToDue,
      diasRestantesProrrogacao: 0,
      prorrogacaoAte: undefined,
    };
  }

  const diasAtraso = -diffFromTodayToDue;
  const prorrogacaoAte = addDaysISO(input.proximoVencimento, diasProrrogacao);

  if (diasAtraso <= diasProrrogacao) {
    return {
      statusFinanceiro: 'prorrogacao',
      acessoStatus: 'aviso',
      diasAtraso,
      diasAteVencimento: 0,
      diasRestantesProrrogacao: Math.max(1, diasProrrogacao - diasAtraso + 1),
      prorrogacaoAte,
    };
  }

  return {
    statusFinanceiro: 'bloqueado',
    acessoStatus: 'bloqueado',
    diasAtraso,
    diasAteVencimento: 0,
    diasRestantesProrrogacao: 0,
    prorrogacaoAte,
  };
}

export function calcularProximoVencimentoAposPagamento(input: {
  proximoVencimentoAtual: string;
  diaVencimento: number;
  diasProrrogacao?: number;
  todayBrt: string;
}): string {
  const diasProrrogacao = normalizeDiasProrrogacao(input.diasProrrogacao);
  const limiteProrrogacao = addDaysISO(input.proximoVencimentoAtual, diasProrrogacao);
  if (input.todayBrt <= limiteProrrogacao) {
    return addMonthsKeepingDayISO(input.proximoVencimentoAtual, input.diaVencimento, 1);
  }
  return addDaysISO(input.todayBrt, 30);
}

export function getReferenceMonthBrt(isoDate: string): string {
  if (/^\d{4}-\d{2}/.test(isoDate)) {
    return isoDate.slice(0, 7);
  }
  return '2026-01';
}

export function normalizeSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 48);
}

export function formatCentavosBRL(centavos: number): string {
  const value = (Number.isFinite(centavos) ? centavos : 0) / 100;
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatDateBR(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export interface StudioNichoPreset {
  subtitulo: string;
  bio: string;
  cores: { primaria: string; secundaria: string; fundo: string };
  servicos: Array<{ id: string; nome: string; preco: number; duracaoMinutos: number; ativo: boolean }>;
}

export const DEFAULT_EXPEDIENTE_PRESET = {
  '0': { ativo: false, inicio: '09:00', fim: '13:00' },
  '1': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '2': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '3': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '4': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '5': { ativo: true, inicio: '09:00', fim: '19:00', almocoInicio: '12:00', almocoFim: '13:00' },
  '6': { ativo: true, inicio: '09:00', fim: '16:00' },
};

export const STUDIO_NICHO_PRESETS: Record<StudioNicho, StudioNichoPreset> = {
  cilios: {
    subtitulo: 'Lash & Brow Designer',
    bio: 'Atendimento com horário marcado em cílios e sobrancelhas.',
    cores: { primaria: '#7D604E', secundaria: '#F3ECE6', fundo: '#F8F3EF' },
    servicos: [
      { id: 'volume-brasileiro', nome: 'Volume Brasileiro', preco: 160, duracaoMinutos: 90, ativo: true },
      { id: 'fio-a-fio', nome: 'Fio a Fio Clássico', preco: 140, duracaoMinutos: 90, ativo: true },
      { id: 'design-henna', nome: 'Design com Henna', preco: 60, duracaoMinutos: 40, ativo: true },
    ],
  },
  unhas: {
    subtitulo: 'Nail Designer',
    bio: 'Cuidados especializados para suas unhas com horário marcado.',
    cores: { primaria: '#856552', secundaria: '#F4ECE6', fundo: '#F9F4F0' },
    servicos: [
      { id: 'alongamento-gel', nome: 'Alongamento em Gel', preco: 150, duracaoMinutos: 120, ativo: true },
      { id: 'banho-de-gel', nome: 'Banho de Gel', preco: 90, duracaoMinutos: 60, ativo: true },
      { id: 'esmaltacao-gel', nome: 'Esmaltação em Gel', preco: 70, duracaoMinutos: 50, ativo: true },
    ],
  },
  barbearia: {
    subtitulo: 'Barbearia & Visagismo',
    bio: 'Corte, barba e atendimento sob medida com horário marcado.',
    cores: { primaria: '#1F3B2E', secundaria: '#E9EFEA', fundo: '#F6F5F0' },
    servicos: [
      { id: 'corte', nome: 'Corte Masculino', preco: 55, duracaoMinutos: 40, ativo: true },
      { id: 'barba', nome: 'Barba Completa', preco: 45, duracaoMinutos: 30, ativo: true },
      { id: 'combo', nome: 'Corte + Barba', preco: 90, duracaoMinutos: 60, ativo: true },
    ],
  },
  estetica: {
    subtitulo: 'Estética Avançada',
    bio: 'Protocolos faciais e corporais personalizados com horário marcado.',
    cores: { primaria: '#28525C', secundaria: '#EBF1F3', fundo: '#F7F9FA' },
    servicos: [
      { id: 'limpeza-pele', nome: 'Limpeza de Pele Profunda', preco: 150, duracaoMinutos: 60, ativo: true },
      { id: 'drenagem', nome: 'Drenagem Linfática', preco: 130, duracaoMinutos: 60, ativo: true },
      { id: 'avaliacao', nome: 'Avaliação Personalizada', preco: 50, duracaoMinutos: 30, ativo: true },
    ],
  },
};
