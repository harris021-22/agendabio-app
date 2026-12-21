import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
  onSnapshot,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from './firebase';
import type {
  Agendamento,
  AgendamentoOrigem,
  AgendamentoServicoItem,
  DisponibilidadeDia,
  Servico,
  Studio,
} from '../types/domain';

function mapAgendamentoDoc(id: string, raw: Record<string, unknown>): Agendamento {
  const tsInicio = raw.timestampInicio as Timestamp | undefined;
  const tsCriado = raw.criadoEm as Timestamp | undefined;
  return {
    id,
    studioId: String(raw.studioId || ''),
    studioNome: String(raw.studioNome || ''),
    clienteUid: (raw.clienteUid as string | null) ?? null,
    clienteNome: String(raw.clienteNome || ''),
    clienteWhatsapp: String(raw.clienteWhatsapp || ''),
    servicos: (raw.servicos as AgendamentoServicoItem[]) || [],
    duracaoTotal: Number(raw.duracaoTotal || 0),
    valorTotal: Number(raw.valorTotal || 0),
    data: String(raw.data || ''),
    horaInicio: String(raw.horaInicio || ''),
    horaFim: String(raw.horaFim || ''),
    timestampInicioMs: tsInicio && typeof tsInicio.toMillis === 'function' ? tsInicio.toMillis() : 0,
    status: (raw.status as Agendamento['status']) || 'confirmado',
    origem: (raw.origem as AgendamentoOrigem) || 'app_cliente',
    motivoCancelamento: raw.motivoCancelamento ? String(raw.motivoCancelamento) : undefined,
    motivoAlteracao: raw.motivoAlteracao ? String(raw.motivoAlteracao) : undefined,
    lembreteDiaEnviado: Boolean(raw.lembreteDiaEnviado),
    lembrete30minEnviado: Boolean(raw.lembrete30minEnviado),
    criadoEmMs: tsCriado && typeof tsCriado.toMillis === 'function' ? tsCriado.toMillis() : 0,
  };
}

