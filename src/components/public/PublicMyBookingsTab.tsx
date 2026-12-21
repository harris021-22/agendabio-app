import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, CalendarX, CheckCircle2, Loader2, LogIn, LogOut, MessageCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTenant } from '../../context/TenantContext';
import { formatCurrencyBRL, formatDatePtShort } from '../../lib/formatters';
import { podeClienteAlterarAgendamento } from '../../lib/slots';
import { AuthModal } from './AuthModal';
import { ClientRescheduleModal } from './ClientRescheduleModal';
import { PwaInstallBanner } from '../PwaInstallBanner';
import { PushNotificationBanner } from '../PushNotificationBanner';
import type { Agendamento, Servico, Studio } from '../../types/domain';

interface PublicMyBookingsTabProps {
  studio: Studio;
  servicos: Servico[];
  isDemo: boolean;
  onBookNew: () => void;
}

function getStatusLabel(status: Agendamento['status']): { text: string; className: string } {
  switch (status) {
    case 'confirmado':
      return { text: 'Confirmado', className: 'bg-emerald-50 text-emerald-700' };
    case 'concluido':
      return { text: 'Concluído', className: 'bg-zinc-100 text-zinc-700' };
    case 'cancelado_admin':
      return { text: 'Desmarcado pelo estúdio', className: 'bg-red-50 text-red-700' };
    case 'cancelado_cliente':
      return { text: 'Cancelado por você', className: 'bg-zinc-100 text-zinc-500' };
  }
}

