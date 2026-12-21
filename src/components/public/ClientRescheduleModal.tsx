import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, X } from 'lucide-react';
import { useTenant } from '../../context/TenantContext';
import {
  formatCurrencyBRL,
  formatDatePtShort,
  formatDurationPt,
} from '../../lib/formatters';
import {
  calcularHorariosDisponiveis,
  getNextDaysBrt,
  normalizeDiasAntecedencia,
} from '../../lib/slots';
import type { Agendamento, DisponibilidadeDia, Servico, Studio } from '../../types/domain';

interface ClientRescheduleModalProps {
  agendamento: Agendamento | null;
  studio: Studio;
  servicos: Servico[];
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

const MONTH_FULL_PT: Record<string, string> = {
  '01': 'Janeiro',
  '02': 'Fevereiro',
  '03': 'Março',
  '04': 'Abril',
  '05': 'Maio',
  '06': 'Junho',
  '07': 'Julho',
  '08': 'Agosto',
  '09': 'Setembro',
  '10': 'Outubro',
  '11': 'Novembro',
  '12': 'Dezembro',
};

export function ClientRescheduleModal({
  agendamento,
  studio,
  servicos,
  onClose,
  onSuccess,
}: ClientRescheduleModalProps) {
  const { subscribeDisponibilidade, reagendarAgendamento } = useTenant();

  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [selectedMonthKey, setSelectedMonthKey] = useState('');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [showServices, setShowServices] = useState(false);
  const [disp, setDisp] = useState<DisponibilidadeDia>({
    diaBloqueado: false,
    bloqueios: [],
    ocupados: [],
  });
  const [loadingDisp, setLoadingDisp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const diasDisponiveis = useMemo(() => {
    const count = normalizeDiasAntecedencia(studio.diasAntecedencia);
    return getNextDaysBrt(count).filter((d) => Boolean(studio.expediente[d.weekdayKey]?.ativo));
  }, [studio.diasAntecedencia, studio.expediente]);

  const monthOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const day of diasDisponiveis) {
      if (!map.has(day.monthKey)) {
        const [, mm] = day.monthKey.split('-');
        map.set(day.monthKey, MONTH_FULL_PT[mm] || day.monthShort);
      }
    }
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [diasDisponiveis]);

  const filteredDays = useMemo(() => {
    if (monthOptions.length <= 1 || !selectedMonthKey) return diasDisponiveis;
    return diasDisponiveis.filter((d) => d.monthKey === selectedMonthKey);
  }, [diasDisponiveis, monthOptions.length, selectedMonthKey]);

  useEffect(() => {
    if (!agendamento) return;
    const validCurrentDate = diasDisponiveis.find((d) => d.dateStr === agendamento.data);
    const initialDay = validCurrentDate || diasDisponiveis[0];
    setSelectedDate(initialDay ? initialDay.dateStr : agendamento.data);
    setSelectedMonthKey(initialDay ? initialDay.monthKey : '');
    setSelectedTime('');
    setSelectedServiceIds(agendamento.servicos.map((s) => s.id));
    setShowServices(false);
    setError(null);
  }, [agendamento, diasDisponiveis]);

  useEffect(() => {
    if (!agendamento || !selectedDate) return;
    setLoadingDisp(true);
    const unsub = subscribeDisponibilidade(selectedDate, (data) => {
      setDisp(data);
      setLoadingDisp(false);
    });
    return () => unsub();
  }, [agendamento, selectedDate, subscribeDisponibilidade]);

