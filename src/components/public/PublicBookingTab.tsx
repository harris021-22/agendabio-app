import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Bell, CalendarCheck, Check, Clock, Loader2, Search, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTenant } from '../../context/TenantContext';
import type { BookingUiStyle } from '../../lib/bookingTimeline';
import { requestFcmToken } from '../../lib/firebase';
import {
  formatCurrencyBRL,
  formatDatePtLong,
  formatDurationPt,
  formatWhatsappMask,
  normalizeWhatsappDigits,
} from '../../lib/formatters';
import {
  calcularHorariosDisponiveis,
  getNextDaysBrt,
  minutesToTime,
  normalizeDiasAntecedencia,
  timeToMinutes,
} from '../../lib/slots';
import type { BookingStep } from '../../lib/navigationState';
import { PwaInstallBanner } from '../PwaInstallBanner';
import { AuthModal } from './AuthModal';
import { EditorialDateTimePicker } from './EditorialDateTimePicker';
import { TimelineDateTimePicker } from './TimelineDateTimePicker';
import type { DisponibilidadeDia, Servico, Studio, UsuarioProfile } from '../../types/domain';

interface BookingDraft {
  selectedIds: string[];
  selectedDate: string;
  selectedTime: string;
}

function getDraftKey(studioId: string): string {
  return `agendabio_booking_draft_${studioId}`;
}

function readBookingDraft(studioId: string): BookingDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(getDraftKey(studioId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BookingDraft>;
    return {
      selectedIds: Array.isArray(parsed.selectedIds) ? parsed.selectedIds : [],
      selectedDate: typeof parsed.selectedDate === 'string' ? parsed.selectedDate : '',
      selectedTime: typeof parsed.selectedTime === 'string' ? parsed.selectedTime : '',
    };
  } catch {
    return null;
  }
}

interface PublicBookingTabProps {
  studio: Studio;
  servicos: Servico[];
  isDemo: boolean;
  uiStyle?: BookingUiStyle;
  embedded?: boolean;
  step: BookingStep;
  onChangeStep: (nextStep: BookingStep, options?: { replace?: boolean }) => void;
  onStepBack: () => void;
  preselectedServiceId?: string | null;
  onClearPreselection?: () => void;
  onGoToMyBookings: (replace?: boolean) => void;
}

