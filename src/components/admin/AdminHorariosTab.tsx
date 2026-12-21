import { useEffect, useState } from 'react';
import { CalendarOff, Loader2, Plus, Trash2 } from 'lucide-react';
import { useTenant } from '../../context/TenantContext';
import {
  addDaysBrtISO,
  DIAS_ANTECEDENCIA_OPTIONS,
  formatDatePtShort,
  formatHorasAntecedenciaLabel,
  getTodayBrtISO,
  HORAS_ANTECEDENCIA_ALTERACAO_OPTIONS,
  normalizeDiasAntecedencia,
  normalizeHorasAntecedenciaAlteracao,
} from '../../lib/slots';
import type { DiaSemanaKey, DisponibilidadeDia, Expediente, Studio } from '../../types/domain';

interface AdminHorariosTabProps {
  studio: Studio;
}

const WEEKDAYS: Array<{ key: DiaSemanaKey; label: string }> = [
  { key: '1', label: 'Segunda-feira' },
  { key: '2', label: 'Terça-feira' },
  { key: '3', label: 'Quarta-feira' },
  { key: '4', label: 'Quinta-feira' },
  { key: '5', label: 'Sexta-feira' },
  { key: '6', label: 'Sábado' },
  { key: '0', label: 'Domingo' },
];

