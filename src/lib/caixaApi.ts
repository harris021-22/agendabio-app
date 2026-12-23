import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  addMonthsKey,
  getMonthDateClamped,
  type CaixaEntry,
  type CaixaMetodo,
  type CaixaStatus,
  type CaixaTipo,
} from '../components/caixa/CaixaLinearPanel';
import { db } from './firebase';
import type {
  Agendamento,
  AgendamentoOrigem,
  AgendamentoServicoItem,
  SaasAssinatura,
  SaasFatura,
  Studio,
} from '../types/domain';

function tsToMs(value: unknown): number | undefined {
  const ts = value as Timestamp | undefined;
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : undefined;
}

function msToBrtDateAndTime(ms: number): { data: string; hora: string } {
  const iso = new Date(ms - 3 * 60 * 60 * 1000).toISOString();
  return {
    data: iso.slice(0, 10),
    hora: iso.slice(11, 16),
  };
}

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
    timestampInicioMs:
      tsInicio && typeof tsInicio.toMillis === 'function' ? tsInicio.toMillis() : 0,
    status: (raw.status as Agendamento['status']) || 'confirmado',
    origem: (raw.origem as AgendamentoOrigem) || 'app_cliente',
    motivoCancelamento: raw.motivoCancelamento ? String(raw.motivoCancelamento) : undefined,
    motivoAlteracao: raw.motivoAlteracao ? String(raw.motivoAlteracao) : undefined,
    lembreteDiaEnviado: Boolean(raw.lembreteDiaEnviado),
    lembrete30minEnviado: Boolean(raw.lembrete30minEnviado),
    criadoEmMs: tsCriado && typeof tsCriado.toMillis === 'function' ? tsCriado.toMillis() : 0,
  };
}

function mapManualCaixaDoc(id: string, raw: Record<string, unknown>): CaixaEntry {
  return {
    id,
    data: String(raw.data || ''),
    hora: String(raw.hora || '09:00'),
    tipo: (raw.tipo === 'saida' ? 'saida' : 'entrada') as CaixaTipo,
    descricao: String(raw.descricao || ''),
    categoria: String(raw.categoria || 'Outro'),
    metodo: (raw.metodo as CaixaMetodo) || 'pix',
    valorCentavos: Math.max(0, Math.round(Number(raw.valorCentavos || 0))),
    origem: 'manual',
    status: raw.status === 'previsto' ? 'previsto' : 'realizado',
  };
}

/**
 * Converte agendamentos do estúdio em entradas automáticas do Fluxo de Caixa Linear.
 * ATENÇÃO: `ag.valorTotal` está em reais; `CaixaEntry.valorCentavos` está em centavos.
 */
export function mapAgendamentosToCaixaEntries(
  agendamentos: Agendamento[],
  todayIso: string
): CaixaEntry[] {
  const result: CaixaEntry[] = [];
  for (const ag of agendamentos) {
    if (ag.status === 'cancelado_admin' || ag.status === 'cancelado_cliente') continue;
    const valorCentavos = Math.round((Number(ag.valorTotal) || 0) * 100);
    if (valorCentavos <= 0 || !ag.data) continue;

    let status: CaixaStatus;
    if (ag.status === 'concluido') {
      status = 'realizado';
    } else if (ag.status === 'confirmado' && ag.data >= todayIso) {
      status = 'previsto';
    } else {
      // Confirmado no passado sem marcação de concluído: não entra como recebido
      continue;
    }

    const nomesServicos =
      Array.isArray(ag.servicos) && ag.servicos.length > 0
        ? ag.servicos.map((s) => s.nome).join(' + ')
        : 'Atendimento';

    result.push({
      id: `ag-${ag.id}`,
      data: ag.data,
      hora: ag.horaInicio || '09:00',
      tipo: 'entrada',
      descricao: ag.clienteNome ? `${nomesServicos} · ${ag.clienteNome}` : nomesServicos,
      categoria: 'Atendimento',
      metodo: 'pix',
      valorCentavos,
      origem: 'automatico',
      status,
    });
  }
  return result;
}

/**
 * Converte faturas pagas e assinaturas ativas em entradas automáticas (realizadas + projeção).
 */