  const activeServices = useMemo(() => servicos.filter((s) => s.ativo), [servicos]);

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
    if (!agendamento || !selectedDate || duracaoTotal <= 0) return [];
    return calcularHorariosDisponiveis({
      dateStr: selectedDate,
      expediente: studio.expediente,
      intervaloGradeMinutos: studio.intervaloGradeMinutos || 30,
      duracaoTotalMinutos: duracaoTotal,
      disponibilidade: disp,
      minLeadMinutesToday: 15,
      ignoreAgendamentoId: agendamento.id,
    });
  }, [agendamento, selectedDate, duracaoTotal, studio.expediente, studio.intervaloGradeMinutos, disp]);

  const servicosChanged = useMemo(() => {
    if (!agendamento) return false;
    const oldSorted = agendamento.servicos.map((s) => s.id).sort().join(',');
    const newSorted = [...selectedServiceIds].sort().join(',');
    return oldSorted !== newSorted;
  }, [agendamento, selectedServiceIds]);

  if (!agendamento) return null;

  const hasChanges =
    selectedDate !== agendamento.data ||
    (Boolean(selectedTime) && selectedTime !== agendamento.horaInicio) ||
    servicosChanged;

  const toggleService = (id: string) => {
    setError(null);
    setSelectedTime('');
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

    const timeToUse = selectedTime || agendamento.horaInicio;
    if (!selectedDate || !timeToUse) {
      setError('Escolha uma nova data e horário.');
      return;
    }
    if (
      selectedDate === agendamento.data &&
      timeToUse === agendamento.horaInicio &&
      !servicosChanged
    ) {
      setError('Escolha uma nova data, horário ou serviço para alterar.');
      return;
    }
    if (!slots.includes(timeToUse)) {
      setError('Escolha um dos horários disponíveis abaixo.');
      return;
    }

    setBusy(true);
    try {
      await reagendarAgendamento({
        agendamentoId: agendamento.id,
        novaData: selectedDate,
        novaHoraInicio: timeToUse,
        servicoIds: servicosChanged ? selectedServiceIds : undefined,
        rescheduledByAdmin: false,
      });
      await onSuccess();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível alterar seu horário agora.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-zinc-900">Alterar meu horário</h3>
            <p className="mt-1 text-xs text-zinc-500">
              Atual: {formatDatePtShort(agendamento.data)} às {agendamento.horaInicio}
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {monthOptions.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {monthOptions.map((m) => {
                const active = m.key === selectedMonthKey;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      setSelectedMonthKey(m.key);
                      const first = diasDisponiveis.find((d) => d.monthKey === m.key);
                      if (first) {
                        setSelectedDate(first.dateStr);
                        setSelectedTime('');
                      }
                    }}
                    className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                      active ? 'text-white' : 'bg-zinc-100 text-zinc-700'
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
                    {m.label}
                  </button>
                );
              })}
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-semibold text-zinc-700">Escolha o novo dia</p>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {filteredDays.map((day) => {
                const active = day.dateStr === selectedDate;
                return (
                  <button
                    key={day.dateStr}
                    type="button"
                    onClick={() => {
                      setSelectedDate(day.dateStr);
                      setSelectedTime('');
                      setError(null);
                    }}
                    className={`flex w-14 shrink-0 flex-col items-center rounded-2xl border py-2.5 text-center ${
                      active ? 'border-transparent' : 'border-zinc-200 bg-white text-zinc-800'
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
                    <span className="text-[10px] font-medium opacity-80">{day.weekdayShort}</span>
                    <span className="mt-0.5 text-base font-bold tabular-nums">{day.dayNumber}</span>
                    <span className="text-[10px] opacity-80">{day.monthShort}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeServices.length > 0 && (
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
                  {activeServices.map((srv) => {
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
                        <span className="flex min-w-0 items-center gap-2">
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
          )}

          <div>
            <p className="mb-2 text-xs font-semibold text-zinc-700">Escolha o novo horário</p>
            {loadingDisp ? (
              <div className="flex items-center gap-2 py-3 text-xs text-zinc-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Carregando horários livres...
              </div>
            ) : slots.length === 0 ? (
              <p className="rounded-xl bg-zinc-50 px-3 py-2.5 text-xs text-zinc-600">
                Nenhum horário disponível nesta data. Tente outro dia.
              </p>
            ) : (
              <div className="grid max-h-44 grid-cols-4 gap-2 overflow-y-auto pr-1">
                {slots.map((slot) => {
                  const active = slot === selectedTime;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => {
                        setSelectedTime(slot);
                        setError(null);
                      }}
                      className={`rounded-xl border py-2 text-xs font-semibold tabular-nums ${
                        active ? 'border-transparent' : 'border-zinc-200 bg-white text-zinc-800'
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
              disabled={busy || !hasChanges}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold disabled:opacity-60"
              style={{
                backgroundColor: 'var(--studio-primary)',
                color: 'var(--studio-primary-fg)',
              }}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirmar alteração
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
