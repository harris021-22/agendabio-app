import * as admin from 'firebase-admin';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { sendPushAndCleanTokens } from './fcm';
import {
  checkInfinitePayPayment,
  createInfinitePayLink,
  loadInfinitePayConfig,
} from './infinitepay';
import {
  calcularProximoVencimentoAposPagamento,
  calcularStatusAssinatura,
  DEFAULT_DIAS_PRORROGACAO,
  DEFAULT_EXPEDIENTE_PRESET,
  formatCentavosBRL,
  formatDateBR,
  getReferenceMonthBrt,
  normalizeDiasProrrogacao,
  normalizeSlug,
  RESERVED_SLUGS,
  STUDIO_NICHO_PRESETS,
  type SaasStatusFinanceiro,
  type StudioAcessoStatus,
  type StudioNicho,
} from './saasBilling';
import {
  addDaysBrtISO,
  brtDateTimeToTimestamp,
  getDayOfWeekKeyBrt,
  getTodayBrtISO,
  hasTimeOverlap,
  minutesToTime,
  normalizeDiasAntecedencia,
  podeClienteAlterarAgendamento,
  timeToMinutes,
} from './timeUtils';

if (admin.apps.length === 0) {
  admin.initializeApp();
}

const db = admin.firestore();
const REGION = 'southamerica-east1';

interface ExpedienteDia {
  ativo: boolean;
  inicio: string;
  fim: string;
  almocoInicio?: string;
  almocoFim?: string;
}

interface StudioDoc {
  nome: string;
  slug: string;
  dominioProprio: string | null;
  ownerId: string;
  logoUrl?: string;
  expediente: Record<string, ExpedienteDia>;
  diasAntecedencia?: number;
  horasAntecedenciaAlteracao?: number;
  adminFcmTokens?: string[];
  acessoStatus?: StudioAcessoStatus;
  acessoProrrogacaoAte?: string;
  acessoBloquearBio?: boolean;
  acessoAvisoAdmin?: string;
}

interface SaasAssinaturaDoc {
  studioId: string;
  plano: string;
  valorCentavos: number;
  diaVencimento: number;
  proximoVencimento: string;
  diasProrrogacao: number;
  statusFinanceiro: SaasStatusFinanceiro;
  autoBloqueioAtivo: boolean;
  isento?: boolean;
  contatoDonaNome?: string;
  contatoDonaWhatsapp?: string;
  contatoDonaEmail?: string;
  notasInternas?: string;
  ultimoAvisoPushKey?: string;
  ultimoPagamentoEm?: Timestamp;
  criadoEm?: Timestamp;
  atualizadoEm?: Timestamp;
}

function assertStudioAtivo(studio: StudioDoc, isSuperAdmin: boolean): void {
  if (isSuperAdmin) return;
  if (studio.acessoStatus === 'bloqueado') {
    throw new HttpsError(
      'failed-precondition',
      'Este estúdio está temporariamente indisponível para novos agendamentos.'
    );
  }
}

function assertSuperAdmin(auth?: { token?: Record<string, unknown> }): void {
  if (!auth || !isSuperAdminToken(auth.token)) {
    throw new HttpsError('permission-denied', 'Acesso restrito ao administrador Master.');
  }
}

interface ServicoDoc {
  nome: string;
  preco: number;
  duracaoMinutos: number;
  ativo: boolean;
}

interface DisponibilidadeDoc {
  diaBloqueado: boolean;
  motivoBloqueio?: string;
  bloqueios: Array<{ id: string; inicio: string; fim: string; motivo?: string }>;
  ocupados: Array<{ agendamentoId: string; inicio: string; fim: string }>;
}

const SUPER_ADMIN_EMAIL = 'andrew.g.h.agh@gmail.com';

function isSuperAdminToken(token?: Record<string, unknown>): boolean {
  if (!token) return false;
  if (token.superAdmin === true) return true;
  return (
    typeof token.email === 'string' &&
    token.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL &&
    token.email_verified === true
  );
}

function isStudioAdmin(
  studio: StudioDoc,
  uid: string,
  token?: Record<string, unknown>
): boolean {
  return studio.ownerId === uid || isSuperAdminToken(token);
}

function buildStudioUrls(studio: StudioDoc): { publicUrl: string; adminUrl: string; origin: string } {
  if (studio.dominioProprio) {
    const origin = `https://${studio.dominioProprio}`;
    return {
      origin,
      publicUrl: `${origin}/`,
      adminUrl: `${origin}/admin/`,
    };
  }
  const baseDomain = process.env.APP_PUBLIC_DOMAIN || 'www.agendabio.app.br';
  const origin = `https://${baseDomain}`;
  return {
    origin,
    publicUrl: `${origin}/${studio.slug}`,
    adminUrl: `${origin}/${studio.slug}/admin/`,
  };
}

function buildStudioPushIcon(studio: StudioDoc | undefined, mode: 'public' | 'admin'): string {
  const baseDomain = process.env.APP_PUBLIC_DOMAIN || 'www.agendabio.app.br';
  const origin = studio?.dominioProprio ? `https://${studio.dominioProprio}` : `https://${baseDomain}`;
  const fallback = mode === 'admin' ? `${origin}/icons/admin-icon-192.png` : `${origin}/icons/icon-192.png`;
  const rawLogo = studio?.logoUrl?.trim();
  if (!rawLogo) return fallback;
  if (rawLogo.startsWith('https://') || rawLogo.startsWith('http://')) {
    return mode === 'admin' && rawLogo.endsWith('/logo.png')
      ? rawLogo.replace(/\/logo\.png$/, '/admin-icon-192.png')
      : mode === 'public' && rawLogo.endsWith('/logo.png')
        ? rawLogo.replace(/\/logo\.png$/, '/icon-192.png')
        : rawLogo;
  }
  const path = rawLogo.startsWith('/') ? rawLogo : `/${rawLogo}`;
  if (mode === 'admin' && path.endsWith('/logo.png')) {
    return `${origin}${path.replace(/\/logo\.png$/, '/admin-icon-192.png')}`;
  }
  if (mode === 'public' && path.endsWith('/logo.png')) {
    return `${origin}${path.replace(/\/logo\.png$/, '/icon-192.png')}`;
  }
  return `${origin}${path}`;
}

/**
 * 1. criarAgendamento (Callable)
 * Valida disponibilidade via runTransaction, grava agendamento + atualiza disponibilidade/{YYYY-MM-DD}
 * e envia push para a administradora quando origem == 'app_cliente'.
 */
