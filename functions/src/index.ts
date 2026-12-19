import * as admin from 'firebase-admin';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { sendPushAndCleanTokens } from './fcm';
import {
  addDaysBrtISO,
  brtDateTimeToTimestamp,
  getDayOfWeekKeyBrt,
  getTodayBrtISO,
  hasTimeOverlap,
  minutesToTime,
  normalizeDiasAntecedencia,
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
  adminFcmTokens?: string[];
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

  if (
    resolvedOrigem === 'encaixe_admin' &&
    !isStudioAdmin(studio, uid, request.auth.token as Record<string, unknown>)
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
      status: string;
    };

    const isClientOwner = agData.clienteUid !== null && agData.clienteUid === uid;
    if (!isAdmin && !isClientOwner) {
      throw new HttpsError('permission-denied', 'Sem permissão para cancelar este agendamento.');
    }

    if (agData.status !== 'confirmado') {
      throw new HttpsError('failed-precondition', 'Este agendamento não está mais ativo.');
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
          title: `Horário desmarcado — ${studio.nome}`,
          body: reasonText
            ? `Seu horário de ${dataBr} às ${info.horaInicio} foi desmarcado: "${reasonText}"`
            : `Seu horário de ${dataBr} às ${info.horaInicio} foi desmarcado pelo estúdio.`,
          url: urls.publicUrl,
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
  if (!isStudioAdmin(studio, uid, request.auth.token as Record<string, unknown>)) {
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
