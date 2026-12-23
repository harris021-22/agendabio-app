export type DiaSemanaKey = '0' | '1' | '2' | '3' | '4' | '5' | '6';

export interface ExpedienteDia {
  ativo: boolean;
  inicio: string; // "HH:mm"
  fim: string; // "HH:mm"
  almocoInicio?: string; // "HH:mm"
  almocoFim?: string; // "HH:mm"
}

export type Expediente = Record<DiaSemanaKey, ExpedienteDia>;

export interface StudioCores {
  primaria: string;
  secundaria: string;
  fundo: string;
}

export type LinkBioTipo = 'whatsapp' | 'instagram' | 'maps' | 'outro';

export interface LinkBio {
  titulo: string;
  descricao?: string;
  url: string;
  tipo: LinkBioTipo;
}

export type StudioNicho = 'cilios' | 'unhas' | 'barbearia' | 'estetica';

export type StudioAcessoStatus = 'ativo' | 'aviso' | 'bloqueado';

export type SaasStatusFinanceiro =
  | 'em_dia'
  | 'vencendo'
  | 'prorrogacao'
  | 'bloqueado'
  | 'trial'
  | 'isento';

export type SaasFaturaStatus = 'pendente' | 'paga' | 'cancelada';

export interface Studio {
  id: string;
  nome: string;
  slug: string;
  dominioProprio: string | null;
  ownerId: string;
  nicho: string;
  subtitulo?: string;
  bio: string;
  logoUrl: string;
  fotoCapaUrl?: string;
  cores: StudioCores;
  linksBio: LinkBio[];
  regras?: string[];
  expediente: Expediente;
  intervaloGradeMinutos: number;
  /** Quantos dias à frente (incluindo hoje) a cliente pode agendar. Padrão: 30 */
  diasAntecedencia?: number;
  /** Antecedência mínima (em horas) para a cliente cancelar ou alterar o agendamento. 0 = sem limite. Padrão: 24 */
  horasAntecedenciaAlteracao?: number;
  adminFcmTokens: string[];
  /** Estado operacional de acesso SaaS (ausente = 'ativo'). */
  acessoStatus?: StudioAcessoStatus;
  /** Data limite ("YYYY-MM-DD") da prorrogação antes do bloqueio automático. */
  acessoProrrogacaoAte?: string;
  /** Quando bloqueado, define se o Link na Bio também sai do ar. Padrão: false (mantém Bio ativa). */
  acessoBloquearBio?: boolean;
  /** Aviso opcional exibido no topo do /admin do cliente. */
  acessoAvisoAdmin?: string;
  /** Saldo inicial (em centavos) configurado para o Fluxo de Caixa Linear do estúdio. */
  caixaSaldoInicialCentavos?: number;
}

export interface SaasAssinatura {
  studioId: string;
  plano: string;
  valorCentavos: number;
  diaVencimento: number;
  proximoVencimento: string; // "YYYY-MM-DD"
  diasProrrogacao: number;
  statusFinanceiro: SaasStatusFinanceiro;
  autoBloqueioAtivo: boolean;
  isento?: boolean;
  contatoDonaNome?: string;
  contatoDonaWhatsapp?: string;
  contatoDonaEmail?: string;
  notasInternas?: string;
  ultimoAvisoPushKey?: string;
  ultimoPagamentoEmMs?: number;
  criadoEmMs?: number;
  atualizadoEmMs?: number;
}

export interface SaasFatura {
  orderNsu: string;
  studioId: string;
  studioNome?: string;
  referenciaMes: string; // "YYYY-MM"
  descricao: string;
  valorCentavos: number;
  status: SaasFaturaStatus;
  metodo?: 'infinitepay' | 'manual_pix' | 'manual_outro';
  checkoutUrl?: string;
  slugInfinitepay?: string;
  transactionNsu?: string;
  receiptUrl?: string;
  captureMethod?: string;
  installments?: number;
  paidAmount?: number;
  observacao?: string;
  pagoEmMs?: number;
  criadoEmMs?: number;
}

export interface SaasConfigBilling {
  infinitepayHandle: string;
  whatsappSuporte: string;
  diasProrrogacaoPadrao: number;
  valorMensalPadraoCentavos: number;
  webhookUrl: string;
  apiKeyConfigurada?: boolean;
  webhookUrlEfetiva?: string;
}

export interface MinhaAssinaturaResumo {
  configurada: boolean;
  acessoStatus: StudioAcessoStatus;
  acessoBloquearBio: boolean;
  plano: string;
  valorCentavos: number;
  diaVencimento: number;
  proximoVencimento: string;
  diasProrrogacao: number;
  prorrogacaoAte?: string;
  diasAtraso: number;
  diasRestantesProrrogacao: number;
  statusFinanceiro: SaasStatusFinanceiro;
  isento: boolean;
  whatsappSuporte: string;
  infinitepayPronto: boolean;
  faturas: SaasFatura[];
}

export interface Servico {
  id: string;
  nome: string;
  descricao?: string;
  preco: number;
  duracaoMinutos: number;
  ativo: boolean;
}

export interface BloqueioHorario {
  id: string;
  inicio: string; // "HH:mm"
  fim: string; // "HH:mm"
  motivo?: string;
}

export interface HorarioOcupado {
  agendamentoId: string;
  inicio: string; // "HH:mm"
  fim: string; // "HH:mm"
}

export interface DisponibilidadeDia {
  diaBloqueado: boolean;
  motivoBloqueio?: string;
  bloqueios: BloqueioHorario[];
  ocupados: HorarioOcupado[];
}

export type AgendamentoStatus =
  | 'confirmado'
  | 'concluido'
  | 'cancelado_admin'
  | 'cancelado_cliente';

export type AgendamentoOrigem = 'app_cliente' | 'encaixe_admin';

export interface AgendamentoServicoItem {
  id: string;
  nome: string;
  preco: number;
  duracaoMinutos: number;
}

export interface Agendamento {
  id: string;
  studioId: string;
  studioNome: string;
  clienteUid: string | null;
  clienteNome: string;
  clienteWhatsapp: string;
  servicos: AgendamentoServicoItem[];
  duracaoTotal: number;
  valorTotal: number;
  data: string; // "YYYY-MM-DD"
  horaInicio: string; // "HH:mm"
  horaFim: string; // "HH:mm"
  timestampInicioMs: number;
  status: AgendamentoStatus;
  origem: AgendamentoOrigem;
  motivoCancelamento?: string;
  motivoAlteracao?: string;
  lembreteDiaEnviado: boolean;
  lembrete30minEnviado: boolean;
  criadoEmMs: number;
}

export interface UsuarioProfile {
  uid: string;
  nome: string;
  email: string;
  whatsapp: string;
  fcmTokens: string[];
}

export type AppMode = 'public' | 'admin';

export type TenantResolution =
  | {
      kind: 'custom_domain';
      hostname: string;
      mode: AppMode;
    }
  | {
      kind: 'slug';
      slug: string;
      mode: AppMode;
    }
  | {
      kind: 'demo';
      nome: string;
      nicho: StudioNicho;
      cores?: Partial<StudioCores>;
      subtitulo?: string;
      bio?: string;
      ig?: string;
      foto?: string;
      mode: AppMode | 'present' | 'caixa';
    }
  | {
      kind: 'super_admin';
    }
  | {
      kind: 'landing';
    };