export const criarAgendamento = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'É necessário estar autenticado para agendar.');
  }

  const uid = request.auth.uid;
  const {
    studioId,
    data,
    horaInicio,
    servicoIds,
    clienteNome,
    clienteWhatsapp,
    origem,
  } = (request.data || {}) as {
    studioId?: string;
    data?: string;
    horaInicio?: string;
    servicoIds?: string[];
    clienteNome?: string;
    clienteWhatsapp?: string;
    origem?: 'app_cliente' | 'encaixe_admin';
  };

  if (
    !studioId ||
    !data ||
    !/^\d{4}-\d{2}-\d{2}$/.test(data) ||
    !horaInicio ||
    !/^\d{2}:\d{2}$/.test(horaInicio) ||
    !Array.isArray(servicoIds) ||
    servicoIds.length === 0 ||
    !clienteNome?.trim()
  ) {
    throw new HttpsError('invalid-argument', 'Dados do agendamento incompletos ou inválidos.');
  }

  const studioRef = db.doc(`studios/${studioId}`);
  const studioSnap = await studioRef.get();
  if (!studioSnap.exists) {
    throw new HttpsError('not-found', 'Estúdio não encontrado.');
  }

  const studio = studioSnap.data() as StudioDoc;
  const resolvedOrigem = origem === 'encaixe_admin' ? 'encaixe_admin' : 'app_cliente';
  const authToken = request.auth.token as Record<string, unknown>;
  const isSuper = isSuperAdminToken(authToken);

  assertStudioAtivo(studio, isSuper);

  if (
    resolvedOrigem === 'encaixe_admin' &&
    !isStudioAdmin(studio, uid, authToken)
  ) {
    throw new HttpsError('permission-denied', 'Apenas a administradora pode fazer encaixe manual.');
  }

  // Valida janela máxima de antecedência somente para clientes (0 leituras extras)
  if (resolvedOrigem === 'app_cliente') {
    const todayBrt = getTodayBrtISO();
    if (data < todayBrt) {
      throw new HttpsError('failed-precondition', 'Não é possível agendar em datas passadas.');
    }
    const maxDias = normalizeDiasAntecedencia(studio.diasAntecedencia);
    const maxDateBrt = addDaysBrtISO(todayBrt, maxDias - 1);
    if (data > maxDateBrt) {
      throw new HttpsError('failed-precondition', 'Esta data ainda não está aberta para agendamentos.');
    }
  }

  // Carrega os serviços selecionados
  const uniqueServiceIds = Array.from(new Set(servicoIds));
  const serviceSnaps = await Promise.all(
    uniqueServiceIds.map((id) => db.doc(`studios/${studioId}/servicos/${id}`).get())
  );

  const servicosSelecionados: Array<{
    id: string;
    nome: string;
    preco: number;
    duracaoMinutos: number;
  }> = [];

  for (const snap of serviceSnaps) {
    if (!snap.exists) {
      throw new HttpsError('not-found', 'Um dos serviços selecionados não existe mais.');
    }
    const srv = snap.data() as ServicoDoc;
    if (!srv.ativo && resolvedOrigem === 'app_cliente') {
      throw new HttpsError('failed-precondition', `O serviço "${srv.nome}" não está ativo.`);
    }
    servicosSelecionados.push({
      id: snap.id,
      nome: srv.nome,
      preco: Number(srv.preco),
      duracaoMinutos: Number(srv.duracaoMinutos),
    });
  }

  const duracaoTotal = servicosSelecionados.reduce((acc, s) => acc + s.duracaoMinutos, 0);
  const valorTotal = servicosSelecionados.reduce((acc, s) => acc + s.preco, 0);

  const startMin = timeToMinutes(horaInicio);
  const endMin = startMin + duracaoTotal;
  const horaFim = minutesToTime(endMin);

  // Valida expediente do dia da semana
  const dayKey = getDayOfWeekKeyBrt(data);
  const expDia = studio.expediente?.[dayKey];
  if (!expDia || !expDia.ativo) {
    throw new HttpsError('failed-precondition', 'O estúdio não atende nesta data.');
  }

  const openMin = timeToMinutes(expDia.inicio);
  const closeMin = timeToMinutes(expDia.fim);
  if (startMin < openMin || endMin > closeMin) {
    throw new HttpsError('failed-precondition', 'Horário fora do expediente do estúdio.');
  }

  if (expDia.almocoInicio && expDia.almocoFim) {
    const lunchStart = timeToMinutes(expDia.almocoInicio);
    const lunchEnd = timeToMinutes(expDia.almocoFim);
    if (lunchEnd > lunchStart && hasTimeOverlap(startMin, endMin, lunchStart, lunchEnd)) {
      throw new HttpsError('failed-precondition', 'O horário escolhido invade o intervalo de almoço.');
    }
  }

  const dispRef = db.doc(`studios/${studioId}/disponibilidade/${data}`);
  const agendamentoRef = db.collection(`studios/${studioId}/agendamentos`).doc();

  await db.runTransaction(async (tx) => {
    const dispSnap = await tx.get(dispRef);
    const disp: DisponibilidadeDoc = dispSnap.exists
      ? {
          diaBloqueado: Boolean(dispSnap.data()?.diaBloqueado),
          motivoBloqueio: dispSnap.data()?.motivoBloqueio,
          bloqueios: dispSnap.data()?.bloqueios || [],
          ocupados: dispSnap.data()?.ocupados || [],
        }
      : { diaBloqueado: false, bloqueios: [], ocupados: [] };

    if (disp.diaBloqueado) {
      throw new HttpsError('failed-precondition', 'Este dia está fechado para agendamentos.');
    }

    const conflitoBloqueio = disp.bloqueios.some((b) =>
      hasTimeOverlap(startMin, endMin, timeToMinutes(b.inicio), timeToMinutes(b.fim))
    );
    if (conflitoBloqueio) {
      throw new HttpsError('aborted', 'Ops, esse horário acabou de ser bloqueado! Escolha outro abaixo.');
    }

    const conflitoOcupado = disp.ocupados.some((o) =>
      hasTimeOverlap(startMin, endMin, timeToMinutes(o.inicio), timeToMinutes(o.fim))
    );
    if (conflitoOcupado) {
      throw new HttpsError('aborted', 'Ops, esse horário acabou de ser reservado! Escolha outro abaixo.');
    }

    const novosOcupados = [
      ...disp.ocupados,
      {
        agendamentoId: agendamentoRef.id,
        inicio: horaInicio,
        fim: horaFim,
      },
    ];

    tx.set(
      dispRef,
      {
        diaBloqueado: disp.diaBloqueado,
        ...(disp.motivoBloqueio ? { motivoBloqueio: disp.motivoBloqueio } : {}),
        bloqueios: disp.bloqueios,
        ocupados: novosOcupados,
      },
      { merge: true }
    );

    tx.set(agendamentoRef, {
      studioId,
      studioNome: studio.nome,
      clienteUid: resolvedOrigem === 'encaixe_admin' ? null : uid,
      clienteNome: clienteNome.trim(),
      clienteWhatsapp: (clienteWhatsapp || '').replace(/\D/g, ''),
      servicos: servicosSelecionados,
      duracaoTotal,
      valorTotal,
      data,
      horaInicio,
      horaFim,
      timestampInicio: brtDateTimeToTimestamp(data, horaInicio),
      status: 'confirmado',
      origem: resolvedOrigem,
      lembreteDiaEnviado: false,
      lembrete30minEnviado: false,
      criadoEm: FieldValue.serverTimestamp(),
    });
  });

  // Notifica administradora quando a cliente agenda pelo app público
  if (resolvedOrigem === 'app_cliente' && Array.isArray(studio.adminFcmTokens) && studio.adminFcmTokens.length > 0) {
    const urls = buildStudioUrls(studio);
    const resumoServicos = servicosSelecionados.map((s) => s.nome).join(' + ');
    await sendPushAndCleanTokens({
      tokens: studio.adminFcmTokens,
      title: `Novo agendamento: ${clienteNome.trim()}`,
      body: `${data.split('-').reverse().join('/')} às ${horaInicio} · ${resumoServicos}`,
      url: urls.adminUrl,
      icon: buildStudioPushIcon(studio, 'admin'),
      tag: `booking-${agendamentoRef.id}`,
      cleanupTarget: {
        docPath: `studios/${studioId}`,
        fieldName: 'adminFcmTokens',
      },
    });
  }

  return { agendamentoId: agendamentoRef.id };
});

/**
 * 2. cancelarAgendamento (Callable)
 * Verifica permissão (dona do studio ou dona do agendamento), libera slot via runTransaction
 * e envia push para a outra parte.
 */
export const cancelarAgendamento = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Autenticação necessária.');
  }

  const uid = request.auth.uid;
  const { studioId, agendamentoId, motivoCancelamento } = (request.data || {}) as {
    studioId?: string;
    agendamentoId?: string;
    motivoCancelamento?: string;
  };

  if (!studioId || !agendamentoId) {
    throw new HttpsError('invalid-argument', 'studioId e agendamentoId são obrigatórios.');
  }

  const studioRef = db.doc(`studios/${studioId}`);
  const studioSnap = await studioRef.get();
  if (!studioSnap.exists) {
    throw new HttpsError('not-found', 'Estúdio não encontrado.');
  }
  const studio = studioSnap.data() as StudioDoc;
  const isAdmin = isStudioAdmin(studio, uid, request.auth.token as Record<string, unknown>);

  const agRef = db.doc(`studios/${studioId}/agendamentos/${agendamentoId}`);

  let agDataForPush: {
    clienteUid: string | null;
    clienteNome: string;
    data: string;
    horaInicio: string;
  } | null = null;

  await db.runTransaction(async (tx) => {
    const agSnap = await tx.get(agRef);
    if (!agSnap.exists) {
      throw new HttpsError('not-found', 'Agendamento não encontrado.');
    }

    const agData = agSnap.data() as {
      clienteUid: string | null;
      clienteNome: string;
      data: string;
      horaInicio: string;
      timestampInicio?: Timestamp;
      status: string;
    };

    const isClientOwner = agData.clienteUid !== null && agData.clienteUid === uid;
    if (!isAdmin && !isClientOwner) {
      throw new HttpsError('permission-denied', 'Sem permissão para cancelar este agendamento.');
    }

    if (agData.status !== 'confirmado') {
      throw new HttpsError('failed-precondition', 'Este agendamento não está mais ativo.');
    }

    if (!isAdmin) {
      const startMs =
        agData.timestampInicio && typeof agData.timestampInicio.toMillis === 'function'
          ? agData.timestampInicio.toMillis()
          : brtDateTimeToTimestamp(agData.data, agData.horaInicio).toMillis();
      const check = podeClienteAlterarAgendamento(startMs, studio.horasAntecedenciaAlteracao);
      if (!check.permitido) {
        if (startMs <= Date.now()) {
          throw new HttpsError(
            'failed-precondition',
            'Este horário já passou e não pode mais ser cancelado.'
          );
        }
        throw new HttpsError(
          'failed-precondition',
          `O prazo para cancelar pelo aplicativo é de até ${check.horasMinimas}h antes do horário. Fale diretamente com o estúdio.`
        );
      }
    }

    const dispRef = db.doc(`studios/${studioId}/disponibilidade/${agData.data}`);
    const dispSnap = await tx.get(dispRef);

    if (dispSnap.exists) {
      const disp = dispSnap.data() as DisponibilidadeDoc;
      const ocupadosAtualizados = (disp.ocupados || []).filter(
        (o) => o.agendamentoId !== agendamentoId
      );
      tx.update(dispRef, { ocupados: ocupadosAtualizados });
    }

    const cleanReason = motivoCancelamento?.trim() || '';
    tx.update(agRef, {
      status: isAdmin ? 'cancelado_admin' : 'cancelado_cliente',
      ...(cleanReason ? { motivoCancelamento: cleanReason } : {}),
    });

    agDataForPush = {
      clienteUid: agData.clienteUid,
      clienteNome: agData.clienteNome,
      data: agData.data,
      horaInicio: agData.horaInicio,
    };
  });

  if (agDataForPush) {
    const info = agDataForPush as {
      clienteUid: string | null;
      clienteNome: string;
      data: string;
      horaInicio: string;
    };
    const urls = buildStudioUrls(studio);
    const dataBr = info.data.split('-').reverse().join('/');
    const reasonText = motivoCancelamento?.trim();

    if (isAdmin && info.clienteUid) {
      const userRef = db.doc(`usuarios/${info.clienteUid}`);
      const userSnap = await userRef.get();
      const tokens = (userSnap.data()?.fcmTokens as string[]) || [];
      if (tokens.length > 0) {
        await sendPushAndCleanTokens({
          tokens,
          title: `Horário desmarcado: ${studio.nome}`,
          body: reasonText
            ? `Seu horário de ${dataBr} às ${info.horaInicio} foi desmarcado: "${reasonText}"`
            : `Seu horário de ${dataBr} às ${info.horaInicio} foi desmarcado pelo estúdio.`,
          url: `${urls.publicUrl}?aba=agendar&tab=mine`,
          icon: buildStudioPushIcon(studio, 'public'),
          tag: `cancel-${agendamentoId}`,
          cleanupTarget: {
            docPath: `usuarios/${info.clienteUid}`,
            fieldName: 'fcmTokens',
          },
        });
      }
    } else if (!isAdmin && Array.isArray(studio.adminFcmTokens) && studio.adminFcmTokens.length > 0) {
      await sendPushAndCleanTokens({
        tokens: studio.adminFcmTokens,
        title: `Cancelamento: ${info.clienteNome}`,
        body: `O horário de ${dataBr} às ${info.horaInicio} foi cancelado pela cliente e já voltou a ficar livre.`,
        url: urls.adminUrl,
        icon: buildStudioPushIcon(studio, 'admin'),
        tag: `cancel-${agendamentoId}`,
        cleanupTarget: {
          docPath: `studios/${studioId}`,
          fieldName: 'adminFcmTokens',
        },
      });
    }
  }

  return { ok: true };
});

/**
 * 2B. reagendarAgendamento (Callable)
 * Permite que a cliente altere data/horário/serviços dentro do prazo configurado,
 * ou que a administradora altere qualquer agendamento confirmado a qualquer momento.
 */
