import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { buildDemoPreset } from '../lib/demoPresets';
import { isFirebaseConfigured } from '../lib/firebase';
import {
  addDaysBrtISO,
  brtDateTimeToMs,
  getDayOfWeekKey,
  getTodayBrtISO,
  hasTimeOverlap,
  minutesToTime,
  normalizeDiasAntecedencia,
  podeClienteAlterarAgendamento,
  timeToMinutes,
} from '../lib/slots';
import {
  atualizarServicoFirestore,
  atualizarStudioFirestore,
  callBloquearHorarioAdmin,
  callCancelarAgendamento,
  callCriarAgendamento,
  callReagendarAgendamento,
  criarServicoFirestore,
  excluirServicoFirestore,
  fetchMeusAgendamentos,
  fetchServicosStudio,
  marcarAgendamentoConcluido,
  salvarAdminFcmTokenFirestore,
  subscribeAgendamentosDia,
  subscribeDisponibilidadeDia,
  type BloquearHorarioInput,
  type CancelarAgendamentoInput,
  type CriarAgendamentoInput,
  type ReagendarAgendamentoInput,
  type ReagendarAgendamentoResult,
} from '../lib/studioApi';
import {
  buildStudioBasePath,
  fetchStudioByHostname,
  fetchStudioBySlug,
  parseTenantLocation,
} from '../lib/tenant';
import { applyStudioTheme } from '../lib/theme';
import type {
  Agendamento,
  DisponibilidadeDia,
  Servico,
  Studio,
  TenantResolution,
} from '../types/domain';

interface TenantContextValue {
  resolution: TenantResolution;
  studio: Studio | null;
  servicos: Servico[];
  loading: boolean;
  error: string | null;
  isDemo: boolean;
  basePath: string;
  subscribeDisponibilidade: (
    dateStr: string,
    onData: (disp: DisponibilidadeDia) => void
  ) => () => void;
  subscribeAgendaDia: (
    dateStr: string,
    onData: (agendamentos: Agendamento[]) => void
  ) => () => void;
  loadMeusAgendamentos: (clienteUid: string) => Promise<Agendamento[]>;
  criarAgendamento: (
    input: Omit<CriarAgendamentoInput, 'studioId'> & { clienteUid?: string | null }
  ) => Promise<{ agendamentoId: string }>;
  cancelarAgendamento: (
    input: Omit<CancelarAgendamentoInput, 'studioId'> & { canceledByAdmin: boolean }
  ) => Promise<void>;
  reagendarAgendamento: (
    input: Omit<ReagendarAgendamentoInput, 'studioId'> & { rescheduledByAdmin: boolean }
  ) => Promise<ReagendarAgendamentoResult>;
  bloquearHorario: (
    input:
      | { data: string; acao: 'toggle_dia'; diaBloqueado: boolean; motivoBloqueio?: string }
      | { data: string; acao: 'adicionar_faixa'; inicio: string; fim: string; motivo?: string }
      | { data: string; acao: 'remover_faixa'; bloqueioId: string }
  ) => Promise<void>;
  concluirAgendamento: (agendamentoId: string) => Promise<void>;
  criarServico: (payload: Omit<Servico, 'id'>) => Promise<void>;
  atualizarServico: (servicoId: string, payload: Partial<Omit<Servico, 'id'>>) => Promise<void>;
  excluirServico: (servicoId: string) => Promise<void>;
  atualizarStudio: (
    payload: Partial<
      Omit<
        Studio,
        | 'id'
        | 'ownerId'
        | 'slug'
        | 'dominioProprio'
        | 'acessoStatus'
        | 'acessoProrrogacaoAte'
        | 'acessoBloquearBio'
        | 'acessoAvisoAdmin'
      >
    >
  ) => Promise<void>;
  refreshStudio: () => Promise<void>;
  salvarAdminFcmToken: (token: string) => Promise<void>;
}

