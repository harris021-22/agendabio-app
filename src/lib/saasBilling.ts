import type { SaasStatusFinanceiro, StudioAcessoStatus } from '../types/domain';

export const DEFAULT_DIAS_PRORROGACAO = 10;
export const DEFAULT_DIAS_AVISO_PREVIO = 5;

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

export function getTodayBrtISO(referenceDate: Date = new Date()): string {
  const brtMs = referenceDate.getTime() - 3 * 60 * 60 * 1000;
  const brt = new Date(brtMs);
  const y = brt.getUTCFullYear();
  const m = String(brt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(brt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseIso: string, daysToAdd: number): string {
  return utcNoonMsToIso(isoToUtcNoonMs(baseIso) + Math.round(daysToAdd) * MS_PER_DAY);
}

/**
 * Diferença inteira em dias (`toIso - fromIso`).
 * Ex.: diffDaysISO('2026-01-10', '2026-01-12') === 2
 */
export function diffDaysISO(fromIso: string, toIso: string): number {
  return Math.round((isoToUtcNoonMs(toIso) - isoToUtcNoonMs(fromIso)) / MS_PER_DAY);
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0, 12, 0, 0)).getUTCDate();
}

/**
 * Soma meses mantendo o dia de vencimento desejado e ajustando para o último dia do mês quando necessário.
 * Ex.: ('2026-01-31', 31, 1) -> '2026-02-28'
 */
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
  todayBrt?: string;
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

  const todayBrt = input.todayBrt || getTodayBrtISO();
  const diasProrrogacao = normalizeDiasProrrogacao(input.diasProrrogacao);
  const diffFromTodayToDue = diffDaysISO(todayBrt, input.proximoVencimento);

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

export interface CalcularProximoVencimentoInput {
  proximoVencimentoAtual: string;
  diaVencimento: number;
  diasProrrogacao?: number;
  todayBrt?: string;
}

export function calcularProximoVencimentoAposPagamento(
  input: CalcularProximoVencimentoInput
): string {
  const todayBrt = input.todayBrt || getTodayBrtISO();
  const diasProrrogacao = normalizeDiasProrrogacao(input.diasProrrogacao);
  const limiteProrrogacao = addDaysISO(input.proximoVencimentoAtual, diasProrrogacao);

  if (todayBrt <= limiteProrrogacao) {
    return addMonthsKeepingDayISO(input.proximoVencimentoAtual, input.diaVencimento, 1);
  }

  // Pago após longo período bloqueado: concede 1 mês completo a partir da data do pagamento
  return addDaysISO(todayBrt, 30);
}

export function formatCentavosBRL(centavos: number): string {
  const value = (Number.isFinite(centavos) ? centavos : 0) / 100;
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatDateBR(isoDate?: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function normalizeSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 48);
}

export function normalizeWhatsappDigits(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

export function buildWhatsappCobrancaUrl(params: {
  whatsapp: string;
  studioNome: string;
  valorCentavos: number;
  proximoVencimento: string;
  statusFinanceiro: SaasStatusFinanceiro;
  adminUrl?: string;
}): string {
  const phone = normalizeWhatsappDigits(params.whatsapp);
  if (!phone) return '';
  const valor = formatCentavosBRL(params.valorCentavos);
  const dataBr = formatDateBR(params.proximoVencimento);

  let msg: string;
  if (params.statusFinanceiro === 'bloqueado') {
    msg = `Olá! O acesso administrativo e o agendamento online do *${params.studioNome}* estão temporariamente suspensos por pendência da mensalidade (${valor}, venc. ${dataBr}).`;
  } else if (params.statusFinanceiro === 'prorrogacao') {
    msg = `Olá! Lembrete amigável: a mensalidade do *${params.studioNome}* (${valor}) venceu em ${dataBr} e está no período de prorrogação de 10 dias.`;
  } else {
    msg = `Olá! Segue o lembrete da mensalidade do *${params.studioNome}* no valor de ${valor} com vencimento em ${dataBr}.`;
  }

  if (params.adminUrl) {
    msg += `\n\nVocê pode pagar direto pelo seu painel (Pix ou Cartão):\n${params.adminUrl}`;
  }

  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

export function getStatusFinanceiroMeta(status: SaasStatusFinanceiro): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case 'em_dia':
      return { label: 'Em dia', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'vencendo':
      return { label: 'Vencendo', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' };
    case 'prorrogacao':
      return { label: 'Prorrogação', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'bloqueado':
      return { label: 'Bloqueado', badgeClass: 'bg-red-50 text-red-700 border-red-200' };
    case 'trial':
      return { label: 'Trial', badgeClass: 'bg-violet-50 text-violet-700 border-violet-200' };
    case 'isento':
      return { label: 'Isento', badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-200' };
  }
}