export const reagendarAgendamento = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Autenticação necessária.');
  }

  const uid = request.auth.uid;
  const {
    studioId,
    agendamentoId,
    novaData,
    novaHoraInicio,
    servicoIds,
    motivoAlteracao,
  } = (request.data || {}) as {
    studioId?: string;
    agendamentoId?: string;
    novaData?: string;
    novaHoraInicio?: string;
    servicoIds?: string[];
    motivoAlteracao?: string;
  };

  if (
    !studioId ||
    !agendamentoId ||
    !novaData ||
    !/^\d{4}-\d{2}-\d{2}$/.test(novaData) ||
    !novaHoraInicio ||
    !/^\d{2}:\d{2}$/.test(novaHoraInicio)
  ) {
    throw new HttpsError('invalid-argument', 'Dados para alteração de horário incompletos ou inválidos.');
  }

  const studioRef = db.doc(`studios/${studioId}`);
  const studioSnap = await studioRef.get();
  if (!studioSnap.exists) {
    throw new HttpsError('not-found', 'Estúdio não encontrado.');
  }
  const studio = studioSnap.data() as StudioDoc;
  const authToken = request.auth.token as Record<string, unknown>;
  const isSuper = isSuperAdminToken(authToken);
  assertStudioAtivo(studio, isSuper);
  const isAdmin = isStudioAdmin(studio, uid, authToken);
  let novosServicosCarregados: Array<{
    id: string;
    nome: string;
    preco: number;
    duracaoMinutos: number;
  }> | null = null;

  if (Array.isArray(servicoIds) && servicoIds.length > 0) {
    const uniqueServiceIds = Array.from(new Set(servicoIds));
    const serviceSnaps = await Promise.all(
      uniqueServiceIds.map((id) => db.doc(`studios/${studioId}/servicos/${id}`).get())
    );
    const list: Array<{
      id: string;
      nome: string;
      preco: number;
      duracaoMinutos: number;
    }> = [];
    for (const snap of serviceSnaps) {
      if (!snap.exists) {
        throw new HttpsError('not-found', 'Um dos serviços selecionados não existe mais.');
      }
      const srv = snap.data() as ServicoDoc;
      if (!srv.ativo && !isAdmin) {
        throw new HttpsError('failed-precondition', `O serviço "${srv.nome}" não está ativo.`);
      }
      list.push({
        id: snap.id,
        nome: srv.nome,
        preco: Number(srv.preco),
        duracaoMinutos: Number(srv.duracaoMinutos),
      });
    }
    novosServicosCarregados = list;
  }

  const agRef = db.doc(`studios/${studioId}/agendamentos/${agendamentoId}`);
  const cleanMotivo = motivoAlteracao?.trim() || '';

  let novaHoraFimFinal = '';
  let infoPush: {
    clienteUid: string | null;
    clienteNome: string;
    dataAntiga: string;
    horaAntiga: string;
    resumoServicos: string;
  } | null = null;

  await db.runTransaction(async (tx) => {
    const agSnap = await tx.get(agRef);
    if (!agSnap.exists) {
      throw new HttpsError('not-found', 'Agendamento não encontrado.');
    }

    const agData = agSnap.data() as {
      clienteUid: string | null;
      clienteNome: string;
      data: string;
      horaInicio: string;
      horaFim: string;
      timestampInicio?: Timestamp;
      servicos: Array<{ id: string; nome: string; preco: number; duracaoMinutos: number }>;
      duracaoTotal: number;
      valorTotal: number;
      status: string;
    };

    const isClientOwner = agData.clienteUid !== null && agData.clienteUid === uid;
    if (!isAdmin && !isClientOwner) {
      throw new HttpsError('permission-denied', 'Sem permissão para alterar este agendamento.');
    }

    if (agData.status !== 'confirmado') {
      throw new HttpsError('failed-precondition', 'Apenas agendamentos confirmados podem ser alterados.');
    }

    const servicosFinais = novosServicosCarregados || agData.servicos || [];
    if (servicosFinais.length === 0) {
      throw new HttpsError('invalid-argument', 'Selecione ao menos um serviço.');
    }

    const oldIdsSorted = (agData.servicos || []).map((s) => s.id).sort().join(',');
    const newIdsSorted = servicosFinais.map((s) => s.id).sort().join(',');
    const servicosChanged = novosServicosCarregados !== null && oldIdsSorted !== newIdsSorted;

    if (novaData === agData.data && novaHoraInicio === agData.horaInicio && !servicosChanged) {
      throw new HttpsError('invalid-argument', 'Escolha uma nova data, horário ou serviço para alterar.');
    }

    if (!isAdmin) {
      const currentStartMs =
        agData.timestampInicio && typeof agData.timestampInicio.toMillis === 'function'
          ? agData.timestampInicio.toMillis()
          : brtDateTimeToTimestamp(agData.data, agData.horaInicio).toMillis();
      const check = podeClienteAlterarAgendamento(currentStartMs, studio.horasAntecedenciaAlteracao);
      if (!check.permitido) {
        if (currentStartMs <= Date.now()) {
          throw new HttpsError(
            'failed-precondition',
            'Este horário já passou e não pode mais ser alterado.'
          );
        }
        throw new HttpsError(
          'failed-precondition',
          `O prazo para alterar pelo aplicativo é de até ${check.horasMinimas}h antes do horário. Fale diretamente com o estúdio.`
        );
      }

      const todayBrt = getTodayBrtISO();
      if (novaData < todayBrt) {
        throw new HttpsError('failed-precondition', 'Não é possível reagendar para datas passadas.');
      }
      const maxDias = normalizeDiasAntecedencia(studio.diasAntecedencia);
      const maxDateBrt = addDaysBrtISO(todayBrt, maxDias - 1);
      if (novaData > maxDateBrt) {
        throw new HttpsError('failed-precondition', 'Esta data ainda não está aberta para agendamentos.');
      }
      if (brtDateTimeToTimestamp(novaData, novaHoraInicio).toMillis() <= Date.now()) {
        throw new HttpsError('failed-precondition', 'Escolha um horário futuro para reagendar.');
      }
    }

    const duracaoTotal = servicosFinais.reduce((acc, s) => acc + Number(s.duracaoMinutos), 0);
    const valorTotal = servicosFinais.reduce((acc, s) => acc + Number(s.preco), 0);
    const startMin = timeToMinutes(novaHoraInicio);
    const endMin = startMin + duracaoTotal;
    const novaHoraFim = minutesToTime(endMin);
    novaHoraFimFinal = novaHoraFim;

    // Valida expediente e almoço da nova data
    const dayKey = getDayOfWeekKeyBrt(novaData);
    const expDia = studio.expediente?.[dayKey];
    if (!expDia || !expDia.ativo) {
      throw new HttpsError('failed-precondition', 'O estúdio não atende nesta data.');
    }

    const openMin = timeToMinutes(expDia.inicio);
    const closeMin = timeToMinutes(expDia.fim);
    if (startMin < openMin || endMin > closeMin) {
      throw new HttpsError('failed-precondition', 'Horário fora do expediente do estúdio.');
    }

    if (expDia.almocoInicio && expDia.almocoFim) {
      const lunchStart = timeToMinutes(expDia.almocoInicio);
      const lunchEnd = timeToMinutes(expDia.almocoFim);
      if (lunchEnd > lunchStart && hasTimeOverlap(startMin, endMin, lunchStart, lunchEnd)) {
        throw new HttpsError('failed-precondition', 'O horário escolhido invade o intervalo de almoço.');
      }
    }

    // Leituras de disponibilidade antes de qualquer escrita
    const sameDay = novaData === agData.data;
    const oldDispRef = db.doc(`studios/${studioId}/disponibilidade/${agData.data}`);
    const newDispRef = sameDay
      ? oldDispRef
      : db.doc(`studios/${studioId}/disponibilidade/${novaData}`);

    const oldDispSnap = await tx.get(oldDispRef);
    const newDispSnap = sameDay ? oldDispSnap : await tx.get(newDispRef);

    const targetDisp: DisponibilidadeDoc = newDispSnap.exists
      ? {
          diaBloqueado: Boolean(newDispSnap.data()?.diaBloqueado),
          motivoBloqueio: newDispSnap.data()?.motivoBloqueio,
          bloqueios: newDispSnap.data()?.bloqueios || [],
          ocupados: newDispSnap.data()?.ocupados || [],
        }
      : { diaBloqueado: false, bloqueios: [], ocupados: [] };

    if (targetDisp.diaBloqueado) {
      throw new HttpsError('failed-precondition', 'Este dia está fechado para agendamentos.');
    }

    const conflitoBloqueio = targetDisp.bloqueios.some((b) =>
      hasTimeOverlap(startMin, endMin, timeToMinutes(b.inicio), timeToMinutes(b.fim))
    );
    if (conflitoBloqueio) {
      throw new HttpsError('aborted', 'Ops, esse horário acabou de ser bloqueado! Escolha outro abaixo.');
    }

    const ocupadosSemEste = targetDisp.ocupados.filter(
      (o) => o.agendamentoId !== agendamentoId
    );
    const conflitoOcupado = ocupadosSemEste.some((o) =>
      hasTimeOverlap(startMin, endMin, timeToMinutes(o.inicio), timeToMinutes(o.fim))
    );
    if (conflitoOcupado) {
      throw new HttpsError('aborted', 'Ops, esse horário já está ocupado! Escolha outro abaixo.');
    }

    // Escritas
    if (!sameDay && oldDispSnap.exists) {
      const oldDisp = oldDispSnap.data() as DisponibilidadeDoc;
      const oldOcupadosAtualizados = (oldDisp.ocupados || []).filter(
        (o) => o.agendamentoId !== agendamentoId
      );
      tx.update(oldDispRef, { ocupados: oldOcupadosAtualizados });
    }

    tx.set(
      newDispRef,
      {
        diaBloqueado: targetDisp.diaBloqueado,
        ...(targetDisp.motivoBloqueio ? { motivoBloqueio: targetDisp.motivoBloqueio } : {}),
        bloqueios: targetDisp.bloqueios,
        ocupados: [
          ...ocupadosSemEste,
          {
            agendamentoId,
            inicio: novaHoraInicio,
            fim: novaHoraFim,
          },
        ],
      },
      { merge: true }
    );

    tx.update(agRef, {
      data: novaData,
      horaInicio: novaHoraInicio,
      horaFim: novaHoraFim,
      timestampInicio: brtDateTimeToTimestamp(novaData, novaHoraInicio),
      servicos: servicosFinais,
      duracaoTotal,
      valorTotal,
      lembreteDiaEnviado: false,
      lembrete30minEnviado: false,
      atualizadoEm: FieldValue.serverTimestamp(),
      ...(cleanMotivo ? { motivoAlteracao: cleanMotivo } : {}),
    });

    infoPush = {
      clienteUid: agData.clienteUid,
      clienteNome: agData.clienteNome,
      dataAntiga: agData.data,
      horaAntiga: agData.horaInicio,
      resumoServicos: servicosFinais.map((s) => s.nome).join(' + '),
    };
  });

  let pushEnviado = false;
  if (infoPush) {
    const info = infoPush as {
      clienteUid: string | null;
      clienteNome: string;
      dataAntiga: string;
      horaAntiga: string;
      resumoServicos: string;
    };
    const urls = buildStudioUrls(studio);
    const dataAntigaBr = info.dataAntiga.split('-').reverse().join('/');
    const dataNovaBr = novaData.split('-').reverse().join('/');
    const tag = `reschedule-${agendamentoId}-${Date.now()}`;

    if (isAdmin && info.clienteUid) {
      const userSnap = await db.doc(`usuarios/${info.clienteUid}`).get();
      const tokens = (userSnap.data()?.fcmTokens as string[]) || [];
      if (tokens.length > 0) {
        await sendPushAndCleanTokens({
          tokens,
          title: `Horário alterado: ${studio.nome}`,
          body: cleanMotivo
            ? `Seu horário mudou de ${dataAntigaBr} às ${info.horaAntiga} para ${dataNovaBr} às ${novaHoraInicio}. Motivo: ${cleanMotivo}`
            : `Seu horário mudou de ${dataAntigaBr} às ${info.horaAntiga} para ${dataNovaBr} às ${novaHoraInicio} (${info.resumoServicos}).`,
          url: `${urls.publicUrl}?aba=agendar&tab=mine`,
          icon: buildStudioPushIcon(studio, 'public'),
          tag,
          cleanupTarget: {
            docPath: `usuarios/${info.clienteUid}`,
            fieldName: 'fcmTokens',
          },
        });
        pushEnviado = true;
      }
    } else if (!isAdmin && Array.isArray(studio.adminFcmTokens) && studio.adminFcmTokens.length > 0) {
      await sendPushAndCleanTokens({
        tokens: studio.adminFcmTokens,
        title: `Horário alterado: ${info.clienteNome}`,
        body: `Mudou de ${dataAntigaBr} às ${info.horaAntiga} para ${dataNovaBr} às ${novaHoraInicio} (${info.resumoServicos}).`,
        url: urls.adminUrl,
        icon: buildStudioPushIcon(studio, 'admin'),
        tag,
        cleanupTarget: {
          docPath: `studios/${studioId}`,
          fieldName: 'adminFcmTokens',
        },
      });
      pushEnviado = true;
    }
  }

  return {
    ok: true,
    data: novaData,
    horaInicio: novaHoraInicio,
    horaFim: novaHoraFimFinal,
    pushEnviado,
  };
});

