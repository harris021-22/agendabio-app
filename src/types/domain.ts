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
      mode: AppMode;
    }
  | {
      kind: 'landing';
    };