export function mapSaasToCaixaEntries(params: {
  studios: Studio[];
  assinaturas: Record<string, SaasAssinatura>;
  faturasPagas: SaasFatura[];
  todayIso: string;
  mesesProjecao?: number;
}): CaixaEntry[] {
  const { studios, assinaturas, faturasPagas, todayIso, mesesProjecao = 6 } = params;
  const result: CaixaEntry[] = [];
  const studioNameById = new Map(studios.map((s) => [s.id, s.nome]));
  const paidMonthsByStudio = new Set<string>();

  for (const f of faturasPagas) {
    if (f.status !== 'paga') continue;
    const valorCentavos =
      typeof f.paidAmount === 'number' && f.paidAmount > 0
        ? Math.round(f.paidAmount)
        : Math.round(Number(f.valorCentavos) || 0);
    if (valorCentavos <= 0) continue;

    const ms = f.pagoEmMs || f.criadoEmMs;
    const dt = ms
      ? msToBrtDateAndTime(ms)
      : {
          data: `${f.referenciaMes || todayIso.slice(0, 7)}-10`,
          hora: '09:00',
        };

    const refMonth = f.referenciaMes || dt.data.slice(0, 7);
    paidMonthsByStudio.add(`${f.studioId}:${refMonth}`);

    const metodo: CaixaMetodo =
      f.metodo === 'infinitepay'
        ? 'infinitepay'
        : f.metodo === 'manual_pix'
          ? 'pix'
          : 'transferencia';

    const studioNome = f.studioNome || studioNameById.get(f.studioId) || f.studioId;

    result.push({
      id: `fat-${f.studioId}-${f.orderNsu}`,
      data: dt.data,
      hora: dt.hora,
      tipo: 'entrada',
      descricao: `Mensalidade · ${studioNome}`,
      categoria: 'Mensalidade SaaS',
      metodo,
      valorCentavos,
      origem: 'automatico',
      status: 'realizado',
    });
  }

  for (const studio of studios) {
    const ass = assinaturas[studio.id];
    if (!ass || ass.isento || studio.acessoStatus === 'bloqueado') continue;
    const valorCentavos = Math.round(Number(ass.valorCentavos) || 0);
    if (valorCentavos <= 0 || !ass.proximoVencimento) continue;

    const baseMonth =
      ass.proximoVencimento >= todayIso
        ? ass.proximoVencimento.slice(0, 7)
        : todayIso.slice(0, 7);

    const diaVenc = Number(ass.diaVencimento || Number(ass.proximoVencimento.slice(8, 10)) || 10);

    for (let i = 0; i < mesesProjecao; i += 1) {
      const monthKey = addMonthsKey(baseMonth, i);
      if (paidMonthsByStudio.has(`${studio.id}:${monthKey}`)) continue;

      let data = getMonthDateClamped(monthKey, diaVenc);
      let descricao = `Recorrência · ${studio.nome} (${ass.plano})`;

      if (i === 0 && ass.proximoVencimento < todayIso) {
        data = todayIso;
        descricao = `Mensalidade em aberto · ${studio.nome}`;
      } else if (i === 0 && ass.proximoVencimento.slice(0, 7) === monthKey && ass.proximoVencimento >= todayIso) {
        data = ass.proximoVencimento;
      } else if (data < todayIso) {
        data = todayIso;
      }

      result.push({
        id: `rec-${studio.id}-${monthKey}`,
        data,
        hora: '08:00',
        tipo: 'entrada',
        descricao,
        categoria: 'Mensalidade SaaS',
        metodo: 'infinitepay',
        valorCentavos,
        origem: 'automatico',
        status: 'previsto',
      });
    }
  }

  return result;
}

// ==========================================
// Operações Firestore — Estúdio (/admin)
// ==========================================

