import { useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Plus,
  XCircle,
} from 'lucide-react';
import { useTenant } from '../../context/TenantContext';
import {
  buildWhatsappChatUrl,
  formatCurrencyBRL,
  formatDatePtLong,
} from '../../lib/formatters';
import { getTodayBrtISO } from '../../lib/slots';
import { CancelAppointmentModal } from './CancelAppointmentModal';
import { ManualBookingModal } from './ManualBookingModal';
import { RescheduleAppointmentModal } from './RescheduleAppointmentModal';
import type { Agendamento, Servico, Studio } from '../../types/domain';

interface AdminAgendaTabProps {
  studio: Studio;
  servicos: Servico[];
}

function StatusBadge({ status }: { status: Agendamento['status'] }) {
  if (status === 'confirmado') {
    return (
      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
        Confirmado
      </span>
    );
  }
  if (status === 'concluido') {
    return (
      <span className="rounded-lg bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-700">
        Concluído
      </span>
    );
  }
  return (
    <span className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
      {status === 'cancelado_admin' ? 'Desmarcado (Admin)' : 'Cancelado pela cliente'}
    </span>
  );
}

export function AdminAgendaTab({ studio, servicos }: AdminAgendaTabProps) {
  const { subscribeAgendaDia, cancelarAgendamento, concluirAgendamento } = useTenant();

  const [selectedDate, setSelectedDate] = useState<string>(getTodayBrtISO());
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([]);
  const [loading, setLoading] = useState(true);
  const [manualOpen, setManualOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Agendamento | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<Agendamento | null>(null);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeAgendaDia(selectedDate, (items) => {
      setAgendamentos(items);
      setLoading(false);
    });
    return () => unsub();
  }, [selectedDate, subscribeAgendaDia]);

  const activeCount = agendamentos.filter((a) => a.status === 'confirmado' || a.status === 'concluido').length;

  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-col gap-3 rounded-3xl border border-zinc-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-zinc-900">Agenda do dia</h2>
          <p className="text-xs capitalize text-zinc-500">
            {formatDatePtLong(selectedDate)} · {activeCount}{' '}
            {activeCount === 1 ? 'atendimento' : 'atendimentos'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
          />
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--studio-primary)',
              color: 'var(--studio-primary-fg)',
            }}
          >
            <Plus className="h-4 w-4" />
            Encaixar cliente
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Carregando agenda...
        </div>
      ) : agendamentos.length === 0 ? (
        <div className="rounded-3xl border border-zinc-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-zinc-900">
            Nenhum agendamento para esta data
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Use "+ Encaixar cliente" para registrar um atendimento manual.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {agendamentos.map((ag) => (
            <article
              key={ag.id}
              className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="tabular-nums text-sm font-bold text-zinc-900">
                    {ag.horaInicio} às {ag.horaFim}
                  </p>
                  <p className="mt-0.5 truncate text-base font-semibold text-zinc-900">
                    {ag.clienteNome}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-600">
                    {ag.servicos.map((s) => s.nome).join(' + ')} ·{' '}
                    <span className="tabular-nums font-semibold text-zinc-900">
                      {formatCurrencyBRL(ag.valorTotal)}
                    </span>
                  </p>
                </div>
                <StatusBadge status={ag.status} />
              </div>

              {ag.motivoCancelamento && (
                <p className="mt-2 rounded-xl bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
                  Motivo: {ag.motivoCancelamento}
                </p>
              )}

              {ag.status === 'confirmado' && ag.motivoAlteracao && (
                <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Última alteração: {ag.motivoAlteracao}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3">
                {ag.clienteWhatsapp && (
                  <a
                    href={buildWhatsappChatUrl(
                      ag.clienteWhatsapp,
                      `Olá ${ag.clienteNome}, aqui é do ${studio.nome}!`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </a>
                )}

                {ag.status === 'confirmado' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setRescheduleTarget(ag)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      Alterar horário
                    </button>

                    <button
                      type="button"
                      onClick={() => concluirAgendamento(ag.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Concluir
                    </button>

                    <button
                      type="button"
                      onClick={() => setCancelTarget(ag)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Desmarcar
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <ManualBookingModal
        open={manualOpen}
        initialDate={selectedDate}
        studio={studio}
        servicos={servicos}
        onClose={() => setManualOpen(false)}
      />

      <RescheduleAppointmentModal
        agendamento={rescheduleTarget}
        studio={studio}
        servicos={servicos}
        onClose={() => setRescheduleTarget(null)}
        onNavigateToDate={setSelectedDate}
      />

      <CancelAppointmentModal
        agendamento={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirmCancel={async (agendamentoId, motivo) => {
          await cancelarAgendamento({
            agendamentoId,
            motivoCancelamento: motivo || undefined,
            canceledByAdmin: true,
          });
        }}
      />
    </div>
  );
}
