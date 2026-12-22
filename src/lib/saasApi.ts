import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  type Timestamp,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from './firebase';
import type {
  MinhaAssinaturaResumo,
  SaasAssinatura,
  SaasConfigBilling,
  SaasFatura,
  SaasStatusFinanceiro,
  Studio,
  StudioAcessoStatus,
  StudioNicho,
} from '../types/domain';

function tsToMs(value: unknown): number | undefined {
  const ts = value as Timestamp | undefined;
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : undefined;
}

export async function callObterMinhaAssinatura(studioId: string): Promise<MinhaAssinaturaResumo> {
  if (!functions) throw new Error('Cloud Functions não configuradas neste ambiente.');
  const fn = httpsCallable<{ studioId: string }, MinhaAssinaturaResumo>(
    functions,
    'obterMinhaAssinatura'
  );
  const res = await fn({ studioId });
  return res.data;
}

export async function callCriarCheckoutMensalidade(
  studioId: string
): Promise<{ orderNsu: string; checkoutUrl: string }> {
  if (!functions) throw new Error('Cloud Functions não configuradas neste ambiente.');
  const fn = httpsCallable<{ studioId: string }, { orderNsu: string; checkoutUrl: string }>(
    functions,
    'criarCheckoutMensalidade'
  );
  const res = await fn({ studioId });
  return res.data;
}

export interface VerificarPagamentoResult {
  paid: boolean;
  alreadyPaid: boolean;
  novoVencimento?: string;
  acessoStatus?: StudioAcessoStatus;
}

export async function callVerificarPagamentoMensalidade(input: {
  studioId: string;
  orderNsu: string;
  transactionNsu?: string;
  slug?: string;
}): Promise<VerificarPagamentoResult> {
  if (!functions) throw new Error('Cloud Functions não configuradas neste ambiente.');
  const fn = httpsCallable<typeof input, VerificarPagamentoResult>(
    functions,
    'verificarPagamentoMensalidade'
  );
  const res = await fn(input);
  return res.data;
}

export interface CriarStudioMasterInput {
  nome: string;
  slug?: string;
  nicho: StudioNicho;
  donaNome: string;
  donaEmail: string;
  donaWhatsapp: string;
  plano: string;
  valorCentavos: number;
  diaVencimento: number;
  proximoVencimento: string;
  diasProrrogacao: number;
  acessoBloquearBio: boolean;
  dominioProprio?: string | null;
  isento?: boolean;
}

export interface CriarStudioMasterResult {
  ok: boolean;
  studioId: string;
  publicUrl: string;
  adminUrl: string;
  donaEmail: string;
  senhaTemporaria: string | null;
}

export async function callSuperAdminCriarStudio(
  input: CriarStudioMasterInput
): Promise<CriarStudioMasterResult> {
  if (!functions) throw new Error('Cloud Functions não configuradas neste ambiente.');
  const fn = httpsCallable<CriarStudioMasterInput, CriarStudioMasterResult>(
    functions,
    'superAdminCriarStudio'
  );
  const res = await fn(input);
  return res.data;
}

export interface SalvarAssinaturaMasterInput {
  studioId: string;
  plano: string;
  valorCentavos: number;
  diaVencimento: number;
  proximoVencimento: string;
  diasProrrogacao: number;
  autoBloqueioAtivo: boolean;
  isento: boolean;
  acessoStatus?: StudioAcessoStatus;
  statusFinanceiro?: SaasStatusFinanceiro;
  acessoBloquearBio: boolean;
  acessoAvisoAdmin?: string;
  dominioProprio?: string | null;
  contatoDonaNome?: string;
  contatoDonaWhatsapp?: string;
  contatoDonaEmail?: string;
  notasInternas?: string;
}

export async function callSuperAdminSalvarAssinatura(
  input: SalvarAssinaturaMasterInput
): Promise<{ ok: boolean; acessoStatus: StudioAcessoStatus; statusFinanceiro: SaasStatusFinanceiro }> {
  if (!functions) throw new Error('Cloud Functions não configuradas neste ambiente.');
  const fn = httpsCallable<
    SalvarAssinaturaMasterInput,
    { ok: boolean; acessoStatus: StudioAcessoStatus; statusFinanceiro: SaasStatusFinanceiro }
  >(functions, 'superAdminSalvarAssinatura');
  const res = await fn(input);
  return res.data;
}

export async function callSuperAdminRegistrarPagamentoManual(input: {
  studioId: string;
  valorCentavos?: number;
  metodo?: 'manual_pix' | 'manual_outro';
  observacao?: string;
}): Promise<{ ok: boolean; orderNsu: string; alreadyPaid: boolean; novoVencimento?: string }> {
  if (!functions) throw new Error('Cloud Functions não configuradas neste ambiente.');
  const fn = httpsCallable<
    typeof input,
    { ok: boolean; orderNsu: string; alreadyPaid: boolean; novoVencimento?: string }
  >(functions, 'superAdminRegistrarPagamentoManual');
  const res = await fn(input);
  return res.data;
}