export function PublicMyBookingsTab({
  studio,
  servicos,
  isDemo,
  onBookNew,
}: PublicMyBookingsTabProps) {
  const { user, logout } = useAuth();
  const { loadMeusAgendamentos, cancelarAgendamento } = useTenant();

  const [items, setItems] = useState<Agendamento[]>([]);
  const [loading, setLoading] = useState(false);
  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<Agendamento | null>(null);
  const [rescheduleSuccessMsg, setRescheduleSuccessMsg] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const refreshList = useCallback(async () => {
    if (!user) {
      setItems([]);
      return;
    }
    setLoading(true);
    try {
      const list = await loadMeusAgendamentos(user.uid);
      setItems(list);
    } finally {
      setLoading(false);
    }
  }, [user, loadMeusAgendamentos]);

  useEffect(() => {
    refreshList();
  }, [refreshList]);

  const handleCancel = async (agendamentoId: string) => {
    setCancelingId(agendamentoId);
    setCancelError(null);
    try {
      await cancelarAgendamento({
        agendamentoId,
        canceledByAdmin: false,
      });
      setConfirmCancelId(null);
      await refreshList();
    } catch (err) {
      setCancelError(
        err instanceof Error ? err.message : 'Não foi possível desmarcar este horário agora.'
      );
    } finally {
      setCancelingId(null);
    }
  };

  if (!user) {
    return (
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-xs">
        <h2 className="text-lg font-bold text-zinc-900">Meus agendamentos</h2>
        <p className="mt-2 text-sm text-zinc-600">
          Entre com sua conta para visualizar ou desmarcar seus horários no {studio.nome}.
        </p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="mt-5 inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold"
          style={{
            backgroundColor: 'var(--studio-primary)',
            color: 'var(--studio-primary-fg)',
          }}
        >
          <LogIn className="h-4 w-4" />
          Entrar na minha conta
        </button>

        <AuthModal
          open={authModalOpen}
          isDemo={isDemo}
          subtitle="Acesse sua conta para consultar seus horários neste estúdio."
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={() => setAuthModalOpen(false)}
        />
      </div>
    );
  }

  const nowMs = Date.now();
  const whatsappLink = studio.linksBio.find((l) => l.tipo === 'whatsapp')?.url;

  return (
    <div className="space-y-4 pb-10">
      <div className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-zinc-900">{user.nome}</p>
          <p className="truncate text-xs text-zinc-500">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sair
        </button>
      </div>

      <div className="space-y-2.5">
        <PwaInstallBanner studioName={studio.nome} mode="public" compact />
        <PushNotificationBanner studio={studio} mode="public" isDemo={isDemo} compact />
      </div>

      {rescheduleSuccessMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          Horário alterado com sucesso!
        </div>
      )}

      {cancelError && (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {cancelError}
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-10 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Buscando seus horários...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 text-center">
          <CalendarX className="mx-auto h-8 w-8 text-zinc-400" />
          <p className="mt-3 text-sm font-semibold text-zinc-900">
            Nenhum agendamento neste estúdio
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Seus horários marcados no {studio.nome} aparecerão aqui.
          </p>
          <button
            type="button"
            onClick={onBookNew}
            className="mt-4 rounded-2xl px-5 py-2.5 text-sm font-semibold"
            style={{
              backgroundColor: 'var(--studio-primary)',
              color: 'var(--studio-primary-fg)',
            }}
          >
            Agendar agora
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((ag) => {
            const statusInfo = getStatusLabel(ag.status);
            const isFutureConfirmed = ag.status === 'confirmado' && ag.timestampInicioMs > nowMs;
            const alterCheck = podeClienteAlterarAgendamento(
              ag.timestampInicioMs,
              studio.horasAntecedenciaAlteracao,
              nowMs
            );

            return (
              <div
                key={ag.id}
                className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="tabular-nums text-sm font-bold text-zinc-900">
                      {formatDatePtShort(ag.data)} · {ag.horaInicio} às {ag.horaFim}
                    </p>
                    <p className="mt-1 text-sm text-zinc-700">
                      {ag.servicos.map((s) => s.nome).join(' + ')}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold ${statusInfo.className}`}
                  >
                    {statusInfo.text}
                  </span>
                </div>

                {ag.motivoCancelamento && (
                  <p className="mt-2 rounded-xl bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
                    Motivo: {ag.motivoCancelamento}
                  </p>
                )}

                {ag.status === 'confirmado' && ag.motivoAlteracao && (
                  <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Aviso do estúdio: {ag.motivoAlteracao}
                  </p>
                )}

                <div className="mt-3 space-y-2.5 border-t border-zinc-100 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="tabular-nums text-sm font-semibold text-zinc-900">
                      {formatCurrencyBRL(ag.valorTotal)}
                    </span>

                    {isFutureConfirmed && alterCheck.permitido && (
                      confirmCancelId === ag.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmCancelId(null);
                              setCancelError(null);
                            }}
                            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
                          >
                            Manter
                          </button>
                          <button
                            type="button"
                            disabled={cancelingId === ag.id}
                            onClick={() => handleCancel(ag.id)}
                            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                          >
                            {cancelingId === ag.id ? 'Desmarcando...' : 'Confirmar desmarcação'}
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleSuccessMsg(false);
                              setCancelError(null);
                              setRescheduleTarget(ag);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                          >
                            <CalendarClock className="h-3.5 w-3.5" />
                            Alterar horário
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCancelError(null);
                              setConfirmCancelId(ag.id);
                            }}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            Desmarcar horário
                          </button>
                        </div>
                      )
                    )}
                  </div>

                  {isFutureConfirmed && alterCheck.permitido && alterCheck.horasMinimas > 0 && (
                    <p className="text-[11px] text-zinc-500">
                      Alterações ou cancelamentos liberados até {alterCheck.horasMinimas}h antes do horário.
                    </p>
                  )}

                  {isFutureConfirmed && !alterCheck.permitido && (
                    <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                      <p className="text-xs text-zinc-600">
                        O prazo para alterar ou cancelar pelo aplicativo ({alterCheck.horasMinimas}h antes) já encerrou. Para ajustar este horário, fale com o estúdio pelo WhatsApp.
                      </p>
                      {whatsappLink && (
                        <a
                          href={whatsappLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Falar no WhatsApp
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ClientRescheduleModal
        agendamento={rescheduleTarget}
        studio={studio}
        servicos={servicos}
        onClose={() => setRescheduleTarget(null)}
        onSuccess={async () => {
          setRescheduleSuccessMsg(true);
          await refreshList();
        }}
      />
    </div>
  );
}