/**
 * 3. bloquearHorarioAdmin (Callable)
 * Atualiza disponibilidade/{YYYY-MM-DD} para bloqueio de dia inteiro ou faixa horária.
 */
export const bloquearHorarioAdmin = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Autenticação necessária.');
  }

  const uid = request.auth.uid;
  const payload = (request.data || {}) as
    | {
        studioId?: string;
        data?: string;
        acao?: 'toggle_dia';
        diaBloqueado?: boolean;
        motivoBloqueio?: string;
      }
    | {
        studioId?: string;
        data?: string;
        acao?: 'adicionar_faixa';
        inicio?: string;
        fim?: string;
        motivo?: string;
      }
    | {
        studioId?: string;
        data?: string;
        acao?: 'remover_faixa';
        bloqueioId?: string;
      };

  const { studioId, data, acao } = payload;
  if (!studioId || !data || !/^\d{4}-\d{2}-\d{2}$/.test(data) || !acao) {
    throw new HttpsError('invalid-argument', 'Parâmetros inválidos.');
  }

  const studioSnap = await db.doc(`studios/${studioId}`).get();
  if (!studioSnap.exists) {
    throw new HttpsError('not-found', 'Estúdio não encontrado.');
  }
  const studio = studioSnap.data() as StudioDoc;
  const authToken = request.auth.token as Record<string, unknown>;
  assertStudioAtivo(studio, isSuperAdminToken(authToken));
  if (!isStudioAdmin(studio, uid, authToken)) {
    throw new HttpsError('permission-denied', 'Apenas a administradora pode bloquear horários.');
  }

  const dispRef = db.doc(`studios/${studioId}/disponibilidade/${data}`);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(dispRef);
    const current: DisponibilidadeDoc = snap.exists
      ? {
          diaBloqueado: Boolean(snap.data()?.diaBloqueado),
          motivoBloqueio: snap.data()?.motivoBloqueio,
          bloqueios: snap.data()?.bloqueios || [],
          ocupados: snap.data()?.ocupados || [],
        }
      : { diaBloqueado: false, bloqueios: [], ocupados: [] };

    if (acao === 'toggle_dia') {
      const togglePayload = payload as { diaBloqueado?: boolean; motivoBloqueio?: string };
      tx.set(dispRef, {
        diaBloqueado: Boolean(togglePayload.diaBloqueado),
        motivoBloqueio: togglePayload.diaBloqueado
          ? togglePayload.motivoBloqueio?.trim() || 'Dia bloqueado'
          : '',
        bloqueios: current.bloqueios,
        ocupados: current.ocupados,
      });
      return;
    }

    if (acao === 'adicionar_faixa') {
      const addPayload = payload as { inicio?: string; fim?: string; motivo?: string };
      if (
        !addPayload.inicio ||
        !addPayload.fim ||
        timeToMinutes(addPayload.fim) <= timeToMinutes(addPayload.inicio)
      ) {
        throw new HttpsError('invalid-argument', 'Faixa de horário inválida.');
      }
      const novoBloqueio = {
        id: `blk-${Date.now()}`,
        inicio: addPayload.inicio,
        fim: addPayload.fim,
        ...(addPayload.motivo?.trim() ? { motivo: addPayload.motivo.trim() } : {}),
      };
      tx.set(dispRef, {
        ...current,
        bloqueios: [...current.bloqueios, novoBloqueio],
      });
      return;
    }

    if (acao === 'remover_faixa') {
      const remPayload = payload as { bloqueioId?: string };
      tx.set(dispRef, {
        ...current,
        bloqueios: current.bloqueios.filter((b) => b.id !== remPayload.bloqueioId),
      });
    }
  });

  return { ok: true };
});

/**
 * 4A. Scheduler 08:00 BRT — Lembrete do dia
 */
export const lembreteDiaScheduler = onSchedule(
  {
    schedule: '0 8 * * *',
    timeZone: 'America/Sao_Paulo',
    region: REGION,
  },
  async () => {
    const hoje = getTodayBrtISO();
    const snap = await db
      .collectionGroup('agendamentos')
      .where('data', '==', hoje)
      .where('status', '==', 'confirmado')
      .where('lembreteDiaEnviado', '==', false)
      .get();

    for (const docSnap of snap.docs) {
      const ag = docSnap.data() as {
        studioId: string;
        studioNome: string;
        clienteUid: string | null;
        horaInicio: string;
      };

      if (ag.clienteUid) {
        const userSnap = await db.doc(`usuarios/${ag.clienteUid}`).get();
        const tokens = (userSnap.data()?.fcmTokens as string[]) || [];
        if (tokens.length > 0) {
          const studioSnap = await db.doc(`studios/${ag.studioId}`).get();
          const studioData = studioSnap.data() as StudioDoc | undefined;
          const url = studioData ? buildStudioUrls(studioData).publicUrl : '/';

          await sendPushAndCleanTokens({
            tokens,
            title: `Lembrete de hoje — ${ag.studioNome}`,
            body: `Lembrete: seu atendimento no ${ag.studioNome} é hoje às ${ag.horaInicio}`,
            url,
            icon: buildStudioPushIcon(studioData, 'public'),
            tag: `reminder-day-${docSnap.id}`,
            cleanupTarget: {
              docPath: `usuarios/${ag.clienteUid}`,
              fieldName: 'fcmTokens',
            },
          });
        }
      }

      await docSnap.ref.update({ lembreteDiaEnviado: true });
    }
  }
);

/**
 * 4B. Scheduler a cada 10 min — Lembrete 30 minutos antes
 */
export const lembrete30MinScheduler = onSchedule(
  {
    schedule: '*/10 * * * *',
    timeZone: 'America/Sao_Paulo',
    region: REGION,
  },
  async () => {
    const nowMs = Date.now();
    const windowStart = Timestamp.fromMillis(nowMs + 25 * 60 * 1000);
    const windowEnd = Timestamp.fromMillis(nowMs + 40 * 60 * 1000);

    const snap = await db
      .collectionGroup('agendamentos')
      .where('status', '==', 'confirmado')
      .where('lembrete30minEnviado', '==', false)
      .where('timestampInicio', '>=', windowStart)
      .where('timestampInicio', '<=', windowEnd)
      .get();

    for (const docSnap of snap.docs) {
      const ag = docSnap.data() as {
        studioId: string;
        studioNome: string;
        clienteUid: string | null;
        horaInicio: string;
      };

      if (ag.clienteUid) {
        const userSnap = await db.doc(`usuarios/${ag.clienteUid}`).get();
        const tokens = (userSnap.data()?.fcmTokens as string[]) || [];
        if (tokens.length > 0) {
          const studioSnap = await db.doc(`studios/${ag.studioId}`).get();
          const studioData = studioSnap.data() as StudioDoc | undefined;
          const url = studioData ? buildStudioUrls(studioData).publicUrl : '/';

          await sendPushAndCleanTokens({
            tokens,
            title: `Seu horário está chegando — ${ag.studioNome}`,
            body: `Faltam 30 minutos para o seu horário no ${ag.studioNome} (${ag.horaInicio})!`,
            url,
            icon: buildStudioPushIcon(studioData, 'public'),
            tag: `reminder-30m-${docSnap.id}`,
            cleanupTarget: {
              docPath: `usuarios/${ag.clienteUid}`,
              fieldName: 'fcmTokens',
            },
          });
        }
      }

      await docSnap.ref.update({ lembrete30minEnviado: true });
    }
  }
);


/**
 * Helper transacional idempotente para quitar uma fatura, avançar vencimento (+1 mês)
 * e liberar automaticamente o estúdio (`acessoStatus = 'ativo'`).
 */