export async function fetchServicosStudio(studioId: string): Promise<Servico[]> {
  if (!db) return [];
  const snap = await getDocs(collection(db, 'studios', studioId, 'servicos'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Servico, 'id'>) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/**
 * Escuta apenas 1 documento diário em disponibilidade/{YYYY-MM-DD}.
 */
export function subscribeDisponibilidadeDia(
  studioId: string,
  dateStr: string,
  onData: (disp: DisponibilidadeDia) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) {
    onData({ diaBloqueado: false, bloqueios: [], ocupados: [] });
    return () => {};
  }

  const ref = doc(db, 'studios', studioId, 'disponibilidade', dateStr);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData({ diaBloqueado: false, bloqueios: [], ocupados: [] });
        return;
      }
      const data = snap.data() as Partial<DisponibilidadeDia>;
      onData({
        diaBloqueado: Boolean(data.diaBloqueado),
        motivoBloqueio: data.motivoBloqueio,
        bloqueios: data.bloqueios || [],
        ocupados: data.ocupados || [],
      });
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

/**
 * Escuta estritamente os agendamentos da data selecionada na tela /admin.
 */
export function subscribeAgendamentosDia(
  studioId: string,
  dateStr: string,
  onData: (items: Agendamento[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) {
    onData([]);
    return () => {};
  }

  const q = query(
    collection(db, 'studios', studioId, 'agendamentos'),
    where('data', '==', dateStr),
    orderBy('horaInicio', 'asc')
  );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        mapAgendamentoDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function fetchMeusAgendamentos(
  studioId: string,
  clienteUid: string
): Promise<Agendamento[]> {
  if (!db) return [];
  const q = query(
    collection(db, 'studios', studioId, 'agendamentos'),
    where('clienteUid', '==', clienteUid),
    orderBy('timestampInicio', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) =>
    mapAgendamentoDoc(d.id, d.data() as Record<string, unknown>)
  );
}

export interface CriarAgendamentoInput {
  studioId: string;
  data: string;
  horaInicio: string;
  servicoIds: string[];
  clienteNome: string;
  clienteWhatsapp: string;
  origem: AgendamentoOrigem;
}

export async function callCriarAgendamento(
  input: CriarAgendamentoInput
): Promise<{ agendamentoId: string }> {
  if (!functions) {
    throw new Error('Cloud Functions não configuradas neste ambiente.');
  }
  const fn = httpsCallable<CriarAgendamentoInput, { agendamentoId: string }>(
    functions,
    'criarAgendamento'
  );
  const res = await fn(input);
  return res.data;
}

export interface CancelarAgendamentoInput {
  studioId: string;
  agendamentoId: string;
  motivoCancelamento?: string;
}

export async function callCancelarAgendamento(
  input: CancelarAgendamentoInput
): Promise<{ ok: boolean }> {
  if (!functions) {
    throw new Error('Cloud Functions não configuradas neste ambiente.');
  }
  const fn = httpsCallable<CancelarAgendamentoInput, { ok: boolean }>(
    functions,
    'cancelarAgendamento'
  );
  const res = await fn(input);
  return res.data;
}

export interface ReagendarAgendamentoInput {
  studioId: string;
  agendamentoId: string;
  novaData: string;
  novaHoraInicio: string;
  servicoIds?: string[];
  motivoAlteracao?: string;
}

export interface ReagendarAgendamentoResult {
  ok: boolean;
  data: string;
  horaInicio: string;
  horaFim: string;
  pushEnviado: boolean;
}

export async function callReagendarAgendamento(
  input: ReagendarAgendamentoInput
): Promise<ReagendarAgendamentoResult> {
  if (!functions) {
    throw new Error('Cloud Functions não configuradas neste ambiente.');
  }
  const fn = httpsCallable<ReagendarAgendamentoInput, ReagendarAgendamentoResult>(
    functions,
    'reagendarAgendamento'
  );
  const res = await fn(input);
  return res.data;
}

export type BloquearHorarioInput =
  | {
      studioId: string;
      data: string;
      acao: 'toggle_dia';
      diaBloqueado: boolean;
      motivoBloqueio?: string;
    }
  | {
      studioId: string;
      data: string;
      acao: 'adicionar_faixa';
      inicio: string;
      fim: string;
      motivo?: string;
    }
  | {
      studioId: string;
      data: string;
      acao: 'remover_faixa';
      bloqueioId: string;
    };

export async function callBloquearHorarioAdmin(
  input: BloquearHorarioInput
): Promise<{ ok: boolean }> {
  if (!functions) {
    throw new Error('Cloud Functions não configuradas neste ambiente.');
  }
  const fn = httpsCallable<BloquearHorarioInput, { ok: boolean }>(
    functions,
    'bloquearHorarioAdmin'
  );
  const res = await fn(input);
  return res.data;
}

export async function marcarAgendamentoConcluido(
  studioId: string,
  agendamentoId: string
): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'studios', studioId, 'agendamentos', agendamentoId), {
    status: 'concluido',
  });
}

export async function criarServicoFirestore(
  studioId: string,
  payload: Omit<Servico, 'id'>
): Promise<string> {
  if (!db) throw new Error('Firestore indisponível.');
  const ref = await addDoc(collection(db, 'studios', studioId, 'servicos'), payload);
  return ref.id;
}

export async function atualizarServicoFirestore(
  studioId: string,
  servicoId: string,
  payload: Partial<Omit<Servico, 'id'>>
): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'studios', studioId, 'servicos', servicoId), payload);
}

export async function excluirServicoFirestore(
  studioId: string,
  servicoId: string
): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, 'studios', studioId, 'servicos', servicoId));
}

export async function atualizarStudioFirestore(
  studioId: string,
  payload: Partial<Omit<Studio, 'id' | 'ownerId' | 'slug' | 'dominioProprio'>>
): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'studios', studioId), payload);
}

export async function salvarAdminFcmTokenFirestore(
  studioId: string,
  token: string
): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'studios', studioId), {
    adminFcmTokens: arrayUnion(token),
  });
}