export function PublicBookingTab({
  studio,
  servicos,
  isDemo,
  uiStyle = 'editorial',
  embedded = false,
  step,
  onChangeStep,
  onStepBack,
  preselectedServiceId,
  onClearPreselection,
  onGoToMyBookings,
}: PublicBookingTabProps) {
  const { user, saveUserFcmToken, updateWhatsapp } = useAuth();
  const { subscribeDisponibilidade, criarAgendamento } = useTenant();

  const activeServicos = useMemo(() => servicos.filter((s) => s.ativo), [servicos]);
  const diasAntecedencia = normalizeDiasAntecedencia(studio.diasAntecedencia);
  // Filtra dias fechados em memória (studio.expediente já está carregado): 0 leituras extras
  const dayOptions = useMemo(() => {
    const allDays = getNextDaysBrt(diasAntecedencia);
    const openDays = allDays.filter((d) => studio.expediente[d.weekdayKey]?.ativo);
    return openDays.length > 0 ? openDays : allDays;
  }, [diasAntecedencia, studio.expediente]);

  const monthOptions = useMemo(() => {
    const seen = new Set<string>();
    const months: Array<{ key: string; label: string }> = [];
    for (const day of dayOptions) {
      if (!seen.has(day.monthKey)) {
        seen.add(day.monthKey);
        months.push({ key: day.monthKey, label: day.monthShort });
      }
    }
    return months;
  }, [dayOptions]);

  const initialDraft = useMemo(() => readBookingDraft(studio.id), [studio.id]);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (preselectedServiceId) return [preselectedServiceId];
    return initialDraft?.selectedIds || [];
  });

  useEffect(() => {
    if (preselectedServiceId) {
      setSelectedIds([preselectedServiceId]);
      onChangeStep('datetime', { replace: true });
      onClearPreselection?.();
    }
  }, [preselectedServiceId, onChangeStep, onClearPreselection]);

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    if (
      initialDraft?.selectedDate &&
      dayOptions.some((d) => d.dateStr === initialDraft.selectedDate)
    ) {
      return initialDraft.selectedDate;
    }
    return dayOptions[0]?.dateStr || '';
  });
  const [activeMonth, setActiveMonth] = useState<string>(() => {
    const initialDate =
      initialDraft?.selectedDate &&
      dayOptions.some((d) => d.dateStr === initialDraft.selectedDate)
        ? initialDraft.selectedDate
        : dayOptions[0]?.dateStr || '';
    return initialDate ? initialDate.slice(0, 7) : dayOptions[0]?.monthKey || '';
  });
  const [selectedTime, setSelectedTime] = useState<string>(() => initialDraft?.selectedTime || '');
  const [disponibilidade, setDisponibilidade] = useState<DisponibilidadeDia | null>(null);
  const [loadingSlots, setLoadingSlots] = useState<boolean>(false);

  // Salva rascunho na sessão para manter a mesma tela e seleções ao recarregar
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const payload: BookingDraft = { selectedIds, selectedDate, selectedTime };
      window.sessionStorage.setItem(getDraftKey(studio.id), JSON.stringify(payload));
    } catch {
      // Ignora se sessionStorage não estiver disponível
    }
  }, [studio.id, selectedIds, selectedDate, selectedTime]);

  const effectiveMonthKey = monthOptions.some((m) => m.key === activeMonth)
    ? activeMonth
    : monthOptions[0]?.key || '';
  const visibleDays = useMemo(() => {
    if (monthOptions.length <= 1) return dayOptions;
    return dayOptions.filter((d) => d.monthKey === effectiveMonthKey);
  }, [dayOptions, monthOptions, effectiveMonthKey]);
  const isBrowsingOtherMonth =
    monthOptions.length > 1 &&
    Boolean(selectedDate) &&
    selectedDate.slice(0, 7) !== effectiveMonthKey;
  const activeMonthLabel =
    monthOptions.find((m) => m.key === effectiveMonthKey)?.label || '';

  // Mantém a data e o mês válidos se a administradora alterar expediente/antecedência
  useEffect(() => {
    if (dayOptions.length === 0) return;
    if (selectedDate && !dayOptions.some((d) => d.dateStr === selectedDate)) {
      setSelectedDate(dayOptions[0].dateStr);
      setActiveMonth(dayOptions[0].monthKey);
      setSelectedTime('');
    } else if (!monthOptions.some((m) => m.key === activeMonth)) {
      setActiveMonth(dayOptions[0].monthKey);
    }
  }, [dayOptions, monthOptions, selectedDate, activeMonth]);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [serviceSearch, setServiceSearch] = useState('');
  const [whatsappInput, setWhatsappInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [pushStatus, setPushStatus] = useState<'idle' | 'loading' | 'enabled' | 'error'>('idle');
  const [pushMessage, setPushMessage] = useState<string | null>(null);

  const selectedServicos = useMemo(
    () => activeServicos.filter((s) => selectedIds.includes(s.id)),
    [activeServicos, selectedIds]
  );

  const visibleServicos = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    if (!q || uiStyle !== 'timeline') return activeServicos;
    return activeServicos.filter((s) => s.nome.toLowerCase().includes(q));
  }, [activeServicos, serviceSearch, uiStyle]);

  // Se recarregar ou abrir link direto em uma etapa avançada sem dados salvos, ajusta de forma segura
  useEffect(() => {
    if (activeServicos.length === 0) return;
    if (step === 'success' && (selectedServicos.length === 0 || !selectedTime)) {
      onGoToMyBookings(true);
      return;
    }
    if ((step === 'datetime' || step === 'confirm') && selectedServicos.length === 0) {
      onChangeStep('services', { replace: true });
      return;
    }
    if (step === 'confirm' && !selectedTime) {
      onChangeStep('datetime', { replace: true });
    }
  }, [activeServicos.length, step, selectedServicos.length, selectedTime, onChangeStep, onGoToMyBookings]);

  const totalDuracao = useMemo(
    () => selectedServicos.reduce((acc, s) => acc + s.duracaoMinutos, 0),
    [selectedServicos]
  );

  const totalValor = useMemo(
    () => selectedServicos.reduce((acc, s) => acc + s.preco, 0),
    [selectedServicos]
  );

  // Listener econômico: apenas 1 documento diário, encerrado ao trocar de data
  useEffect(() => {
    if (step !== 'datetime' && step !== 'confirm') return;
    if (!selectedDate) return;

    setLoadingSlots(true);
    const unsub = subscribeDisponibilidade(selectedDate, (disp) => {
      setDisponibilidade(disp);
      setLoadingSlots(false);
    });

    return () => {
      unsub();
    };
  }, [step, selectedDate, subscribeDisponibilidade]);

  const availableSlots = useMemo(() => {
    if (!selectedDate || totalDuracao <= 0) return [];
    return calcularHorariosDisponiveis({
      dateStr: selectedDate,
      expediente: studio.expediente,
      intervaloGradeMinutos: studio.intervaloGradeMinutos || 30,
      duracaoTotalMinutos: totalDuracao,
      disponibilidade,
    });
  }, [selectedDate, totalDuracao, studio.expediente, studio.intervaloGradeMinutos, disponibilidade]);

  // Se o slot selecionado sumir ao vivo (concorrência), limpa a seleção
  useEffect(() => {
    if (selectedTime && availableSlots.length > 0 && !availableSlots.includes(selectedTime)) {
      setSelectedTime('');
    }
  }, [availableSlots, selectedTime]);

  const toggleService = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const finalizeBooking = async (authProfile: UsuarioProfile) => {
    setSubmitError(null);
    const phoneDigits = normalizeWhatsappDigits(
      authProfile.whatsapp || whatsappInput
    );

    if (phoneDigits.length < 10) {
      setSubmitError('Informe um WhatsApp válido com DDD antes de confirmar.');
      return;
    }

    if (!authProfile.whatsapp && phoneDigits.length >= 10) {
      await updateWhatsapp(phoneDigits);
    }

    setSubmitting(true);
    try {
      await criarAgendamento({
        data: selectedDate,
        horaInicio: selectedTime,
        servicoIds: selectedIds,
        clienteNome: authProfile.nome,
        clienteWhatsapp: phoneDigits,
        origem: 'app_cliente',
        clienteUid: authProfile.uid,
      });
      onChangeStep('success', { replace: true });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Ops, esse horário acabou de ser reservado! Escolha outro abaixo.';
      setSubmitError(msg);
      setSelectedTime('');
      onChangeStep('datetime', { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmClick = async () => {
    setSubmitError(null);
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    await finalizeBooking(user);
  };

  const handleEnablePush = async () => {
    if (isDemo) {
      setPushStatus('enabled');
      setPushMessage('Lembretes simulados ativados no modo demonstração.');
      return;
    }

    setPushStatus('loading');
    setPushMessage(null);
    const { token, error } = await requestFcmToken();
    if (!token) {
      setPushStatus('error');
      setPushMessage(error || 'Não foi possível ativar as notificações.');
      return;
    }
    await saveUserFcmToken(token);
    setPushStatus('enabled');
    setPushMessage('Lembretes ativados! Você será avisada no dia e 30 min antes.');
  };

  if (step === 'success') {
    const horaFim = minutesToTime(timeToMinutes(selectedTime) + totalDuracao);
    return (
      <div className="space-y-5 pb-10">
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-xs">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: 'var(--studio-secondary)',
              color: 'var(--studio-primary)',
            }}
          >
            <CalendarCheck className="h-7 w-7" />
          </div>

          <h2 className="mt-4 text-xl font-bold text-zinc-900">
            Horário confirmado!
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            Seu atendimento no <strong>{studio.nome}</strong> está reservado.
          </p>

          <div className="mt-5 rounded-2xl bg-zinc-50 p-4 text-left text-sm">
            <p className="font-semibold capitalize text-zinc-900">
              {formatDatePtLong(selectedDate)}
            </p>
            <p className="tabular-nums mt-0.5 text-zinc-700">
              Das {selectedTime} às {horaFim} ({formatDurationPt(totalDuracao)})
            </p>
            <div className="mt-3 border-t border-zinc-200 pt-3">
              {selectedServicos.map((s) => (
                <div key={s.id} className="flex justify-between py-0.5 text-zinc-700">
                  <span>{s.nome}</span>
                  <span className="tabular-nums font-medium">{formatCurrencyBRL(s.preco)}</span>
                </div>
              ))}
              <div className="mt-2 flex justify-between border-t border-zinc-200 pt-2 font-bold text-zinc-900">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrencyBRL(totalValor)}</span>
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              onClick={handleEnablePush}
              disabled={pushStatus === 'loading' || pushStatus === 'enabled'}
              className="transition-surface flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-semibold disabled:opacity-75"
              style={{
                backgroundColor: 'var(--studio-primary)',
                color: 'var(--studio-primary-fg)',
              }}
            >
              {pushStatus === 'loading' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Bell className="h-4 w-4" />
              )}
              {pushStatus === 'enabled'
                ? 'Notificações de lembrete ativadas'
                : 'Ativar notificações de lembrete'}
            </button>

            {pushMessage && (
              <p
                className={`rounded-xl px-3 py-2 text-xs ${
                  pushStatus === 'error'
                    ? 'bg-amber-50 text-amber-800'
                    : 'bg-emerald-50 text-emerald-800'
                }`}
              >
                {pushMessage}
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                try {
                  window.sessionStorage.removeItem(getDraftKey(studio.id));
                } catch {
                  // Ignora erro de storage
                }
                onGoToMyBookings(true);
              }}
              className="w-full rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
            >
              Ver meus agendamentos
            </button>
          </div>
        </div>

        <PwaInstallBanner studioName={studio.nome} mode="public" />
      </div>
    );
  }

  return (
    <div className={embedded ? 'space-y-4 pb-4' : 'space-y-5 pb-28'}>
      {/* Barra de progresso para opções Editorial e Linha do Tempo */}
      {uiStyle !== 'atual' && (
        <div className="flex items-center gap-2">
          {(
            [
              ['services', '1. Serviços'],
              ['datetime', '2. Data & Hora'],
              ['confirm', '3. Confirmar'],
            ] as const
          ).map(([key, label], idx) => {
            const order = { services: 0, datetime: 1, confirm: 2, success: 3 };
            const active = order[step] >= idx;
            return (
              <div key={key} className="flex-1">
                <div
                  className="h-1 rounded-full transition-surface"
                  style={{
                    backgroundColor: active ? 'var(--studio-primary)' : '#e4e4e7',
                  }}
                />
                <p
                  className={`mt-1 text-[10px] font-semibold ${
                    active ? 'text-zinc-900' : 'text-zinc-400'
                  }`}
                >
                  {label}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Cabeçalho contextual do passo */}
      <div className="flex items-center justify-between">
        <div>
          <h2
            className={
              uiStyle === 'editorial'
                ? 'font-editorial text-[28px] font-semibold leading-tight'
                : 'text-lg font-bold text-zinc-900'
            }
            style={uiStyle === 'editorial' ? { color: 'var(--studio-primary)' } : undefined}
          >
            {step === 'services' && 'Escolha os serviços'}
            {step === 'datetime' && 'Escolha data e horário'}
            {step === 'confirm' && 'Revise seu agendamento'}
          </h2>
          <p className="text-sm text-zinc-500">
            {step === 'services' && 'Selecione um ou mais procedimentos para ver os horários livres.'}
            {step === 'datetime' && `Duração total: ${formatDurationPt(totalDuracao)}`}
            {step === 'confirm' && 'Confira os detalhes antes de confirmar.'}
          </p>
        </div>

        {step !== 'services' && (
          <button
            type="button"
            onClick={() => {
              setSubmitError(null);
              onStepBack();
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar
          </button>
        )}
      </div>

      {submitError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {submitError}
        </div>
      )}

      {/* Passo 1: Seleção de serviços */}
      {step === 'services' && (
        <div className="space-y-2.5">
          {uiStyle === 'timeline' && (
            <div className="relative mb-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={serviceSearch}
                onChange={(e) => setServiceSearch(e.target.value)}
                placeholder="Filtrar procedimentos..."
                className="w-full rounded-2xl border border-zinc-200 bg-white py-2.5 pr-4 pl-10 text-sm outline-none focus:border-zinc-900"
              />
            </div>
          )}

          {visibleServicos.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-center text-sm text-zinc-500">
              {serviceSearch.trim()
                ? `Nenhum serviço encontrado para “${serviceSearch}”.`
                : 'Nenhum serviço ativo disponível no momento.'}
            </div>
          ) : (
            visibleServicos.map((srv) => {
              const selected = selectedIds.includes(srv.id);
              return (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => toggleService(srv.id)}
                  className={`transition-surface flex w-full items-center justify-between gap-4 border bg-white p-4 text-left active:scale-[0.995] ${
                    uiStyle === 'editorial' ? 'bio-card-shadow rounded-[24px]' : 'rounded-2xl'
                  }`}
                  style={{
                    borderColor: selected ? 'var(--studio-primary)' : '#e4e4e7',
                    backgroundColor: selected ? 'var(--studio-secondary)' : '#ffffff',
                  }}
                >
                  <div className="min-w-0">
                    <p
                      className={
                        uiStyle === 'editorial'
                          ? 'font-editorial text-[21px] font-semibold leading-tight text-zinc-900'
                          : 'text-sm font-semibold text-zinc-900'
                      }
                    >
                      {srv.nome}
                    </p>
                    {srv.descricao && (
                      <p className="mt-0.5 text-xs text-zinc-500">{srv.descricao}</p>
                    )}
                    <p className="mt-1 flex items-center gap-3 text-xs text-zinc-600">
                      <span className="tabular-nums font-semibold text-zinc-900">
                        {formatCurrencyBRL(srv.preco)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDurationPt(srv.duracaoMinutos)}
                      </span>
                    </p>
                  </div>

                  <div
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border"
                    style={{
                      borderColor: selected ? 'var(--studio-primary)' : '#d4d4d8',
                      backgroundColor: selected ? 'var(--studio-primary)' : '#ffffff',
                      color: selected ? 'var(--studio-primary-fg)' : 'transparent',
                    }}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* Passo 2: Data + Grade de horários ao vivo */}
      {step === 'datetime' && uiStyle === 'editorial' && (
        <EditorialDateTimePicker
          dayOptions={dayOptions}
          monthOptions={monthOptions}
          effectiveMonthKey={effectiveMonthKey}
          onChangeMonth={setActiveMonth}
          selectedDate={selectedDate}
          onSelectDate={(dateStr, monthKey) => {
            setSelectedDate(dateStr);
            setActiveMonth(monthKey);
            setSelectedTime('');
          }}
          selectedTime={selectedTime}
          onSelectTime={setSelectedTime}
          availableSlots={availableSlots}
          disponibilidade={disponibilidade}
          loadingSlots={loadingSlots}
          totalDuracao={totalDuracao}
        />
      )}

      {step === 'datetime' && uiStyle === 'timeline' && (
        <TimelineDateTimePicker
          dayOptions={dayOptions}
          selectedDate={selectedDate}
          onSelectDate={(dateStr, monthKey) => {
            setSelectedDate(dateStr);
            setActiveMonth(monthKey);
            setSelectedTime('');
          }}
          selectedTime={selectedTime}
          onSelectTime={setSelectedTime}
          expediente={studio.expediente}
          intervaloGradeMinutos={studio.intervaloGradeMinutos || 30}
          totalDuracao={totalDuracao}
          disponibilidade={disponibilidade}
          availableSlots={availableSlots}
          loadingSlots={loadingSlots}
        />
      )}

      {step === 'datetime' && uiStyle === 'atual' && (
        <div className="space-y-4">
          {monthOptions.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              {monthOptions.map((month) => {
                const isActiveMonth =
                  month.key === (monthOptions.some((m) => m.key === activeMonth) ? activeMonth : monthOptions[0]?.key);
                return (
                  <button
                    key={month.key}
                    type="button"
                    onClick={() => setActiveMonth(month.key)}
                    className="transition-surface rounded-full border px-3.5 py-1.5 text-xs font-semibold"
                    style={{
                      borderColor: isActiveMonth ? 'var(--studio-primary)' : '#e4e4e7',
                      backgroundColor: isActiveMonth ? 'var(--studio-secondary)' : '#ffffff',
                      color: isActiveMonth ? 'var(--studio-primary)' : '#52525b',
                    }}
                  >
                    {month.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {visibleDays.map((day) => {
              const active = day.dateStr === selectedDate;
              return (
                <button
                  key={day.dateStr}
                  type="button"
                  onClick={() => {
                    setSelectedDate(day.dateStr);
                    setActiveMonth(day.monthKey);
                    setSelectedTime('');
                  }}
                  className="transition-surface flex min-w-[68px] shrink-0 flex-col items-center rounded-2xl border px-3 py-2.5 text-center"
                  style={{
                    borderColor: active ? 'var(--studio-primary)' : '#e4e4e7',
                    backgroundColor: active ? 'var(--studio-primary)' : '#ffffff',
                    color: active ? 'var(--studio-primary-fg)' : '#18181b',
                  }}
                >
                  <span className="text-xs opacity-80">
                    {day.isToday ? 'Hoje' : day.weekdayShort}
                  </span>
                  <span className="tabular-nums mt-0.5 text-lg font-bold leading-none">
                    {day.dayNumber}
                  </span>
                  <span className="mt-1 text-xs opacity-80">{day.monthShort}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-4">
            <p className="mb-3 text-sm font-semibold capitalize text-zinc-900">
              {isBrowsingOtherMonth
                ? `Escolha um dia em ${activeMonthLabel}`
                : selectedDate
                  ? formatDatePtLong(selectedDate)
                  : 'Escolha uma data acima'}
            </p>

            {isBrowsingOtherMonth ? (
              <div className="rounded-2xl bg-zinc-50 p-5 text-center text-sm text-zinc-600">
                Toque em um dia acima para carregar os horários livres.
              </div>
            ) : loadingSlots ? (
              <div className="flex items-center justify-center py-8 text-sm text-zinc-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Carregando horários livres...
              </div>
            ) : disponibilidade?.diaBloqueado ? (
              <div className="rounded-2xl bg-zinc-50 p-5 text-center text-sm text-zinc-600">
                <p className="font-semibold text-zinc-900">Agenda fechada nesta data</p>
                {disponibilidade.motivoBloqueio && (
                  <p className="mt-1 text-xs text-zinc-500">{disponibilidade.motivoBloqueio}</p>
                )}
              </div>
            ) : availableSlots.length === 0 ? (
              <div className="rounded-2xl bg-zinc-50 p-5 text-center text-sm text-zinc-600">
                Não há horários livres para {formatDurationPt(totalDuracao)} nesta data. Tente outro dia acima.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {availableSlots.map((slot) => {
                  const isPicked = slot === selectedTime;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setSelectedTime(slot)}
                      className="transition-surface tabular-nums rounded-xl border py-3 text-sm font-semibold"
                      style={{
                        borderColor: isPicked ? 'var(--studio-primary)' : '#e4e4e7',
                        backgroundColor: isPicked ? 'var(--studio-primary)' : '#ffffff',
                        color: isPicked ? 'var(--studio-primary-fg)' : '#18181b',
                      }}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Passo 3: Revisão final */}
      {step === 'confirm' && (
        <div className="space-y-4">
          <div
            className={`space-y-4 border bg-white p-5 ${
              uiStyle === 'editorial'
                ? 'bio-card-shadow rounded-[28px] border-white/95'
                : 'rounded-3xl border-zinc-200'
            }`}
          >
            <div>
              <p className="text-xs font-medium text-zinc-500">Data e horário</p>
              <p
                className={
                  uiStyle === 'editorial'
                    ? 'font-editorial mt-0.5 text-2xl font-semibold capitalize text-zinc-900'
                    : 'mt-0.5 text-base font-bold capitalize text-zinc-900'
                }
              >
                {formatDatePtLong(selectedDate)}
              </p>
              {uiStyle === 'timeline' ? (
                <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-zinc-800">
                  <span className="tabular-nums rounded-lg bg-zinc-100 px-2 py-1">{selectedTime}</span>
                  <span className="h-px flex-1 border-t border-dashed border-zinc-300" />
                  <span className="text-[11px] text-zinc-500">{formatDurationPt(totalDuracao)}</span>
                  <span className="h-px flex-1 border-t border-dashed border-zinc-300" />
                  <span className="tabular-nums rounded-lg bg-zinc-100 px-2 py-1">
                    {minutesToTime(timeToMinutes(selectedTime) + totalDuracao)}
                  </span>
                </div>
              ) : (
                <p className="tabular-nums text-sm text-zinc-700">
                  {selectedTime} às {minutesToTime(timeToMinutes(selectedTime) + totalDuracao)} (
                  {formatDurationPt(totalDuracao)})
                </p>
              )}
            </div>

            <div className="border-t border-zinc-100 pt-3">
              <p className="mb-2 text-xs font-medium text-zinc-500">Procedimentos</p>
              <ul className="space-y-1.5 text-sm">
                {selectedServicos.map((s) => (
                  <li key={s.id} className="flex justify-between text-zinc-800">
                    <span>{s.nome}</span>
                    <span className="tabular-nums font-medium">{formatCurrencyBRL(s.preco)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex justify-between border-t border-zinc-100 pt-3 text-base font-bold text-zinc-900">
                <span>Total estimado</span>
                <span className="tabular-nums">{formatCurrencyBRL(totalValor)}</span>
              </div>
            </div>

            {user && !user.whatsapp && (
              <div className="border-t border-zinc-100 pt-3">
                <label className="block text-xs font-semibold text-zinc-700">
                  Seu WhatsApp com DDD
                </label>
                <input
                  type="tel"
                  value={whatsappInput}
                  onChange={(e) => setWhatsappInput(formatWhatsappMask(e.target.value))}
                  placeholder="(11) 99999-9999"
                  className="mt-1.5 w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
                />
              </div>
            )}

            {user && (
              <div className="rounded-2xl bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600">
                Agendando como <strong className="text-zinc-900">{user.nome}</strong>
              </div>
            )}

            {studio.regras && studio.regras.length > 0 && (
              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs text-amber-950">
                <p className="font-semibold">Informações importantes antes de confirmar</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-amber-900">
                  {studio.regras.map((regra, idx) => (
                    <li key={idx}>{regra}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Barra fixa inferior de ação */}
      {selectedServicos.length > 0 && (
        <div
          className={
            embedded
              ? 'sticky bottom-0 z-20 -mx-2 rounded-2xl border border-zinc-200 bg-white/95 px-3.5 py-2.5 shadow-sm backdrop-blur-xs'
              : 'fixed inset-x-0 bottom-[64px] z-30 border-t border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur-xs'
          }
        >
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="tabular-nums text-sm font-bold text-zinc-900">
                {formatCurrencyBRL(totalValor)}
              </p>
              <p className="truncate text-xs text-zinc-500">
                {selectedServicos.length}{' '}
                {selectedServicos.length === 1 ? 'serviço' : 'serviços'} ·{' '}
                {formatDurationPt(totalDuracao)}
              </p>
            </div>

            {step === 'services' && (
              <button
                type="button"
                onClick={() => onChangeStep('datetime')}
                className="transition-surface shrink-0 rounded-2xl px-5 py-3 text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--studio-primary)',
                  color: 'var(--studio-primary-fg)',
                }}
              >
                Escolher horário
              </button>
            )}

            {step === 'datetime' && (
              <button
                type="button"
                disabled={!selectedTime || isBrowsingOtherMonth}
                onClick={() => onChangeStep('confirm')}
                className="transition-surface shrink-0 rounded-2xl px-5 py-3 text-sm font-semibold disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--studio-primary)',
                  color: 'var(--studio-primary-fg)',
                }}
              >
                Continuar
              </button>
            )}

            {step === 'confirm' && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmClick}
                className="transition-surface inline-flex shrink-0 items-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--studio-primary)',
                  color: 'var(--studio-primary-fg)',
                }}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Confirmar Agendamento
              </button>
            )}
          </div>
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        isDemo={isDemo}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={async (profile) => {
          setAuthModalOpen(false);
          await finalizeBooking(profile);
        }}
      />
    </div>
  );
}