export function subscribeStudioCaixaManual(
  studioId: string,
  onData: (entries: CaixaEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) {
    onData([]);
    return () => {};
  }
  const ref = collection(db, 'studios', studioId, 'caixa');
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.docs.map((d) => mapManualCaixaDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeStudioAgendamentosForCaixa(
  studioId: string,
  onData: (items: Agendamento[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) {
    onData([]);
    return () => {};
  }
  const ref = collection(db, 'studios', studioId, 'agendamentos');
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.docs.map((d) => mapAgendamentoDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function addStudioCaixaEntry(
  studioId: string,
  entry: Omit<CaixaEntry, 'id' | 'origem'>
): Promise<string> {
  if (!db) throw new Error('Firestore indisponível.');
  const ref = await addDoc(collection(db, 'studios', studioId, 'caixa'), {
    data: entry.data,
    hora: entry.hora,
    tipo: entry.tipo,
    descricao: entry.descricao,
    categoria: entry.categoria,
    metodo: entry.metodo,
    valorCentavos: Math.round(entry.valorCentavos),
    status: entry.status === 'previsto' ? 'previsto' : 'realizado',
    origem: 'manual',
    criadoEm: serverTimestamp(),
  });
  return ref.id;
}

export async function updateStudioCaixaEntryStatus(
  studioId: string,
  entryId: string,
  status: CaixaStatus
): Promise<void> {
  if (!db) throw new Error('Firestore indisponível.');
  await updateDoc(doc(db, 'studios', studioId, 'caixa', entryId), { status });
}

export async function deleteStudioCaixaEntry(
  studioId: string,
  entryId: string
): Promise<void> {
  if (!db) throw new Error('Firestore indisponível.');
  await deleteDoc(doc(db, 'studios', studioId, 'caixa', entryId));
}

// ==========================================
// Operações Firestore — Master (/master)
// ==========================================

export function subscribeMasterCaixaManual(
  onData: (entries: CaixaEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) {
    onData([]);
    return () => {};
  }
  const ref = collection(db, 'saasCaixa');
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.docs.map((d) => mapManualCaixaDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function fetchMasterCaixaSaldoInicial(): Promise<number> {
  if (!db) return 0;
  const snap = await getDoc(doc(db, 'saasConfig', 'caixa'));
  if (!snap.exists()) return 0;
  const val = Number(snap.data()?.saldoInicialCentavos ?? 0);
  return Number.isFinite(val) ? Math.round(val) : 0;
}

export async function saveMasterCaixaSaldoInicial(saldoInicialCentavos: number): Promise<void> {
  if (!db) throw new Error('Firestore indisponível.');
  await setDoc(
    doc(db, 'saasConfig', 'caixa'),
    {
      saldoInicialCentavos: Math.round(saldoInicialCentavos),
      atualizadoEm: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function addMasterCaixaEntry(
  entry: Omit<CaixaEntry, 'id' | 'origem'>
): Promise<string> {
  if (!db) throw new Error('Firestore indisponível.');
  const ref = await addDoc(collection(db, 'saasCaixa'), {
    data: entry.data,
    hora: entry.hora,
    tipo: entry.tipo,
    descricao: entry.descricao,
    categoria: entry.categoria,
    metodo: entry.metodo,
    valorCentavos: Math.round(entry.valorCentavos),
    status: entry.status === 'previsto' ? 'previsto' : 'realizado',
    origem: 'manual',
    criadoEm: serverTimestamp(),
  });
  return ref.id;
}

export async function updateMasterCaixaEntryStatus(
  entryId: string,
  status: CaixaStatus
): Promise<void> {
  if (!db) throw new Error('Firestore indisponível.');
  await updateDoc(doc(db, 'saasCaixa', entryId), { status });
}

export async function deleteMasterCaixaEntry(entryId: string): Promise<void> {
  if (!db) throw new Error('Firestore indisponível.');
  await deleteDoc(doc(db, 'saasCaixa', entryId));
}

export async function fetchAllFaturasPagasMaster(studioIds: string[]): Promise<SaasFatura[]> {
  if (!db || studioIds.length === 0) return [];
  const results = await Promise.all(
    studioIds.map(async (studioId) => {
      try {
        const q = query(
          collection(db!, 'saasAssinaturas', studioId, 'faturas'),
          orderBy('criadoEm', 'desc'),
          limit(100)
        );
        const snap = await getDocs(q);
        const list: SaasFatura[] = [];
        for (const d of snap.docs) {
          const raw = d.data() as Record<string, unknown>;
          if (raw.status !== 'paga') continue;
          list.push({
            orderNsu: d.id,
            studioId,
            studioNome: raw.studioNome ? String(raw.studioNome) : undefined,
            referenciaMes: String(raw.referenciaMes || ''),
            descricao: String(raw.descricao || ''),
            valorCentavos: Number(raw.valorCentavos || 0),
            status: 'paga',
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
          });
        }
        return list;
      } catch {
        return [];
      }
    })
  );
  return results.flat();
}