export function AdminHorariosTab({ studio }: AdminHorariosTabProps) {
  const { subscribeDisponibilidade, bloquearHorario, atualizarStudio } = useTenant();

  const [blockDate, setBlockDate] = useState(getTodayBrtISO());
  const [disp, setDisp] = useState<DisponibilidadeDia>({
    diaBloqueado: false,
    bloqueios: [],
    ocupados: [],
  });
  const [motivoDia, setMotivoDia] = useState('');
  const [faixaInicio, setFaixaInicio] = useState('14:00');
  const [faixaFim, setFaixaFim] = useState('16:00');
  const [faixaMotivo, setFaixaMotivo] = useState('');
  const [busyBlock, setBusyBlock] = useState(false);

  const [expediente, setExpediente] = useState<Expediente>(studio.expediente);
  const [intervalo, setIntervalo] = useState<number>(studio.intervaloGradeMinutos || 30);
  const [diasAntecedencia, setDiasAntecedencia] = useState<number>(() =>
    normalizeDiasAntecedencia(studio.diasAntecedencia)
  );
  const [horasAntecedenciaAlteracao, setHorasAntecedenciaAlteracao] = useState<number>(() =>
    normalizeHorasAntecedenciaAlteracao(studio.horasAntecedenciaAlteracao)
  );
  const [savingRules, setSavingRules] = useState(false);
  const [rulesSavedMsg, setRulesSavedMsg] = useState(false);
  const [savingExp, setSavingExp] = useState(false);
  const [expSavedMsg, setExpSavedMsg] = useState(false);

  useEffect(() => {
    setExpediente(studio.expediente);
    setIntervalo(studio.intervaloGradeMinutos || 30);
    setDiasAntecedencia(normalizeDiasAntecedencia(studio.diasAntecedencia));
    setHorasAntecedenciaAlteracao(
      normalizeHorasAntecedenciaAlteracao(studio.horasAntecedenciaAlteracao)
    );
  }, [
    studio.expediente,
    studio.intervaloGradeMinutos,
    studio.diasAntecedencia,
    studio.horasAntecedenciaAlteracao,
  ]);

  useEffect(() => {
    const unsub = subscribeDisponibilidade(blockDate, (data) => {
      setDisp(data);
      setMotivoDia(data.motivoBloqueio || '');
    });
    return () => unsub();
  }, [blockDate, subscribeDisponibilidade]);

  const handleToggleDia = async () => {
    setBusyBlock(true);
    try {
      await bloquearHorario({
        data: blockDate,
        acao: 'toggle_dia',
        diaBloqueado: !disp.diaBloqueado,
        motivoBloqueio: !disp.diaBloqueado ? motivoDia.trim() || 'Dia de folga' : '',
      });
    } finally {
      setBusyBlock(false);
    }
  };

  const handleAddFaixa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!faixaInicio || !faixaFim || faixaFim <= faixaInicio) return;
    setBusyBlock(true);
    try {
      await bloquearHorario({
        data: blockDate,
        acao: 'adicionar_faixa',
        inicio: faixaInicio,
        fim: faixaFim,
        motivo: faixaMotivo.trim() || undefined,
      });
      setFaixaMotivo('');
    } finally {
      setBusyBlock(false);
    }
  };

  const handleSaveRules = async () => {
    setSavingRules(true);
    setRulesSavedMsg(false);
    try {
      await atualizarStudio({
        diasAntecedencia,
        horasAntecedenciaAlteracao,
      });
      setRulesSavedMsg(true);
    } finally {
      setSavingRules(false);
    }
  };

  const handleSaveExpediente = async () => {
    setSavingExp(true);
    setExpSavedMsg(false);
    try {
      await atualizarStudio({
        expediente,
        intervaloGradeMinutos: intervalo,
        diasAntecedencia,
        horasAntecedenciaAlteracao,
      });
      setExpSavedMsg(true);
    } finally {
      setSavingExp(false);
    }
  };

  return (
    <div className="space-y-6 pb-24">
      {/* Bloqueios rápidos de folga ou faixa horária */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-zinc-900">Bloqueios e folgas</h2>
          <p className="text-xs text-zinc-500">
            Feche um dia inteiro ou bloqueie uma faixa específica de horários.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700">Data</label>
            <input
              type="date"
              value={blockDate}
              onChange={(e) => setBlockDate(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700">
              Motivo do dia fechado (opcional)
            </label>
            <input
              type="text"
              value={motivoDia}
              onChange={(e) => setMotivoDia(e.target.value)}
              placeholder="Ex: Feriado / Curso"
              className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={busyBlock}
          onClick={handleToggleDia}
          className={`flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold ${
            disp.diaBloqueado
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <CalendarOff className="h-4 w-4" />
          {disp.diaBloqueado ? 'Reabrir dia para agendamentos' : 'Bloquear dia inteiro'}
        </button>

        <form onSubmit={handleAddFaixa} className="border-t border-zinc-100 pt-4 space-y-3">
          <p className="text-xs font-semibold text-zinc-700">
            Bloquear faixa de horário específica
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <input
              type="time"
              value={faixaInicio}
              onChange={(e) => setFaixaInicio(e.target.value)}
              className="rounded-xl border border-zinc-300 px-3 py-2 text-sm"
            />
            <input
              type="time"
              value={faixaFim}
              onChange={(e) => setFaixaFim(e.target.value)}
              className="rounded-xl border border-zinc-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={faixaMotivo}
              onChange={(e) => setFaixaMotivo(e.target.value)}
              placeholder="Motivo (opcional)"
              className="col-span-2 rounded-xl border border-zinc-300 px-3 py-2 text-sm sm:col-span-1"
            />
          </div>
          <button
            type="submit"
            disabled={busyBlock}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar bloqueio de faixa
          </button>
        </form>

        {disp.bloqueios.length > 0 && (
          <div className="space-y-2 border-t border-zinc-100 pt-3">
            {disp.bloqueios.map((blk) => (
              <div
                key={blk.id}
                className="flex items-center justify-between rounded-xl bg-zinc-50 px-3 py-2 text-xs"
              >
                <span className="tabular-nums font-medium text-zinc-800">
                  {blk.inicio} às {blk.fim}
                  {blk.motivo ? ` · ${blk.motivo}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    bloquearHorario({
                      data: blockDate,
                      acao: 'remover_faixa',
                      bloqueioId: blk.id,
                    })
                  }
                  className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Regras da agenda */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-zinc-900">Regras da agenda</h2>
          <p className="text-xs text-zinc-500">
            Configure com quanta antecedência as clientes podem agendar, alterar ou cancelar horários.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <label
              htmlFor="dias-antecedencia"
              className="block text-sm font-semibold text-zinc-900"
            >
              Antecedência da agenda
            </label>
            <p className="mt-0.5 text-xs text-zinc-500">
              Hoje libera agendamentos até{' '}
              <strong className="tabular-nums text-zinc-700">
                {formatDatePtShort(addDaysBrtISO(getTodayBrtISO(), diasAntecedencia - 1))}
              </strong>
              .
            </p>
          </div>
          <select
            id="dias-antecedencia"
            value={diasAntecedencia}
            onChange={(e) => {
              setDiasAntecedencia(Number(e.target.value));
              setRulesSavedMsg(false);
            }}
            className="shrink-0 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-900"
          >
            {DIAS_ANTECEDENCIA_OPTIONS.map((dias) => (
              <option key={dias} value={dias}>
                {dias} dias{dias === 30 ? ' (padrão)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-2.5 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <label
              htmlFor="horas-antecedencia-alteracao"
              className="block text-sm font-semibold text-zinc-900"
            >
              Prazo para cliente alterar ou cancelar
            </label>
            <p className="mt-0.5 text-xs text-zinc-500">
              {horasAntecedenciaAlteracao === 0
                ? 'A cliente pode alterar ou cancelar a qualquer momento antes do horário.'
                : `A cliente só pode alterar ou cancelar até ${horasAntecedenciaAlteracao}h antes do horário. Depois disso, apenas você pelo painel.`}
            </p>
          </div>
          <select
            id="horas-antecedencia-alteracao"
            value={horasAntecedenciaAlteracao}
            onChange={(e) => {
              setHorasAntecedenciaAlteracao(Number(e.target.value));
              setRulesSavedMsg(false);
            }}
            className="shrink-0 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-900"
          >
            {HORAS_ANTECEDENCIA_ALTERACAO_OPTIONS.map((horas) => (
              <option key={horas} value={horas}>
                {formatHorasAntecedenciaLabel(horas)}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={savingRules}
          onClick={handleSaveRules}
          className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold disabled:opacity-60"
          style={{
            backgroundColor: 'var(--studio-primary)',
            color: 'var(--studio-primary-fg)',
          }}
        >
          {savingRules && <Loader2 className="h-4 w-4 animate-spin" />}
          Salvar regras
        </button>

        {rulesSavedMsg && (
          <p className="text-center text-xs font-medium text-emerald-700">
            Regras atualizadas com sucesso.
          </p>
        )}
      </section>

      {/* Expediente padrão semanal */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-zinc-900">Expediente semanal</h2>
            <p className="text-xs text-zinc-500">
              Defina os dias de atendimento, intervalo de almoço e grade.
            </p>
          </div>
          <select
            value={intervalo}
            onChange={(e) => setIntervalo(Number(e.target.value))}
            className="rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium"
          >
            <option value={15}>A cada 15 min</option>
            <option value={30}>A cada 30 min</option>
            <option value={60}>A cada 60 min</option>
          </select>
        </div>

        <div className="space-y-3">
          {WEEKDAYS.map(({ key, label }) => {
            const cfg = expediente[key] || { ativo: false, inicio: '09:00', fim: '18:00' };
            return (
              <div
                key={key}
                className="rounded-2xl border border-zinc-200 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-zinc-900">{label}</span>
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700">
                    <input
                      type="checkbox"
                      checked={cfg.ativo}
                      onChange={(e) =>
                        setExpediente((prev) => ({
                          ...prev,
                          [key]: { ...cfg, ativo: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-zinc-900"
                    />
                    Atende
                  </label>
                </div>

                {cfg.ativo && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <span className="block text-[11px] text-zinc-500">Abre</span>
                      <input
                        type="time"
                        value={cfg.inicio}
                        onChange={(e) =>
                          setExpediente((prev) => ({
                            ...prev,
                            [key]: { ...cfg, inicio: e.target.value },
                          }))
                        }
                        className="mt-0.5 w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] text-zinc-500">Fecha</span>
                      <input
                        type="time"
                        value={cfg.fim}
                        onChange={(e) =>
                          setExpediente((prev) => ({
                            ...prev,
                            [key]: { ...cfg, fim: e.target.value },
                          }))
                        }
                        className="mt-0.5 w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] text-zinc-500">Almoço início</span>
                      <input
                        type="time"
                        value={cfg.almocoInicio || ''}
                        onChange={(e) =>
                          setExpediente((prev) => ({
                            ...prev,
                            [key]: { ...cfg, almocoInicio: e.target.value || undefined },
                          }))
                        }
                        className="mt-0.5 w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] text-zinc-500">Almoço fim</span>
                      <input
                        type="time"
                        value={cfg.almocoFim || ''}
                        onChange={(e) =>
                          setExpediente((prev) => ({
                            ...prev,
                            [key]: { ...cfg, almocoFim: e.target.value || undefined },
                          }))
                        }
                        className="mt-0.5 w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={savingExp}
          onClick={handleSaveExpediente}
          className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold disabled:opacity-60"
          style={{
            backgroundColor: 'var(--studio-primary)',
            color: 'var(--studio-primary-fg)',
          }}
        >
          {savingExp && <Loader2 className="h-4 w-4 animate-spin" />}
          Salvar expediente semanal
        </button>

        {expSavedMsg && (
          <p className="text-center text-xs font-medium text-emerald-700">
            Expediente atualizado com sucesso.
          </p>
        )}
      </section>
    </div>
  );
}