async function confirmarPagamentoFaturaTx(params: {
  studioId: string;
  orderNsu: string;
  metodo: 'infinitepay' | 'manual_pix' | 'manual_outro';
  valorCentavosFallback?: number;
  slugInfinitepay?: string;
  transactionNsu?: string;
  receiptUrl?: string;
  captureMethod?: string;
  installments?: number;
  paidAmount?: number;
  observacao?: string;
  forcarCriarFaturaSeAusente?: boolean;
}): Promise<{ alreadyPaid: boolean; novoVencimento?: string; valorCentavos?: number }> {
  const todayBrt = getTodayBrtISO();
  const studioRef = db.doc(`studios/${params.studioId}`);
  const assRef = db.doc(`saasAssinaturas/${params.studioId}`);
  const faturaRef = db.doc(`saasAssinaturas/${params.studioId}/faturas/${params.orderNsu}`);

  let result: { alreadyPaid: boolean; novoVencimento?: string; valorCentavos?: number } = {
    alreadyPaid: false,
  };
  let pushData: { tokens: string[]; studio: StudioDoc; novoVencimento: string; valorCentavos: number } | null =
    null;

  await db.runTransaction(async (tx) => {
    const [studioSnap, assSnap, faturaSnap] = await Promise.all([
      tx.get(studioRef),
      tx.get(assRef),
      tx.get(faturaRef),
    ]);

    if (!studioSnap.exists || !assSnap.exists) {
      throw new HttpsError('not-found', 'Estúdio ou assinatura não encontrada.');
    }

    if (faturaSnap.exists && faturaSnap.data()?.status === 'paga') {
      result = {
        alreadyPaid: true,
        novoVencimento: (assSnap.data() as SaasAssinaturaDoc).proximoVencimento,
        valorCentavos: Number(faturaSnap.data()?.valorCentavos || 0),
      };
      return;
    }

    if (!faturaSnap.exists && !params.forcarCriarFaturaSeAusente) {
      throw new HttpsError('not-found', 'Fatura não encontrada.');
    }

    const studio = studioSnap.data() as StudioDoc;
    const ass = assSnap.data() as SaasAssinaturaDoc;
    const valorCentavos = Number(
      faturaSnap.exists
        ? faturaSnap.data()?.valorCentavos || ass.valorCentavos
        : params.valorCentavosFallback || ass.valorCentavos || 0
    );

    const novoVencimento = calcularProximoVencimentoAposPagamento({
      proximoVencimentoAtual: ass.proximoVencimento || todayBrt,
      diaVencimento: Number(ass.diaVencimento || Number(todayBrt.slice(8, 10)) || 10),
      diasProrrogacao: normalizeDiasProrrogacao(ass.diasProrrogacao),
      todayBrt,
    });

    const faturaPatch: Record<string, unknown> = {
      orderNsu: params.orderNsu,
      studioId: params.studioId,
      studioNome: studio.nome,
      referenciaMes: faturaSnap.exists
        ? String(faturaSnap.data()?.referenciaMes || getReferenceMonthBrt(ass.proximoVencimento || todayBrt))
        : getReferenceMonthBrt(ass.proximoVencimento || todayBrt),
      descricao: faturaSnap.exists
        ? String(faturaSnap.data()?.descricao || `Mensalidade ${studio.nome}`)
        : `Mensalidade ${studio.nome}`,
      valorCentavos,
      status: 'paga',
      metodo: params.metodo,
      pagoEm: FieldValue.serverTimestamp(),
      atualizadoEm: FieldValue.serverTimestamp(),
    };
    if (!faturaSnap.exists) faturaPatch.criadoEm = FieldValue.serverTimestamp();
    if (params.slugInfinitepay) faturaPatch.slugInfinitepay = params.slugInfinitepay;
    if (params.transactionNsu) faturaPatch.transactionNsu = params.transactionNsu;
    if (params.receiptUrl) faturaPatch.receiptUrl = params.receiptUrl;
    if (params.captureMethod) faturaPatch.captureMethod = params.captureMethod;
    if (typeof params.installments === 'number') faturaPatch.installments = params.installments;
    if (typeof params.paidAmount === 'number') faturaPatch.paidAmount = params.paidAmount;
    if (params.observacao?.trim()) faturaPatch.observacao = params.observacao.trim();

    tx.set(faturaRef, faturaPatch, { merge: true });

    tx.update(assRef, {
      proximoVencimento: novoVencimento,
      statusFinanceiro: ass.isento ? 'isento' : 'em_dia',
      ultimoPagamentoEm: FieldValue.serverTimestamp(),
      ultimoAvisoPushKey: FieldValue.delete(),
      atualizadoEm: FieldValue.serverTimestamp(),
    });

    tx.update(studioRef, {
      acessoStatus: 'ativo',
      acessoProrrogacaoAte: FieldValue.delete(),
      acessoAvisoAdmin: FieldValue.delete(),
    });

    result = { alreadyPaid: false, novoVencimento, valorCentavos };
    if (Array.isArray(studio.adminFcmTokens) && studio.adminFcmTokens.length > 0) {
      pushData = {
        tokens: studio.adminFcmTokens,
        studio,
        novoVencimento,
        valorCentavos,
      };
    }
  });

  if (pushData) {
    const info = pushData as {
      tokens: string[];
      studio: StudioDoc;
      novoVencimento: string;
      valorCentavos: number;
    };
    const urls = buildStudioUrls(info.studio);
    await sendPushAndCleanTokens({
      tokens: info.tokens,
      title: `Pagamento confirmado — ${info.studio.nome}`,
      body: `${formatCentavosBRL(info.valorCentavos)} recebido. Próximo vencimento: ${formatDateBR(info.novoVencimento)}.`,
      url: `${urls.adminUrl}?tab=config`,
      icon: buildStudioPushIcon(info.studio, 'admin'),
      tag: `saas-paid-${params.orderNsu}`,
      cleanupTarget: {
        docPath: `studios/${params.studioId}`,
        fieldName: 'adminFcmTokens',
      },
    });
  }

  return result;
}

/**
 * 5. obterMinhaAssinatura (Callable)
 * Retorna resumo sanitizado da assinatura para a dona do estúdio (sem notasInternas).
 */
export const obterMinhaAssinatura = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Autenticação necessária.');
    }

    const { studioId } = (request.data || {}) as { studioId?: string };
    if (!studioId) {
      throw new HttpsError('invalid-argument', 'studioId é obrigatório.');
    }

    const studioSnap = await db.doc(`studios/${studioId}`).get();
    if (!studioSnap.exists) {
      throw new HttpsError('not-found', 'Estúdio não encontrado.');
    }
    const studio = studioSnap.data() as StudioDoc;
    if (!isStudioAdmin(studio, request.auth.uid, request.auth.token as Record<string, unknown>)) {
      throw new HttpsError('permission-denied', 'Sem permissão para consultar esta assinatura.');
    }

    const [assSnap, billingCfg] = await Promise.all([
      db.doc(`saasAssinaturas/${studioId}`).get(),
      loadInfinitePayConfig(db),
    ]);

    const infinitepayPronto = Boolean(billingCfg.apiKeyConfigurada && billingCfg.handle);
    const acessoStatus: StudioAcessoStatus = studio.acessoStatus || 'ativo';

    if (!assSnap.exists) {
      return {
        configurada: false,
        acessoStatus,
        acessoBloquearBio: Boolean(studio.acessoBloquearBio),
        plano: 'Padrão',
        valorCentavos: 0,
        diaVencimento: 10,
        proximoVencimento: '',
        diasProrrogacao: billingCfg.diasProrrogacaoPadrao || DEFAULT_DIAS_PRORROGACAO,
        prorrogacaoAte: studio.acessoProrrogacaoAte,
        diasAtraso: 0,
        diasRestantesProrrogacao: 0,
        statusFinanceiro: 'isento' as SaasStatusFinanceiro,
        isento: true,
        whatsappSuporte: billingCfg.whatsappSuporte,
        infinitepayPronto,
        faturas: [],
      };
    }

    const ass = assSnap.data() as SaasAssinaturaDoc;
    const todayBrt = getTodayBrtISO();
    const calc = calcularStatusAssinatura({
      proximoVencimento: ass.proximoVencimento || todayBrt,
      diasProrrogacao: normalizeDiasProrrogacao(ass.diasProrrogacao),
      todayBrt,
      isento: Boolean(ass.isento),
    });

    const faturasSnap = await db
      .collection(`saasAssinaturas/${studioId}/faturas`)
      .orderBy('criadoEm', 'desc')
      .limit(12)
      .get();

    const faturas = faturasSnap.docs.map((d) => {
      const f = d.data() as Record<string, unknown>;
      const pagoTs = f.pagoEm as Timestamp | undefined;
      const criadoTs = f.criadoEm as Timestamp | undefined;
      return {
        orderNsu: d.id,
        studioId,
        referenciaMes: String(f.referenciaMes || ''),
        descricao: String(f.descricao || ''),
        valorCentavos: Number(f.valorCentavos || 0),
        status: String(f.status || 'pendente'),
        metodo: f.metodo ? String(f.metodo) : undefined,
        checkoutUrl: f.checkoutUrl ? String(f.checkoutUrl) : undefined,
        receiptUrl: f.receiptUrl ? String(f.receiptUrl) : undefined,
        captureMethod: f.captureMethod ? String(f.captureMethod) : undefined,
        pagoEmMs: pagoTs && typeof pagoTs.toMillis === 'function' ? pagoTs.toMillis() : undefined,
        criadoEmMs:
          criadoTs && typeof criadoTs.toMillis === 'function' ? criadoTs.toMillis() : undefined,
      };
    });

    return {
      configurada: true,
      acessoStatus,
      acessoBloquearBio: Boolean(studio.acessoBloquearBio),
      plano: ass.plano || 'Padrão',
      valorCentavos: Number(ass.valorCentavos || 0),
      diaVencimento: Number(ass.diaVencimento || 10),
      proximoVencimento: ass.proximoVencimento || '',
      diasProrrogacao: normalizeDiasProrrogacao(ass.diasProrrogacao),
      prorrogacaoAte: studio.acessoProrrogacaoAte || calc.prorrogacaoAte,
      diasAtraso: calc.diasAtraso,
      diasRestantesProrrogacao: calc.diasRestantesProrrogacao,
      statusFinanceiro: ass.statusFinanceiro || calc.statusFinanceiro,
      isento: Boolean(ass.isento),
      whatsappSuporte: billingCfg.whatsappSuporte,
      infinitepayPronto,
      faturas,
    };
  }
);

/**
 * 6. criarCheckoutMensalidade (Callable)
 * Gera link oficial no Checkout Integrado da InfinitePay e registra fatura + índice por orderNsu.
 */
