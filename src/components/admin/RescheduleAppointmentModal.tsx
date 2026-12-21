import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  MessageCircle,
  X,
} from 'lucide-react';
import { useTenant } from '../../context/TenantContext';
import {
  buildWhatsappChatUrl,
  formatCurrencyBRL,
  formatDatePtShort,
  formatDurationPt,
} from '../../lib/formatters';
import { calcularHorariosDisponiveis } from '../../lib/slots';
import type { Agendamento, DisponibilidadeDia, Servico, Studio } from '../../types/domain';

interface RescheduleAppointmentModalProps {
  agendamento: Agendamento | null;
  studio: Studio;
  servicos: Servico[];
  onClose: () => void;
  onNavigateToDate?: (dateStr: string) => void;
}

interface SavedState {
  dataAntiga: string;
  horaAntiga: string;
  novaData: string;
  novaHoraInicio: string;
  novaHoraFim: string;
  servicosResumo: string;
  motivo: string;
  pushEnviado: boolean;
}

export function RescheduleAppointmentModal({
  agendamento,
  studio,
  servicos,
  onClose,
  onNavigateToDate,
}: RescheduleAppointmentModalProps) {
  const { subscribeDisponibilidade, reagendarAgendamento } = useTenant();

  const [novaData, setNovaData] = useState('');
  const [novaHoraInicio, setNovaHoraInicio] = useState('');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [showServices, setShowServices] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [disp, setDisp] = useState<DisponibilidadeDia>({
    diaBloqueado: false,
    bloqueios: [],
    ocupados: [],
  });
  const [loadingDisp, setLoadingDisp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedState | null>(null);

  useEffect(() => {
    if (!agendamento) return;
    setNovaData(agendamento.data);
    setNovaHoraInicio(agendamento.horaInicio);
    setSelectedServiceIds(agendamento.servicos.map((s) => s.id));
    setShowServices(false);
    setMotivo('');
    setError(null);
    setSaved(null);
  }, [agendamento]);

  useEffect(() => {
    if (!agendamento || !novaData || saved) return;
    setLoadingDisp(true);
    const unsub = subscribeDisponibilidade(novaData, (data) => {
      setDisp(data);
      setLoadingDisp(false);
    });
    return () => unsub();
  }, [agendamento, novaData, saved, subscribeDisponibilidade]);

  const selectedServices = useMemo(() => {
    if (!agendamento) return [];
    const matched = servicos.filter((s) => selectedServiceIds.includes(s.id));
    if (matched.length > 0) return matched;
    return agendamento.servicos.map((s) => ({
      id: s.id,
      nome: s.nome,
      preco: s.preco,
      duracaoMinutos: s.duracaoMinutos,
      ativo: true,
    }));
  }, [agendamento, servicos, selectedServiceIds]);

  const duracaoTotal = useMemo(
    () => selectedServices.reduce((acc, s) => acc + s.duracaoMinutos, 0),
    [selectedServices]
  );

  const valorTotal = useMemo(
    () => selectedServices.reduce((acc, s) => acc + s.preco, 0),
    [selectedServices]
  );

  const slots = useMemo(() => {
    if (!agendamento || !novaData || duracaoTotal <= 0) return [];
    return calcularHorariosDisponiveis({
      dateStr: novaData,
      expediente: studio.expediente,
      intervaloGradeMinutos: studio.intervaloGradeMinutos || 30,
      duracaoTotalMinutos: duracaoTotal,
      disponibilidade: disp,
      minLeadMinutesToday: 0,
      ignoreAgendamentoId: agendamento.id,
    });
  }, [agendamento, novaData, duracaoTotal, studio.expediente, studio.intervaloGradeMinutos, disp]);

  const servicosChanged = useMemo(() => {
    if (!agendamento) return false;
    const oldSorted = agendamento.servicos.map((s) => s.id).sort().join(',');
    const newSorted = [...selectedServiceIds].sort().join(',');
    return oldSorted !== newSorted;
  }, [agendamento, selectedServiceIds]);

  if (!agendamento) return null;

  const hasChanges =
    novaData !== agendamento.data ||
    novaHoraInicio !== agendamento.horaInicio ||
    servicosChanged;

  const toggleService = (id: string) => {
    setError(null);
    setSelectedServiceIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!novaData || !novaHoraInicio) {
      setError('Escolha a nova data e horário.');
      return;
    }
    if (!hasChanges) {
      setError('Escolha uma nova data, horário ou serviço para salvar a alteração.');
      return;
    }
    if (!slots.includes(novaHoraInicio)) {
      setError('Escolha um dos horários disponíveis para esta data.');
      return;
    }

    setBusy(true);
    try {
      const result = await reagendarAgendamento({
        agendamentoId: agendamento.id,
        novaData,
        novaHoraInicio,
        servicoIds: servicosChanged ? selectedServiceIds : undefined,
        motivoAlteracao: motivo.trim() || undefined,
        rescheduledByAdmin: true,
      });

      setSaved({
        dataAntiga: agendamento.data,
        horaAntiga: agendamento.horaInicio,
        novaData: result.data,
        novaHoraInicio: result.horaInicio,
        novaHoraFim: result.horaFim,
        servicosResumo: selectedServices.map((s) => s.nome).join(' + '),
        motivo: motivo.trim(),
        pushEnviado: result.pushEnviado,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível alterar o horário agora.'
      );
    } finally {
      setBusy(false);
    }
  };

  const primeiroNome = agendamento.clienteNome.trim().split(/\s+/)[0] || agendamento.clienteNome;

  const whatsappUrl =
    saved && agendamento.clienteWhatsapp
      ? buildWhatsappChatUrl(
          agendamento.clienteWhatsapp,
          `Oi ${primeiroNome}, tudo bem? Passando para avisar que alterei o seu horário no ${studio.nome} de ${formatDatePtShort(saved.dataAntiga)} às ${saved.horaAntiga} para ${formatDatePtShort(saved.novaData)} às ${saved.novaHoraInicio} (${saved.servicosResumo}).${saved.motivo ? ` Motivo: ${saved.motivo}.` : ''} Qualquer dúvida, pode me chamar por aqui!`
        )
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-zinc-900">
              {saved ? 'Alteração concluída' : 'Alterar horário'}
            </h3>
            <p className="mt-1 text-sm text-zinc-600">
              {agendamento.clienteNome} · Atual: {formatDatePtShort(agendamento.data)} às{' '}
              {agendamento.horaInicio}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {saved ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                <p className="text-sm font-bold">Horário alterado com sucesso!</p>
              </div>
              <p className="mt-2 text-xs text-emerald-800">
                De{' '}
                <strong className="tabular-nums">
                  {formatDatePtShort(saved.dataAntiga)} às {saved.horaAntiga}
                </strong>{' '}
                para{' '}
                <strong className="tabular-nums">
                  {formatDatePtShort(saved.novaData)} às {saved.novaHoraInicio} ({saved.novaHoraFim})
                </strong>
                .
              </p>
              <p className="mt-1 text-xs text-emerald-800">{saved.servicosResumo}</p>
            </div>

            <p className="rounded-xl bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600">
              {saved.pushEnviado
                ? 'Notificação push enviada para o aplicativo da cliente.'
                : 'A cliente não possui notificações ativas no aplicativo. Avise pelo WhatsApp abaixo.'}
            </p>

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                Avisar no WhatsApp
              </a>
            )}

            <div className="flex gap-2.5">
              {onNavigateToDate && saved.novaData !== agendamento.data && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigateToDate(saved.novaData);
                    onClose();
                  }}
                  className="flex-1 rounded-2xl border border-zinc-200 py-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
                >
                  Ver dia {formatDatePtShort(saved.novaData)}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-2xl bg-zinc-900 py-3 text-sm font-semibold text-white hover:bg-zinc-800"
              >
                Fechar
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Nova data
              </label>
              <input
                type="date"
                value={novaData}
                onChange={(e) => {
                  setNovaData(e.target.value);
                  setNovaHoraInicio('');
                  setError(null);
                }}
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
              />
            </div>

            {/* Alterar serviços (opcional, recolhido por padrão) */}
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70">
              <button
                type="button"
                onClick={() => setShowServices((prev) => !prev)}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left"
              >
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-zinc-800">
                    Alterar serviços
                  </span>
                  <span className="block truncate text-[11px] text-zinc-500">
                    {selectedServices.map((s) => s.nome).join(' + ')} ·{' '}
                    {formatDurationPt(duracaoTotal)} · {formatCurrencyBRL(valorTotal)}
                  </span>
                </div>
                {showServices ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-zinc-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500" />
                )}
              </button>

              {showServices && (
                <div className="space-y-1.5 border-t border-zinc-200 p-3">
                  {servicos.map((srv) => {
                    const checked = selectedServiceIds.includes(srv.id);
                    return (
                      <label
                        key={srv.id}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                          checked
                            ? 'border-zinc-900 bg-white font-semibold text-zinc-900'
                            : 'border-zinc-200 bg-white/60 text-zinc-700'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleService(srv.id)}
                            className="h-3.5 w-3.5 accent-zinc-900"
                          />
                          <span className="truncate">{srv.nome}</span>
                        </span>
                        <span className="shrink-0 tabular-nums text-[11px] text-zinc-500">
                          {formatDurationPt(srv.duracaoMinutos)} · {formatCurrencyBRL(srv.preco)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Horários disponíveis ({formatDurationPt(duracaoTotal)})
              </label>
              {loadingDisp ? (
                <div className="flex items-center gap-2 py-3 text-xs text-zinc-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Consultando horários livres...
                </div>
              ) : slots.length === 0 ? (
                <p className="rounded-xl bg-zinc-50 px-3 py-2.5 text-xs text-zinc-600">
                  Nenhum horário disponível nesta data para esta duração.
                </p>
              ) : (
                <div className="grid max-h-44 grid-cols-4 gap-2 overflow-y-auto pr-1">
                  {slots.map((slot) => {
                    const active = slot === novaHoraInicio;
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => {
                          setNovaHoraInicio(slot);
                          setError(null);
                        }}
                        className={`rounded-xl border py-2 text-xs font-semibold tabular-nums ${
                          active
                            ? 'border-transparent text-white'
                            : 'border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50'
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--studio-primary)',
                                color: 'var(--studio-primary-fg)',
                              }
                            : undefined
                        }
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Aviso ou motivo para a cliente (opcional)
              </label>
              <input
                type="text"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ex: Precisei ajustar minha agenda nesse dia"
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
              />
            </div>

            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </p>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-2xl border border-zinc-200 py-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={busy || !hasChanges || !novaHoraInicio}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--studio-primary)',
                  color: 'var(--studio-primary-fg)',
                }}
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar alteração e notificar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