const TenantContext = createContext<TenantContextValue | null>(null);

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';

  const resolution = useMemo(
    () => parseTenantLocation(hostname, location.pathname, location.search),
    [hostname, location.pathname, location.search]
  );

  const isDemo = resolution.kind === 'demo' || resolution.kind === 'landing';
  const basePath = useMemo(() => buildStudioBasePath(resolution), [resolution]);

  const [studio, setStudio] = useState<Studio | null>(null);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Estado em memória exclusivo para o Modo Demonstração (/demo)
  const [demoDisponibilidade, setDemoDisponibilidade] = useState<
    Record<string, DisponibilidadeDia>
  >({});
  const [demoAgendamentos, setDemoAgendamentos] = useState<Agendamento[]>([]);

  const resolutionKey = useMemo(() => {
    if (resolution.kind === 'landing') {
      const n = new URLSearchParams(location.search).get('nicho') || 'cilios';
      return `landing:${n}`;
    }
    if (resolution.kind === 'super_admin') return 'super_admin';
    if (resolution.kind === 'custom_domain') return `domain:${resolution.hostname}`;
    if (resolution.kind === 'slug') return `slug:${resolution.slug}`;
    return `demo:${resolution.nicho}:${resolution.nome}:${resolution.cores?.primaria || ''}:${resolution.cores?.secundaria || ''}:${resolution.cores?.fundo || ''}:${resolution.subtitulo || ''}:${resolution.bio || ''}:${resolution.ig || ''}:${resolution.foto || ''}`;
  }, [resolution, location.search]);

  const loadResolvedTenant = useCallback(
    async (isSilentRefresh = false): Promise<void> => {
      if (!isSilentRefresh) {
        setError(null);
      }

      if (resolution.kind === 'super_admin') {
        setStudio(null);
        setServicos([]);
        setLoading(false);
        return;
      }

      if (resolution.kind === 'landing') {
        const nichoParam = new URLSearchParams(location.search).get('nicho');
        const preset = buildDemoPreset(nichoParam, '');
        setStudio(preset.studio);
        setServicos(preset.servicos);
        setDemoDisponibilidade(preset.disponibilidadePorDia);
        setDemoAgendamentos(preset.agendamentos);
        applyStudioTheme(preset.studio.cores);
        setLoading(false);
        return;
      }

      if (resolution.kind === 'demo') {
        const preset = buildDemoPreset(resolution.nicho, resolution.nome, resolution.cores, {
          subtitulo: resolution.subtitulo,
          bio: resolution.bio,
          ig: resolution.ig,
          foto: resolution.foto,
        });
        setStudio(preset.studio);
        setServicos(preset.servicos);
        setDemoDisponibilidade(preset.disponibilidadePorDia);
        setDemoAgendamentos(preset.agendamentos);
        applyStudioTheme(preset.studio.cores);
        setLoading(false);
        return;
      }

      if (!isFirebaseConfigured) {
        setStudio(null);
        setServicos([]);
        setError(
          'Firebase não configurado. Use a rota /demo para testar sem banco de dados ou configure as variáveis VITE_FIREBASE_*.'
        );
        setLoading(false);
        return;
      }

      if (!isSilentRefresh) {
        setLoading(true);
      }
      try {
        const found =
          resolution.kind === 'custom_domain'
            ? await fetchStudioByHostname(resolution.hostname)
            : await fetchStudioBySlug(resolution.slug);

        if (!found) {
          setStudio(null);
          setServicos([]);
          setError('Estabelecimento não encontrado.');
          if (!isSilentRefresh) setLoading(false);
          return;
        }

        const loadedServicos = await fetchServicosStudio(found.id);
        setStudio(found);
        setServicos(loadedServicos);
        applyStudioTheme(found.cores);
      } catch (err) {
        if (!isSilentRefresh) {
          setError(err instanceof Error ? err.message : 'Erro ao carregar estabelecimento.');
        }
      } finally {
        if (!isSilentRefresh) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resolutionKey]
  );

  useEffect(() => {
    void loadResolvedTenant(false);
  }, [loadResolvedTenant]);

  const refreshStudio = useCallback(async () => {
    await loadResolvedTenant(true);
  }, [loadResolvedTenant]);

  useEffect(() => {
    if (studio?.cores) {
      applyStudioTheme(studio.cores);
    }
  }, [studio?.cores]);

  const subscribeDisponibilidade = useCallback(
    (dateStr: string, onData: (disp: DisponibilidadeDia) => void) => {
      if (!studio) return () => {};
      if (isDemo) {
        const disp = demoDisponibilidade[dateStr] || {
          diaBloqueado: false,
          bloqueios: [],
          ocupados: [],
        };
        onData(disp);
        return () => {};
      }
      return subscribeDisponibilidadeDia(studio.id, dateStr, onData);
    },
    [studio, isDemo, demoDisponibilidade]
  );

  const subscribeAgendaDia = useCallback(
    (dateStr: string, onData: (agendamentos: Agendamento[]) => void) => {
      if (!studio) return () => {};
      if (isDemo) {
        const filtered = demoAgendamentos
          .filter((a) => a.data === dateStr)
          .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));
        onData(filtered);
        return () => {};
      }
      return subscribeAgendamentosDia(studio.id, dateStr, onData);
    },
    [studio, isDemo, demoAgendamentos]
  );

  const loadMeusAgendamentos = useCallback(
    async (clienteUid: string): Promise<Agendamento[]> => {
      if (!studio) return [];
      if (isDemo) {
        return demoAgendamentos
          .filter((a) => a.studioId === studio.id && a.clienteUid === clienteUid)
          .sort((a, b) => b.timestampInicioMs - a.timestampInicioMs);
      }
      return fetchMeusAgendamentos(studio.id, clienteUid);
    },
    [studio, isDemo, demoAgendamentos]
  );

  const criarAgendamento = useCallback(
    async (
      input: Omit<CriarAgendamentoInput, 'studioId'> & { clienteUid?: string | null }
    ): Promise<{ agendamentoId: string }> => {
      if (!studio) throw new Error('Estabelecimento não carregado.');

      if (isDemo) {
        const selectedServices = servicos.filter((s) => input.servicoIds.includes(s.id));
        if (selectedServices.length === 0) {
          throw new Error('Selecione ao menos um serviço.');
        }

        const duracaoTotal = selectedServices.reduce((acc, s) => acc + s.duracaoMinutos, 0);
        const valorTotal = selectedServices.reduce((acc, s) => acc + s.preco, 0);
        const startMin = timeToMinutes(input.horaInicio);
        const endMin = startMin + duracaoTotal;
        const horaFim = minutesToTime(endMin);

        const dayKey = getDayOfWeekKey(input.data);
        const expDia = studio.expediente[dayKey];
        if (!expDia || !expDia.ativo) {
          throw new Error('O estúdio não atende nesta data.');
        }
        if (startMin < timeToMinutes(expDia.inicio) || endMin > timeToMinutes(expDia.fim)) {
          throw new Error('Horário fora do expediente.');
        }
        if (expDia.almocoInicio && expDia.almocoFim) {
          if (
            hasTimeOverlap(
              startMin,
              endMin,
              timeToMinutes(expDia.almocoInicio),
              timeToMinutes(expDia.almocoFim)
            )
          ) {
            throw new Error('Horário invade o intervalo de almoço.');
          }
        }

        const dispAtual = demoDisponibilidade[input.data] || {
          diaBloqueado: false,
          bloqueios: [],
          ocupados: [],
        };

        if (dispAtual.diaBloqueado) {
          throw new Error('Este dia está fechado para agendamentos.');
        }

        const conflito =
          dispAtual.bloqueios.some((b) =>
            hasTimeOverlap(startMin, endMin, timeToMinutes(b.inicio), timeToMinutes(b.fim))
          ) ||
          dispAtual.ocupados.some((o) =>
            hasTimeOverlap(startMin, endMin, timeToMinutes(o.inicio), timeToMinutes(o.fim))
          );

        if (conflito) {
          throw new Error('Ops, esse horário acabou de ser reservado! Escolha outro abaixo.');
        }

        const agendamentoId = `demo-ag-${Date.now()}`;
        const novoAg: Agendamento = {
          id: agendamentoId,
          studioId: studio.id,
          studioNome: studio.nome,
          clienteUid: input.origem === 'encaixe_admin' ? null : input.clienteUid || 'demo-cliente-uid',
          clienteNome: input.clienteNome,
          clienteWhatsapp: input.clienteWhatsapp,
          servicos: selectedServices.map((s) => ({
            id: s.id,
            nome: s.nome,
            preco: s.preco,
            duracaoMinutos: s.duracaoMinutos,
          })),
          duracaoTotal,
          valorTotal,
          data: input.data,
          horaInicio: input.horaInicio,
          horaFim,
          timestampInicioMs: brtDateTimeToMs(input.data, input.horaInicio),
          status: 'confirmado',
          origem: input.origem,
          lembreteDiaEnviado: false,
          lembrete30minEnviado: false,
          criadoEmMs: Date.now(),
        };

        setDemoDisponibilidade((prev) => {
          const cur = prev[input.data] || { diaBloqueado: false, bloqueios: [], ocupados: [] };
          return {
            ...prev,
            [input.data]: {
              ...cur,
              ocupados: [
                ...cur.ocupados,
                { agendamentoId, inicio: input.horaInicio, fim: horaFim },
              ],
            },
          };
        });
        setDemoAgendamentos((prev) => [...prev, novoAg]);
        return { agendamentoId };
      }

      return callCriarAgendamento({
        studioId: studio.id,
        data: input.data,
        horaInicio: input.horaInicio,
        servicoIds: input.servicoIds,
        clienteNome: input.clienteNome,
        clienteWhatsapp: input.clienteWhatsapp,
        origem: input.origem,
      });
    },
    [studio, isDemo, servicos, demoDisponibilidade]
  );

  const cancelarAgendamento = useCallback(
    async (
      input: Omit<CancelarAgendamentoInput, 'studioId'> & { canceledByAdmin: boolean }
    ) => {
      if (!studio) return;

      if (isDemo) {
        const target = demoAgendamentos.find((a) => a.id === input.agendamentoId);
        if (!target) return;

        if (!input.canceledByAdmin) {
          const check = podeClienteAlterarAgendamento(
            target.timestampInicioMs,
            studio.horasAntecedenciaAlteracao
          );
          if (!check.permitido) {
            if (target.timestampInicioMs <= Date.now()) {
              throw new Error('Este horário já passou e não pode mais ser cancelado.');
            }
            throw new Error(
              `O prazo para cancelar pelo aplicativo é de até ${check.horasMinimas}h antes do horário. Fale diretamente com o estúdio.`
            );
          }
        }

        setDemoAgendamentos((prev) =>
          prev.map((a) =>
            a.id === input.agendamentoId
              ? {
                  ...a,
                  status: input.canceledByAdmin ? 'cancelado_admin' : 'cancelado_cliente',
                  motivoCancelamento: input.motivoCancelamento,
                }
              : a
          )
        );
        setDemoDisponibilidade((prev) => {
          const cur = prev[target.data];
          if (!cur) return prev;
          return {
            ...prev,
            [target.data]: {
              ...cur,
              ocupados: cur.ocupados.filter((o) => o.agendamentoId !== input.agendamentoId),
            },
          };
        });
        return;
      }

      await callCancelarAgendamento({
        studioId: studio.id,
        agendamentoId: input.agendamentoId,
        motivoCancelamento: input.motivoCancelamento,
      });
    },
    [studio, isDemo, demoAgendamentos]
  );

  const reagendarAgendamento = useCallback(
    async (
      input: Omit<ReagendarAgendamentoInput, 'studioId'> & { rescheduledByAdmin: boolean }
    ): Promise<ReagendarAgendamentoResult> => {
      if (!studio) throw new Error('Estabelecimento não carregado.');

      if (isDemo) {
        const target = demoAgendamentos.find((a) => a.id === input.agendamentoId);
        if (!target) throw new Error('Agendamento não encontrado.');
        if (target.status !== 'confirmado') {
          throw new Error('Apenas agendamentos confirmados podem ser alterados.');
        }

        let servicosFinais = target.servicos;
        let servicosChanged = false;
        if (Array.isArray(input.servicoIds) && input.servicoIds.length > 0) {
          const selected = servicos.filter((s) => input.servicoIds!.includes(s.id));
          if (selected.length === 0) {
            throw new Error('Selecione ao menos um serviço.');
          }
          const oldIds = target.servicos.map((s) => s.id).sort().join(',');
          const newIds = selected.map((s) => s.id).sort().join(',');
          servicosChanged = oldIds !== newIds;
          servicosFinais = selected.map((s) => ({
            id: s.id,
            nome: s.nome,
            preco: s.preco,
            duracaoMinutos: s.duracaoMinutos,
          }));
        }

        if (
          input.novaData === target.data &&
          input.novaHoraInicio === target.horaInicio &&
          !servicosChanged
        ) {
          throw new Error('Escolha uma nova data, horário ou serviço para alterar.');
        }

        if (!input.rescheduledByAdmin) {
          const check = podeClienteAlterarAgendamento(
            target.timestampInicioMs,
            studio.horasAntecedenciaAlteracao
          );
          if (!check.permitido) {
            if (target.timestampInicioMs <= Date.now()) {
              throw new Error('Este horário já passou e não pode mais ser alterado.');
            }
            throw new Error(
              `O prazo para alterar pelo aplicativo é de até ${check.horasMinimas}h antes do horário. Fale diretamente com o estúdio.`
            );
          }

          const todayBrt = getTodayBrtISO();
          const maxDateBrt = addDaysBrtISO(
            todayBrt,
            normalizeDiasAntecedencia(studio.diasAntecedencia) - 1
          );
          if (input.novaData < todayBrt || input.novaData > maxDateBrt) {
            throw new Error('Esta data não está aberta para agendamentos.');
          }
          if (brtDateTimeToMs(input.novaData, input.novaHoraInicio) <= Date.now()) {
            throw new Error('Escolha um horário futuro para reagendar.');
          }
        }

        const duracaoTotal = servicosFinais.reduce((acc, s) => acc + s.duracaoMinutos, 0);
        const valorTotal = servicosFinais.reduce((acc, s) => acc + s.preco, 0);
        const startMin = timeToMinutes(input.novaHoraInicio);
        const endMin = startMin + duracaoTotal;
        const horaFim = minutesToTime(endMin);

        const dayKey = getDayOfWeekKey(input.novaData);
        const expDia = studio.expediente[dayKey];
        if (!expDia || !expDia.ativo) {
          throw new Error('O estúdio não atende nesta data.');
        }
        if (startMin < timeToMinutes(expDia.inicio) || endMin > timeToMinutes(expDia.fim)) {
          throw new Error('Horário fora do expediente.');
        }
        if (expDia.almocoInicio && expDia.almocoFim) {
          if (
            hasTimeOverlap(
              startMin,
              endMin,
              timeToMinutes(expDia.almocoInicio),
              timeToMinutes(expDia.almocoFim)
            )
          ) {
            throw new Error('Horário invade o intervalo de almoço.');
          }
        }

        const dispDestino = demoDisponibilidade[input.novaData] || {
          diaBloqueado: false,
          bloqueios: [],
          ocupados: [],
        };
        if (dispDestino.diaBloqueado) {
          throw new Error('Este dia está fechado para agendamentos.');
        }
        const ocupadosSemEste = dispDestino.ocupados.filter(
          (o) => o.agendamentoId !== target.id
        );
        const conflito =
          dispDestino.bloqueios.some((b) =>
            hasTimeOverlap(startMin, endMin, timeToMinutes(b.inicio), timeToMinutes(b.fim))
          ) ||
          ocupadosSemEste.some((o) =>
            hasTimeOverlap(startMin, endMin, timeToMinutes(o.inicio), timeToMinutes(o.fim))
          );
        if (conflito) {
          throw new Error('Ops, esse horário já está ocupado! Escolha outro abaixo.');
        }

        const cleanMotivo = input.motivoAlteracao?.trim() || undefined;

        setDemoDisponibilidade((prev) => {
          const next = { ...prev };
          if (target.data !== input.novaData && next[target.data]) {
            next[target.data] = {
              ...next[target.data],
              ocupados: next[target.data].ocupados.filter((o) => o.agendamentoId !== target.id),
            };
          }
          const destCur = next[input.novaData] || {
            diaBloqueado: false,
            bloqueios: [],
            ocupados: [],
          };
          next[input.novaData] = {
            ...destCur,
            ocupados: [
              ...destCur.ocupados.filter((o) => o.agendamentoId !== target.id),
              { agendamentoId: target.id, inicio: input.novaHoraInicio, fim: horaFim },
            ],
          };
          return next;
        });

        setDemoAgendamentos((prev) =>
          prev.map((a) =>
            a.id === target.id
              ? {
                  ...a,
                  data: input.novaData,
                  horaInicio: input.novaHoraInicio,
                  horaFim,
                  timestampInicioMs: brtDateTimeToMs(input.novaData, input.novaHoraInicio),
                  servicos: servicosFinais,
                  duracaoTotal,
                  valorTotal,
                  lembreteDiaEnviado: false,
                  lembrete30minEnviado: false,
                  ...(cleanMotivo ? { motivoAlteracao: cleanMotivo } : {}),
                }
              : a
          )
        );

        return {
          ok: true,
          data: input.novaData,
          horaInicio: input.novaHoraInicio,
          horaFim,
          pushEnviado: false,
        };
      }

      return callReagendarAgendamento({
        studioId: studio.id,
        agendamentoId: input.agendamentoId,
        novaData: input.novaData,
        novaHoraInicio: input.novaHoraInicio,
        servicoIds: input.servicoIds,
        motivoAlteracao: input.motivoAlteracao,
      });
    },
    [studio, isDemo, servicos, demoAgendamentos, demoDisponibilidade]
  );

  const bloquearHorario = useCallback(
    async (
      input:
        | { data: string; acao: 'toggle_dia'; diaBloqueado: boolean; motivoBloqueio?: string }
        | { data: string; acao: 'adicionar_faixa'; inicio: string; fim: string; motivo?: string }
        | { data: string; acao: 'remover_faixa'; bloqueioId: string }
    ) => {
      if (!studio) return;

      if (isDemo) {
        setDemoDisponibilidade((prev) => {
          const cur = prev[input.data] || { diaBloqueado: false, bloqueios: [], ocupados: [] };
          if (input.acao === 'toggle_dia') {
            return {
              ...prev,
              [input.data]: {
                ...cur,
                diaBloqueado: input.diaBloqueado,
                motivoBloqueio: input.motivoBloqueio,
              },
            };
          }
          if (input.acao === 'adicionar_faixa') {
            return {
              ...prev,
              [input.data]: {
                ...cur,
                bloqueios: [
                  ...cur.bloqueios,
                  {
                    id: `blk-${Date.now()}`,
                    inicio: input.inicio,
                    fim: input.fim,
                    motivo: input.motivo,
                  },
                ],
              },
            };
          }
          return {
            ...prev,
            [input.data]: {
              ...cur,
              bloqueios: cur.bloqueios.filter((b) => b.id !== input.bloqueioId),
            },
          };
        });
        return;
      }

      const payload: BloquearHorarioInput = { ...input, studioId: studio.id };
      await callBloquearHorarioAdmin(payload);
    },
    [studio, isDemo]
  );

  const concluirAgendamento = useCallback(
    async (agendamentoId: string) => {
      if (!studio) return;
      if (isDemo) {
        setDemoAgendamentos((prev) =>
          prev.map((a) => (a.id === agendamentoId ? { ...a, status: 'concluido' } : a))
        );
        return;
      }
      await marcarAgendamentoConcluido(studio.id, agendamentoId);
    },
    [studio, isDemo]
  );

  const criarServico = useCallback(
    async (payload: Omit<Servico, 'id'>) => {
      if (!studio) return;
      if (isDemo) {
        const id = `srv-${Date.now()}`;
        setServicos((prev) => [...prev, { id, ...payload }]);
        return;
      }
      const id = await criarServicoFirestore(studio.id, payload);
      setServicos((prev) => [...prev, { id, ...payload }]);
    },
    [studio, isDemo]
  );

  const atualizarServico = useCallback(
    async (servicoId: string, payload: Partial<Omit<Servico, 'id'>>) => {
      if (!studio) return;
      if (!isDemo) {
        await atualizarServicoFirestore(studio.id, servicoId, payload);
      }
      setServicos((prev) =>
        prev.map((s) => (s.id === servicoId ? { ...s, ...payload } : s))
      );
    },
    [studio, isDemo]
  );

  const excluirServico = useCallback(
    async (servicoId: string) => {
      if (!studio) return;
      if (!isDemo) {
        await excluirServicoFirestore(studio.id, servicoId);
      }
      setServicos((prev) => prev.filter((s) => s.id !== servicoId));
    },
    [studio, isDemo]
  );

  const atualizarStudio = useCallback(
    async (
      payload: Partial<
        Omit<
          Studio,
          | 'id'
          | 'ownerId'
          | 'slug'
          | 'dominioProprio'
          | 'acessoStatus'
          | 'acessoProrrogacaoAte'
          | 'acessoBloquearBio'
          | 'acessoAvisoAdmin'
        >
      >
    ) => {
      if (!studio) return;
      if (!isDemo) {
        await atualizarStudioFirestore(studio.id, payload);
      }
      setStudio((prev) => (prev ? { ...prev, ...payload } : prev));
    },
    [studio, isDemo]
  );

  const salvarAdminFcmToken = useCallback(
    async (token: string) => {
      if (!studio || !token) return;
      if (!isDemo) {
        await salvarAdminFcmTokenFirestore(studio.id, token);
      }
      setStudio((prev) => {
        if (!prev) return prev;
        if (prev.adminFcmTokens.includes(token)) return prev;
        return { ...prev, adminFcmTokens: [...prev.adminFcmTokens, token] };
      });
    },
    [studio, isDemo]
  );

  return (
    <TenantContext.Provider
      value={{
        resolution,
        studio,
        servicos,
        loading,
        error,
        isDemo,
        basePath,
        subscribeDisponibilidade,
        subscribeAgendaDia,
        loadMeusAgendamentos,
        criarAgendamento,
        cancelarAgendamento,
        reagendarAgendamento,
        bloquearHorario,
        concluirAgendamento,
        criarServico,
        atualizarServico,
        excluirServico,
        atualizarStudio,
        refreshStudio,
        salvarAdminFcmToken,
      }}
    >
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant(): TenantContextValue {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error('useTenant deve ser usado dentro de TenantProvider.');
  return ctx;
}