export const criarCheckoutMensalidade = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Autenticação necessária.');
    }

    const { studioId } = (request.data || {}) as { studioId?: string };
    if (!studioId) {
      throw new HttpsError('invalid-argument', 'studioId é obrigatório.');
    }

    const [studioSnap, assSnap, billingCfg] = await Promise.all([
      db.doc(`studios/${studioId}`).get(),
      db.doc(`saasAssinaturas/${studioId}`).get(),
      loadInfinitePayConfig(db),
    ]);

    if (!studioSnap.exists) {
      throw new HttpsError('not-found', 'Estúdio não encontrado.');
    }
    const studio = studioSnap.data() as StudioDoc;
    if (!isStudioAdmin(studio, request.auth.uid, request.auth.token as Record<string, unknown>)) {
      throw new HttpsError('permission-denied', 'Sem permissão para gerar cobrança deste estúdio.');
    }

    if (!assSnap.exists) {
      throw new HttpsError('failed-precondition', 'Assinatura ainda não configurada para este estúdio.');
    }
    const ass = assSnap.data() as SaasAssinaturaDoc;
    const valorCentavos = Math.round(Number(ass.valorCentavos || 0));
    if (valorCentavos < 100) {
      throw new HttpsError('failed-precondition', 'Valor da mensalidade inválido (mínimo R$ 1,00).');
    }

    if (!billingCfg.apiKeyConfigurada) {
      throw new HttpsError(
        'failed-precondition',
        'INFINITEPAY_API_KEY não configurada no servidor das Cloud Functions.'
      );
    }
    if (!billingCfg.handle) {
      throw new HttpsError(
        'failed-precondition',
        'Configure sua InfiniteTag (handle) no painel /master em Config. InfinitePay antes de gerar links.'
      );
    }

    const todayBrt = getTodayBrtISO();
    const referenciaMes = getReferenceMonthBrt(ass.proximoVencimento || todayBrt);
    const orderNsu = `ab-${studioId.slice(0, 18)}-${Date.now()}`;
    const description = `Mensalidade Agenda na Bio (${referenciaMes}) - ${studio.nome}`.slice(0, 100);

    const urls = buildStudioUrls(studio);
    const redirectUrl = `${urls.adminUrl}?tab=config&pagamento=retorno&order_nsu=${encodeURIComponent(orderNsu)}`;

    let linkResult: { checkoutUrl: string; slug?: string };
    try {
      linkResult = await createInfinitePayLink({
        apiKey: billingCfg.apiKey,
        handle: billingCfg.handle,
        orderNsu,
        description,
        amountCentavos: valorCentavos,
        redirectUrl,
        webhookUrl: billingCfg.webhookUrl,
        customer: {
          name: ass.contatoDonaNome || studio.nome,
          email: ass.contatoDonaEmail || undefined,
          phone_number: ass.contatoDonaWhatsapp
            ? `+${ass.contatoDonaWhatsapp.replace(/\D/g, '').replace(/^(?!55)/, '55')}`
            : undefined,
        },
      });
    } catch (err) {
      throw new HttpsError(
        'internal',
        err instanceof Error ? err.message : 'Erro ao comunicar com a InfinitePay.'
      );
    }

    const batch = db.batch();
    batch.set(db.doc(`saasAssinaturas/${studioId}/faturas/${orderNsu}`), {
      orderNsu,
      studioId,
      studioNome: studio.nome,
      referenciaMes,
      descricao: description,
      valorCentavos,
      status: 'pendente',
      metodo: 'infinitepay',
      checkoutUrl: linkResult.checkoutUrl,
      ...(linkResult.slug ? { slugInfinitepay: linkResult.slug } : {}),
      criadoEm: FieldValue.serverTimestamp(),
    });
    batch.set(db.doc(`saasFaturasIndex/${orderNsu}`), {
      studioId,
      orderNsu,
      valorCentavos,
      criadoEm: FieldValue.serverTimestamp(),
    });
    await batch.commit();

    return {
      orderNsu,
      checkoutUrl: linkResult.checkoutUrl,
    };
  }
);

/**
 * 7. verificarPagamentoMensalidade (Callable)
 * Consulta oficialmente /payment_check na InfinitePay e, se pago, quita e desbloqueia o estúdio.
 */
export const verificarPagamentoMensalidade = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Autenticação necessária.');
    }

    const { studioId, orderNsu, transactionNsu, slug } = (request.data || {}) as {
      studioId?: string;
      orderNsu?: string;
      transactionNsu?: string;
      slug?: string;
    };

    if (!studioId || !orderNsu) {
      throw new HttpsError('invalid-argument', 'studioId e orderNsu são obrigatórios.');
    }

    const studioSnap = await db.doc(`studios/${studioId}`).get();
    if (!studioSnap.exists) {
      throw new HttpsError('not-found', 'Estúdio não encontrado.');
    }
    const studio = studioSnap.data() as StudioDoc;
    if (!isStudioAdmin(studio, request.auth.uid, request.auth.token as Record<string, unknown>)) {
      throw new HttpsError('permission-denied', 'Sem permissão para verificar este pagamento.');
    }

    const faturaRef = db.doc(`saasAssinaturas/${studioId}/faturas/${orderNsu}`);
    const faturaSnap = await faturaRef.get();
    if (!faturaSnap.exists) {
      throw new HttpsError('not-found', 'Fatura não encontrada.');
    }
    const fatura = faturaSnap.data() as Record<string, unknown>;
    if (fatura.status === 'paga') {
      const assSnap = await db.doc(`saasAssinaturas/${studioId}`).get();
      return {
        paid: true,
        alreadyPaid: true,
        novoVencimento: (assSnap.data() as SaasAssinaturaDoc | undefined)?.proximoVencimento,
        acessoStatus: studio.acessoStatus || 'ativo',
      };
    }

    const billingCfg = await loadInfinitePayConfig(db);
    if (!billingCfg.apiKeyConfigurada) {
      throw new HttpsError('failed-precondition', 'INFINITEPAY_API_KEY não configurada no servidor.');
    }

    let checkRes;
    try {
      checkRes = await checkInfinitePayPayment({
        apiKey: billingCfg.apiKey,
        handle: billingCfg.handle,
        orderNsu,
        transactionNsu: transactionNsu || (fatura.transactionNsu as string | undefined),
        slug: slug || (fatura.slugInfinitepay as string | undefined),
      });
    } catch (err) {
      throw new HttpsError(
        'internal',
        err instanceof Error ? err.message : 'Erro ao consultar pagamento na InfinitePay.'
      );
    }

    if (!checkRes.paid) {
      return { paid: false, alreadyPaid: false };
    }

    const expectedCentavos = Number(fatura.valorCentavos || 0);
    if (
      typeof checkRes.paidAmount === 'number' &&
      expectedCentavos > 0 &&
      checkRes.paidAmount < expectedCentavos
    ) {
      throw new HttpsError(
        'failed-precondition',
        'Valor pago inferior ao valor da fatura. Contate o suporte.'
      );
    }

    const txRes = await confirmarPagamentoFaturaTx({
      studioId,
      orderNsu,
      metodo: 'infinitepay',
      slugInfinitepay: checkRes.slug,
      transactionNsu: checkRes.transactionNsu,
      receiptUrl: checkRes.receiptUrl,
      captureMethod: checkRes.captureMethod,
      installments: checkRes.installments,
      paidAmount: checkRes.paidAmount,
    });

    return {
      paid: true,
      alreadyPaid: txRes.alreadyPaid,
      novoVencimento: txRes.novoVencimento,
      acessoStatus: 'ativo' as StudioAcessoStatus,
    };
  }
);

/**
 * 8. infinitepayWebhook (HTTP POST)
 * Webhook público chamado pela InfinitePay. Nunca confia apenas no payload:
 * sempre valida oficialmente via POST /payment_check antes de quitar/desbloquear.
 */
export const infinitepayWebhook = onRequest(
  { region: REGION, invoker: 'public' },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'Method Not Allowed' });
      return;
    }

    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const orderNsu = typeof body.order_nsu === 'string' ? body.order_nsu.trim() : '';
      if (!orderNsu) {
        res.status(400).json({ ok: false, error: 'order_nsu ausente' });
        return;
      }

      const indexSnap = await db.doc(`saasFaturasIndex/${orderNsu}`).get();
      if (!indexSnap.exists) {
        // Retorna 200 para evitar retentativas infinitas de pedidos desconhecidos
        res.status(200).json({ ok: true, ignored: true, reason: 'order_nsu_not_found' });
        return;
      }

      const studioId = String(indexSnap.data()?.studioId || '');
      const faturaSnap = await db.doc(`saasAssinaturas/${studioId}/faturas/${orderNsu}`).get();
      if (!faturaSnap.exists) {
        res.status(200).json({ ok: true, ignored: true, reason: 'fatura_not_found' });
        return;
      }

      const fatura = faturaSnap.data() as Record<string, unknown>;
      if (fatura.status === 'paga') {
        res.status(200).json({ ok: true, paid: true, alreadyPaid: true });
        return;
      }

      const billingCfg = await loadInfinitePayConfig(db);
      if (!billingCfg.apiKeyConfigurada) {
        res.status(500).json({ ok: false, error: 'api_key_missing' });
        return;
      }

      const transactionNsu =
        typeof body.transaction_nsu === 'string' ? body.transaction_nsu.trim() : undefined;
      const slug =
        (typeof body.slug === 'string' && body.slug.trim()) ||
        (typeof body.invoice_slug === 'string' && body.invoice_slug.trim()) ||
        (fatura.slugInfinitepay as string | undefined);

      const checkRes = await checkInfinitePayPayment({
        apiKey: billingCfg.apiKey,
        handle: billingCfg.handle,
        orderNsu,
        transactionNsu,
        slug,
      });

      if (!checkRes.paid) {
        res.status(200).json({ ok: true, paid: false });
        return;
      }

      const expectedCentavos = Number(fatura.valorCentavos || 0);
      if (
        typeof checkRes.paidAmount === 'number' &&
        expectedCentavos > 0 &&
        checkRes.paidAmount < expectedCentavos
      ) {
        res.status(200).json({ ok: false, paid: false, reason: 'paid_amount_mismatch' });
        return;
      }

      const txRes = await confirmarPagamentoFaturaTx({
        studioId,
        orderNsu,
        metodo: 'infinitepay',
        slugInfinitepay: checkRes.slug,
        transactionNsu: checkRes.transactionNsu,
        receiptUrl:
          checkRes.receiptUrl ||
          (typeof body.receipt_url === 'string' ? body.receipt_url : undefined),
        captureMethod: checkRes.captureMethod,
        installments: checkRes.installments,
        paidAmount: checkRes.paidAmount,
      });

      res.status(200).json({ ok: true, paid: true, alreadyPaid: txRes.alreadyPaid });
    } catch (err) {
      console.error('infinitepayWebhook error:', err);
      res.status(500).json({ ok: false, error: 'internal_error' });
    }
  }
);

