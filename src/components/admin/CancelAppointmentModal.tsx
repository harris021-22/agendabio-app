import { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type { Agendamento } from '../../types/domain';

interface CancelAppointmentModalProps {
  agendamento: Agendamento | null;
  onClose: () => void;
  onConfirmCancel: (agendamentoId: string, motivo: string) => Promise<void>;
}

export function CancelAppointmentModal({
  agendamento,
  onClose,
  onConfirmCancel,
}: CancelAppointmentModalProps) {
  const [motivo, setMotivo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!agendamento) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onConfirmCancel(agendamento.id, motivo.trim());
      setMotivo('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível desmarcar este horário agora.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-zinc-900">Desmarcar atendimento</h3>
            <p className="mt-1 text-sm text-zinc-600">
              {agendamento.clienteNome} · {agendamento.horaInicio} às {agendamento.horaFim}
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
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Motivo para a cliente (opcional, enviado via notificação Push)
            </label>
            <textarea
              rows={3}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex: Tive um imprevisto, podemos reagendar?"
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
              disabled={busy}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-red-600 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Desmarcar e notificar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