export async function callSuperAdminObterConfigBilling(): Promise<SaasConfigBilling> {
  if (!functions) throw new Error('Cloud Functions não configuradas neste ambiente.');
  const fn = httpsCallable<void, SaasConfigBilling>(functions, 'superAdminObterConfigBilling');
  const res = await fn();
  return res.data;
}

export async function callSuperAdminSalvarConfigBilling(input: {
  infinitepayHandle: string;
  whatsappSuporte: string;
  diasProrrogacaoPadrao: number;
  valorMensalPadraoCentavos: number;
  webhookUrl?: string;
}): Promise<{ ok: boolean; apiKeyConfigurada: boolean; infinitepayHandle: string; webhookUrlEfetiva: string }> {
  if (!functions) throw new Error('Cloud Functions não configuradas neste ambiente.');
  const fn = httpsCallable<
    typeof input,
    { ok: boolean; apiKeyConfigurada: boolean; infinitepayHandle: string; webhookUrlEfetiva: string }
  >(functions, 'superAdminSalvarConfigBilling');
  const res = await fn(input);
  return res.data;
}

export async function callSuperAdminExcluirStudio(
  studioId: string
): Promise<{ ok: boolean; studioId: string }> {
  if (!functions) throw new Error('Cloud Functions não configuradas neste ambiente.');
  const fn = httpsCallable<{ studioId: string }, { ok: boolean; studioId: string }>(
    functions,
    'superAdminExcluirStudio'
  );
  const res = await fn({ studioId });
  return res.data;
}

export async function fetchAllStudiosMaster(): Promise<Studio[]> {
  if (!db) return [];
  const snap = await getDocs(collection(db, 'studios'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Studio, 'id'>) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

export async function fetchAllAssinaturasMaster(): Promise<Record<string, SaasAssinatura>> {
  if (!db) return {};
  const snap = await getDocs(collection(db, 'saasAssinaturas'));
  const map: Record<string, SaasAssinatura> = {};
  for (const d of snap.docs) {
    const raw = d.data() as Record<string, unknown>;
    map[d.id] = {
      studioId: d.id,
      plano: String(raw.plano || 'Padrão'),
      valorCentavos: Number(raw.valorCentavos || 0),
      diaVencimento: Number(raw.diaVencimento || 10),
      proximoVencimento: String(raw.proximoVencimento || ''),
      diasProrrogacao: Number(raw.diasProrrogacao ?? 10),
      statusFinanceiro: (raw.statusFinanceiro as SaasStatusFinanceiro) || 'em_dia',
      autoBloqueioAtivo: raw.autoBloqueioAtivo !== false,
      isento: Boolean(raw.isento),
      contatoDonaNome: raw.contatoDonaNome ? String(raw.contatoDonaNome) : undefined,
      contatoDonaWhatsapp: raw.contatoDonaWhatsapp ? String(raw.contatoDonaWhatsapp) : undefined,
      contatoDonaEmail: raw.contatoDonaEmail ? String(raw.contatoDonaEmail) : undefined,
      notasInternas: raw.notasInternas ? String(raw.notasInternas) : undefined,
      ultimoAvisoPushKey: raw.ultimoAvisoPushKey ? String(raw.ultimoAvisoPushKey) : undefined,
      ultimoPagamentoEmMs: tsToMs(raw.ultimoPagamentoEm),
      criadoEmMs: tsToMs(raw.criadoEm),
      atualizadoEmMs: tsToMs(raw.atualizadoEm),
    };
  }
  return map;
}

export async function fetchFaturasStudioMaster(studioId: string): Promise<SaasFatura[]> {
  if (!db) return [];
  const q = query(
    collection(db, 'saasAssinaturas', studioId, 'faturas'),
    orderBy('criadoEm', 'desc'),
    limit(20)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const raw = d.data() as Record<string, unknown>;
    return {
      orderNsu: d.id,
      studioId,
      studioNome: raw.studioNome ? String(raw.studioNome) : undefined,
      referenciaMes: String(raw.referenciaMes || ''),
      descricao: String(raw.descricao || ''),
      valorCentavos: Number(raw.valorCentavos || 0),
      status: (raw.status as SaasFatura['status']) || 'pendente',
      metodo: raw.metodo as SaasFatura['metodo'],
      checkoutUrl: raw.checkoutUrl ? String(raw.checkoutUrl) : undefined,
      slugInfinitepay: raw.slugInfinitepay ? String(raw.slugInfinitepay) : undefined,
      transactionNsu: raw.transactionNsu ? String(raw.transactionNsu) : undefined,
      receiptUrl: raw.receiptUrl ? String(raw.receiptUrl) : undefined,
      captureMethod: raw.captureMethod ? String(raw.captureMethod) : undefined,
      installments: typeof raw.installments === 'number' ? raw.installments : undefined,
      paidAmount: typeof raw.paidAmount === 'number' ? raw.paidAmount : undefined,
      observacao: raw.observacao ? String(raw.observacao) : undefined,
      pagoEmMs: tsToMs(raw.pagoEm),
      criadoEmMs: tsToMs(raw.criadoEm),
    };
  });
}