/**
 * 9. verificarVencimentosSaasScheduler (Diário às 08:00 BRT)
 * Aplica automaticamente a régua: em_dia -> vencendo -> prorrogacao (10 dias) -> bloqueado (D+11+)
 * e envia push FCM para a dona do estúdio nos marcos D0, D+5, D+9 e D+11.
 */
export const verificarVencimentosSaasScheduler = onSchedule(
  {
    schedule: '0 8 * * *',
    timeZone: 'America/Sao_Paulo',
    region: REGION,
  },
  async () => {
    const todayBrt = getTodayBrtISO();
    const assSnap = await db.collection('saasAssinaturas').get();

    for (const docSnap of assSnap.docs) {
      const studioId = docSnap.id;
      const ass = docSnap.data() as SaasAssinaturaDoc;

      if (!ass.autoBloqueioAtivo || ass.isento || !ass.proximoVencimento) {
        continue;
      }

      const studioRef = db.doc(`studios/${studioId}`);
      const studioSnap = await studioRef.get();
      if (!studioSnap.exists) continue;
      const studio = studioSnap.data() as StudioDoc;

      const calc = calcularStatusAssinatura({
        proximoVencimento: ass.proximoVencimento,
        diasProrrogacao: normalizeDiasProrrogacao(ass.diasProrrogacao),
        todayBrt,
        isento: Boolean(ass.isento),
      });

      const assUpdate: Record<string, unknown> = {};
      if (ass.statusFinanceiro !== calc.statusFinanceiro) {
        assUpdate.statusFinanceiro = calc.statusFinanceiro;
      }

      const studioUpdate: Record<string, unknown> = {};
      if ((studio.acessoStatus || 'ativo') !== calc.acessoStatus) {
        studioUpdate.acessoStatus = calc.acessoStatus;
      }
      if (calc.prorrogacaoAte && studio.acessoProrrogacaoAte !== calc.prorrogacaoAte) {
        studioUpdate.acessoProrrogacaoAte = calc.prorrogacaoAte;
      } else if (!calc.prorrogacaoAte && studio.acessoProrrogacaoAte) {
        studioUpdate.acessoProrrogacaoAte = FieldValue.delete();
      }

      // Marcos de push FCM para a dona (evita spam diário)
      let pushMilestoneKey: string | null = null;
      let pushTitle = '';
      let pushBody = '';

      if (calc.statusFinanceiro === 'vencendo' && calc.diasAteVencimento === 0) {
        pushMilestoneKey = `${ass.proximoVencimento}:D0`;
        pushTitle = `Mensalidade vence hoje — ${studio.nome}`;
        pushBody = `Valor: ${formatCentavosBRL(ass.valorCentavos)}. Pague pelo painel para evitar atrasos.`;
      } else if (calc.statusFinanceiro === 'prorrogacao' && calc.diasAtraso === 5) {
        pushMilestoneKey = `${ass.proximoVencimento}:D+5`;
        pushTitle = `Prorrogação em andamento — ${studio.nome}`;
        pushBody = `Sua mensalidade venceu em ${formatDateBR(ass.proximoVencimento)}. Restam ${calc.diasRestantesProrrogacao} dias antes da pausa automática.`;
      } else if (calc.statusFinanceiro === 'prorrogacao' && calc.diasRestantesProrrogacao <= 2) {
        pushMilestoneKey = `${ass.proximoVencimento}:D+last`;
        pushTitle = `Último aviso antes da pausa — ${studio.nome}`;
        pushBody = `Prazo final: ${formatDateBR(calc.prorrogacaoAte || todayBrt)}. Regularize pelo painel via Pix ou Cartão.`;
      } else if (calc.statusFinanceiro === 'bloqueado' && calc.diasAtraso === normalizeDiasProrrogacao(ass.diasProrrogacao) + 1) {
        pushMilestoneKey = `${ass.proximoVencimento}:BLOCKED`;
        pushTitle = `Acesso temporariamente suspenso — ${studio.nome}`;
        pushBody = `O prazo de prorrogação terminou. Pague pelo painel para liberar na hora automaticamente.`;
      }

      if (
        pushMilestoneKey &&
        ass.ultimoAvisoPushKey !== pushMilestoneKey &&
        Array.isArray(studio.adminFcmTokens) &&
        studio.adminFcmTokens.length > 0
      ) {
        const urls = buildStudioUrls(studio);
        await sendPushAndCleanTokens({
          tokens: studio.adminFcmTokens,
          title: pushTitle,
          body: pushBody,
          url: `${urls.adminUrl}?tab=config`,
          icon: buildStudioPushIcon(studio, 'admin'),
          tag: `saas-due-${studioId}-${pushMilestoneKey}`,
          cleanupTarget: {
            docPath: `studios/${studioId}`,
            fieldName: 'adminFcmTokens',
          },
        });
        assUpdate.ultimoAvisoPushKey = pushMilestoneKey;
      }

      if (Object.keys(assUpdate).length > 0) {
        assUpdate.atualizadoEm = FieldValue.serverTimestamp();
        await docSnap.ref.update(assUpdate);
      }
      if (Object.keys(studioUpdate).length > 0) {
        await studioRef.update(studioUpdate);
      }
    }
  }
);

/**
 * 10. superAdminCriarStudio (Callable — Super Admin)
 * Cria conta Auth + documento studios/{slug} + serviços iniciais do nicho + saasAssinaturas/{slug}.
 */
export const superAdminCriarStudio = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    assertSuperAdmin(request.auth);

    const data = (request.data || {}) as {
      nome?: string;
      slug?: string;
      nicho?: StudioNicho;
      donaNome?: string;
      donaEmail?: string;
      donaWhatsapp?: string;
      plano?: string;
      valorCentavos?: number;
      diaVencimento?: number;
      proximoVencimento?: string;
      diasProrrogacao?: number;
      acessoBloquearBio?: boolean;
      dominioProprio?: string | null;
      isento?: boolean;
    };

    const nome = (data.nome || '').trim();
    const slug = normalizeSlug(data.slug || nome);
    const donaEmail = (data.donaEmail || '').trim().toLowerCase();

    if (!nome || nome.length < 2) {
      throw new HttpsError('invalid-argument', 'Informe o nome do estúdio.');
    }
    if (!slug || slug.length < 3 || RESERVED_SLUGS.has(slug)) {
      throw new HttpsError('invalid-argument', 'Slug inválido ou reservado pela plataforma.');
    }
    if (!donaEmail || !donaEmail.includes('@')) {
      throw new HttpsError('invalid-argument', 'Informe um e-mail válido para a proprietária.');
    }

    const studioRef = db.doc(`studios/${slug}`);
    const existing = await studioRef.get();
    if (existing.exists) {
      throw new HttpsError('already-exists', `Já existe um estúdio com o slug "${slug}".`);
    }

    const authAdmin = admin.auth();
    let userRecord: admin.auth.UserRecord;
    let senhaTemporaria: string | null = null;
    try {
      userRecord = await authAdmin.getUserByEmail(donaEmail);
    } catch {
      senhaTemporaria = `Bio#${Math.random().toString(36).slice(2, 8).toUpperCase()}!26`;
      userRecord = await authAdmin.createUser({
        email: donaEmail,
        password: senhaTemporaria,
        displayName: (data.donaNome || nome).trim(),
        emailVerified: true,
      });
    }

    const nichoKey: StudioNicho =
      data.nicho && data.nicho in STUDIO_NICHO_PRESETS ? data.nicho : 'cilios';
    const preset = STUDIO_NICHO_PRESETS[nichoKey];
    const whatsappDigits = (data.donaWhatsapp || '').replace(/\D/g, '');
    const waLink = whatsappDigits
      ? `https://wa.me/${whatsappDigits.startsWith('55') ? whatsappDigits : `55${whatsappDigits}`}`
      : 'https://wa.me/';

    const todayBrt = getTodayBrtISO();
    const diaVencimento = Math.max(1, Math.min(31, Math.round(Number(data.diaVencimento || 10))));
    const proximoVencimento =
      data.proximoVencimento && /^\d{4}-\d{2}-\d{2}$/.test(data.proximoVencimento)
        ? data.proximoVencimento
        : todayBrt;
    const diasProrrogacao = normalizeDiasProrrogacao(data.diasProrrogacao ?? DEFAULT_DIAS_PRORROGACAO);
    const valorCentavos = Math.max(0, Math.round(Number(data.valorCentavos ?? 9900)));
    const isento = Boolean(data.isento);
    const calc = calcularStatusAssinatura({
      proximoVencimento,
      diasProrrogacao,
      todayBrt,
      isento,
    });

    const dominioLimpo = (data.dominioProprio || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');

    const studioPayload: StudioDoc & Record<string, unknown> = {
      nome,
      slug,
      dominioProprio: dominioLimpo || null,
      ownerId: userRecord.uid,
      nicho: nichoKey,
      subtitulo: preset.subtitulo,
      bio: preset.bio,
      logoUrl: '',
      cores: preset.cores,
      linksBio: [
        {
          titulo: 'Fale Conosco',
          descricao: 'Tire dúvidas ou fale diretamente pelo WhatsApp.',
          url: waLink,
          tipo: 'whatsapp',
        },
      ],
      expediente: DEFAULT_EXPEDIENTE_PRESET,
      intervaloGradeMinutos: 30,
      adminFcmTokens: [],
      acessoStatus: calc.acessoStatus,
      acessoBloquearBio: Boolean(data.acessoBloquearBio),
      ...(calc.prorrogacaoAte ? { acessoProrrogacaoAte: calc.prorrogacaoAte } : {}),
    };

    const batch = db.batch();
    batch.set(studioRef, studioPayload);
    for (const srv of preset.servicos) {
      const { id, ...srvData } = srv;
      batch.set(studioRef.collection('servicos').doc(id), srvData);
    }
    batch.set(db.doc(`saasAssinaturas/${slug}`), {
      studioId: slug,
      plano: (data.plano || 'Padrão').trim(),
      valorCentavos,
      diaVencimento,
      proximoVencimento,
      diasProrrogacao,
      statusFinanceiro: calc.statusFinanceiro,
      autoBloqueioAtivo: !isento,
      isento,
      contatoDonaNome: (data.donaNome || '').trim(),
      contatoDonaWhatsapp: whatsappDigits,
      contatoDonaEmail: donaEmail,
      notasInternas: '',
      criadoEm: FieldValue.serverTimestamp(),
      atualizadoEm: FieldValue.serverTimestamp(),
    });
    await batch.commit();

    const urls = buildStudioUrls(studioPayload);
    return {
      ok: true,
      studioId: slug,
      publicUrl: urls.publicUrl,
      adminUrl: urls.adminUrl,
      donaEmail,
      senhaTemporaria,
    };
  }
);

/**
 * 11. superAdminSalvarAssinatura (Callable — Super Admin)
 * Cria ou atualiza a assinatura e sincroniza estado de acesso + toggle do Link na Bio em studios/{studioId}.
 */
export const superAdminSalvarAssinatura = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    assertSuperAdmin(request.auth);

    const data = (request.data || {}) as {
      studioId?: string;
      plano?: string;
      valorCentavos?: number;
      diaVencimento?: number;
      proximoVencimento?: string;
      diasProrrogacao?: number;
      autoBloqueioAtivo?: boolean;
      isento?: boolean;
      acessoStatus?: StudioAcessoStatus;
      statusFinanceiro?: SaasStatusFinanceiro;
      acessoBloquearBio?: boolean;
      acessoAvisoAdmin?: string;
      dominioProprio?: string | null;
      contatoDonaNome?: string;
      contatoDonaWhatsapp?: string;
      contatoDonaEmail?: string;
      notasInternas?: string;
    };

    const studioId = (data.studioId || '').trim();
    if (!studioId) {
      throw new HttpsError('invalid-argument', 'studioId é obrigatório.');
    }

    const studioRef = db.doc(`studios/${studioId}`);
    const assRef = db.doc(`saasAssinaturas/${studioId}`);
    const [studioSnap, assSnap] = await Promise.all([studioRef.get(), assRef.get()]);
    if (!studioSnap.exists) {
      throw new HttpsError('not-found', 'Estúdio não encontrado.');
    }

    const todayBrt = getTodayBrtISO();
    const prevAss = (assSnap.exists ? assSnap.data() : {}) as Partial<SaasAssinaturaDoc>;
    const diasProrrogacao = normalizeDiasProrrogacao(
      data.diasProrrogacao ?? prevAss.diasProrrogacao ?? DEFAULT_DIAS_PRORROGACAO
    );
    const proximoVencimento =
      data.proximoVencimento && /^\d{4}-\d{2}-\d{2}$/.test(data.proximoVencimento)
        ? data.proximoVencimento
        : prevAss.proximoVencimento || todayBrt;
    const isento = Boolean(data.isento ?? prevAss.isento ?? false);

    const calc = calcularStatusAssinatura({
      proximoVencimento,
      diasProrrogacao,
      todayBrt,
      isento,
    });

    const finalAcessoStatus: StudioAcessoStatus =
      data.acessoStatus || calc.acessoStatus;
    const finalStatusFinanceiro: SaasStatusFinanceiro =
      data.statusFinanceiro ||
      (finalAcessoStatus === 'bloqueado'
        ? 'bloqueado'
        : finalAcessoStatus === 'aviso'
          ? 'prorrogacao'
          : isento
            ? 'isento'
            : calc.statusFinanceiro);

    const assPayload: Record<string, unknown> = {
      studioId,
      plano: (data.plano ?? prevAss.plano ?? 'Padrão').trim(),
      valorCentavos: Math.max(0, Math.round(Number(data.valorCentavos ?? prevAss.valorCentavos ?? 9900))),
      diaVencimento: Math.max(
        1,
        Math.min(31, Math.round(Number(data.diaVencimento ?? prevAss.diaVencimento ?? 10)))
      ),
      proximoVencimento,
      diasProrrogacao,
      statusFinanceiro: finalStatusFinanceiro,
      autoBloqueioAtivo: Boolean(data.autoBloqueioAtivo ?? prevAss.autoBloqueioAtivo ?? true),
      isento,
      contatoDonaNome: (data.contatoDonaNome ?? prevAss.contatoDonaNome ?? '').trim(),
      contatoDonaWhatsapp: (data.contatoDonaWhatsapp ?? prevAss.contatoDonaWhatsapp ?? '').replace(
        /\D/g,
        ''
      ),
      contatoDonaEmail: (data.contatoDonaEmail ?? prevAss.contatoDonaEmail ?? '').trim().toLowerCase(),
      notasInternas: (data.notasInternas ?? prevAss.notasInternas ?? '').trim(),
      atualizadoEm: FieldValue.serverTimestamp(),
    };
    if (!assSnap.exists) {
      assPayload.criadoEm = FieldValue.serverTimestamp();
    }

    const studioUpdate: Record<string, unknown> = {
      acessoStatus: finalAcessoStatus,
    };
    if (typeof data.acessoBloquearBio === 'boolean') {
      studioUpdate.acessoBloquearBio = data.acessoBloquearBio;
    }
    if (typeof data.acessoAvisoAdmin === 'string') {
      const trimmedAviso = data.acessoAvisoAdmin.trim();
      studioUpdate.acessoAvisoAdmin = trimmedAviso || FieldValue.delete();
    }
    if (typeof data.dominioProprio === 'string' || data.dominioProprio === null) {
      const domLimpo = (data.dominioProprio || '')
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/\/.*$/, '');
      studioUpdate.dominioProprio = domLimpo || null;
    }
    if (finalAcessoStatus === 'ativo') {
      studioUpdate.acessoProrrogacaoAte = FieldValue.delete();
    } else if (calc.prorrogacaoAte) {
      studioUpdate.acessoProrrogacaoAte = calc.prorrogacaoAte;
    }

    const batch = db.batch();
    batch.set(assRef, assPayload, { merge: true });
    batch.update(studioRef, studioUpdate);
    await batch.commit();

    return { ok: true, acessoStatus: finalAcessoStatus, statusFinanceiro: finalStatusFinanceiro };
  }
);

/**
 * 12. superAdminRegistrarPagamentoManual (Callable — Super Admin)
 */
export const superAdminRegistrarPagamentoManual = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    assertSuperAdmin(request.auth);

    const { studioId, valorCentavos, metodo, observacao } = (request.data || {}) as {
      studioId?: string;
      valorCentavos?: number;
      metodo?: 'manual_pix' | 'manual_outro';
      observacao?: string;
    };

    if (!studioId) {
      throw new HttpsError('invalid-argument', 'studioId é obrigatório.');
    }

    const orderNsu = `manual-${studioId.slice(0, 16)}-${Date.now()}`;
    const res = await confirmarPagamentoFaturaTx({
      studioId,
      orderNsu,
      metodo: metodo === 'manual_outro' ? 'manual_outro' : 'manual_pix',
      valorCentavosFallback:
        typeof valorCentavos === 'number' && valorCentavos > 0 ? Math.round(valorCentavos) : undefined,
      observacao,
      forcarCriarFaturaSeAusente: true,
    });

    return { ok: true, orderNsu, ...res };
  }
);

/**
 * 13. superAdminObterConfigBilling / superAdminSalvarConfigBilling (Callable — Super Admin)
 */
export const superAdminObterConfigBilling = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    assertSuperAdmin(request.auth);
    const cfg = await loadInfinitePayConfig(db);
    return {
      infinitepayHandle: cfg.handle,
      whatsappSuporte: cfg.whatsappSuporte,
      diasProrrogacaoPadrao: cfg.diasProrrogacaoPadrao,
      valorMensalPadraoCentavos: cfg.valorMensalPadraoCentavos,
      webhookUrl: cfg.webhookUrl,
      webhookUrlEfetiva: cfg.webhookUrl,
      apiKeyConfigurada: cfg.apiKeyConfigurada,
    };
  }
);

export const superAdminSalvarConfigBilling = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    assertSuperAdmin(request.auth);
    const data = (request.data || {}) as {
      infinitepayHandle?: string;
      whatsappSuporte?: string;
      diasProrrogacaoPadrao?: number;
      valorMensalPadraoCentavos?: number;
      webhookUrl?: string;
    };

    const cleanHandle = (data.infinitepayHandle || '').replace(/^[$@]+/, '').trim();
    const cleanWhatsapp = (data.whatsappSuporte || '').replace(/\D/g, '');
    const diasProrrogacaoPadrao = normalizeDiasProrrogacao(data.diasProrrogacaoPadrao ?? 10);
    const valorMensalPadraoCentavos = Math.max(
      100,
      Math.round(Number(data.valorMensalPadraoCentavos ?? 9900))
    );
    const webhookUrl = (data.webhookUrl || '').trim();

    await db.doc('saasConfig/billing').set(
      {
        infinitepayHandle: cleanHandle,
        whatsappSuporte: cleanWhatsapp,
        diasProrrogacaoPadrao,
        valorMensalPadraoCentavos,
        ...(webhookUrl ? { webhookUrl } : {}),
        atualizadoEm: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    const updated = await loadInfinitePayConfig(db);
    return {
      ok: true,
      apiKeyConfigurada: updated.apiKeyConfigurada,
      infinitepayHandle: updated.handle,
      webhookUrlEfetiva: updated.webhookUrl,
    };
  }
);

/**
 * 14. superAdminExcluirStudio (Callable — Super Admin)
 * Remove permanentemente studios/{studioId} (e subcoleções servicos, disponibilidade, agendamentos),
 * saasAssinaturas/{studioId} (e subcoleção faturas) e entradas correspondentes em saasFaturasIndex.
 * Não exclui a conta do Firebase Auth para evitar afetar usuárias vinculadas a outros estúdios.
 */
export const superAdminExcluirStudio = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    assertSuperAdmin(request.auth);

    const { studioId } = (request.data || {}) as { studioId?: string };
    const cleanStudioId = (studioId || '').trim();
    if (!cleanStudioId) {
      throw new HttpsError('invalid-argument', 'studioId é obrigatório.');
    }

    const studioRef = db.doc(`studios/${cleanStudioId}`);
    const studioSnap = await studioRef.get();
    if (!studioSnap.exists) {
      throw new HttpsError('not-found', 'Estúdio não encontrado.');
    }

    // Remove o estúdio e todas as suas subcoleções
    await db.recursiveDelete(studioRef);

    // Remove a assinatura SaaS e todas as faturas
    const assRef = db.doc(`saasAssinaturas/${cleanStudioId}`);
    await db.recursiveDelete(assRef);

    // Remove entradas do índice de faturas em lotes
    const indexSnap = await db
      .collection('saasFaturasIndex')
      .where('studioId', '==', cleanStudioId)
      .get();

    if (!indexSnap.empty) {
      let batch = db.batch();
      let ops = 0;
      for (const docSnap of indexSnap.docs) {
        batch.delete(docSnap.ref);
        ops += 1;
        if (ops >= 400) {
          await batch.commit();
          batch = db.batch();
          ops = 0;
        }
      }
      if (ops > 0) {
        await batch.commit();
      }
    }

    return { ok: true, studioId: cleanStudioId };
  }
);
