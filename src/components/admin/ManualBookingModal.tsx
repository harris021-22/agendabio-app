import { useEffect, useMemo, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { useTenant } from '../../context/TenantContext';
import {
  formatCurrencyBRL,
  formatDurationPt,
  formatWhatsappMask,
  normalizeWhatsappDigits,
} from '../../lib/formatters';
import { calcularHorariosDisponiveis } from '../../lib/slots';
import type { DisponibilidadeDia, Servico, Studio } from '../../types/domain';

interface ManualBookingModalProps {
  open: boolean;
  initialDate: string;
  studio: Studio;
  servicos: Servico[];
  onClose: () => void;
}

export function ManualBookingModal({
  open,
  initialDate,
  studio,
  servicos,
  onClose,
}: ManualBookingModalProps) {
  const { subscribeDisponibilidade, criarAgendamento } = useTenant();

  const [clienteNome, setClienteNome] = useState('');
  const [clienteWhatsapp, setClienteWhatsapp] = useState('');
  const [data, setData] = useState(initialDate);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [horaInicio, setHoraInicio] = useState('');
  const [disponibilidade, setDisponibilidade] = useState<DisponibilidadeDia | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(initialDate);
  }, [initialDate]);

  useEffect(() => {
    if (!open || !data) return;
    const unsub = subscribeDisponibilidade(data, setDisponibilidade);
    return () => unsub();
  }, [open, data, subscribeDisponibilidade]);

  const activeServices = useMemo(() => servicos.filter((s) => s.ativo), [servicos]);

  const totalDuracao = useMemo(
    () =>
      activeServices
        .filter((s) => selectedServiceIds.includes(s.id))
        .reduce((acc, s) => acc + s.duracaoMinutos, 0),
    [activeServices, selectedServiceIds]
  );

  const availableSlots = useMemo(() => {
    if (!data || totalDuracao <= 0) return [];
    return calcularHorariosDisponiveis({
      dateStr: data,
      expediente: studio.expediente,
      intervaloGradeMinutos: studio.intervaloGradeMinutos || 30,
      duracaoTotalMinutos: totalDuracao,
      disponibilidade,
      minLeadMinutesToday: 0, // Admin pode encaixar mesmo próximo da hora atual
    });
  }, [data, totalDuracao, studio.expediente, studio.intervaloGradeMinutos, disponibilidade]);

  if (!open) return null;

  const toggleService = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setHoraInicio('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!clienteNome.trim()) {
      setError('Informe o nome da cliente.');
      return;
    }
    const cleanPhone = normalizeWhatsappDigits(clienteWhatsapp);
    if (cleanPhone.length < 10) {
      setError('Informe um WhatsApp com DDD.');
      return;
    }
    if (selectedServiceIds.length === 0) {
      setError('Selecione ao menos um serviço.');
      return;
    }
    if (!horaInicio) {
      setError('Escolha um horário livre.');
      return;
    }

    setBusy(true);
    try {
      await criarAgendamento({
        data,
        horaInicio,
        servicoIds: selectedServiceIds,
        clienteNome: clienteNome.trim(),
        clienteWhatsapp: cleanPhone,
        origem: 'encaixe_admin',
        clienteUid: null,
      });
      setClienteNome('');
      setClienteWhatsapp('');
      setSelectedServiceIds([]);
      setHoraInicio('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar encaixe.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-zinc-900">Encaixe manual</h3>
            <p className="text-xs text-zinc-500">
              Agende uma cliente diretamente sem exigir conta.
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
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                Nome da cliente
              </label>
              <input
                type="text"
                required
                value={clienteNome}
                onChange={(e) => setClienteNome(e.target.value)}
                placeholder="Ex: Fernanda Costa"
                className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-zinc-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                WhatsApp
              </label>
              <input
                type="tel"
                required
                value={clienteWhatsapp}
                onChange={(e) => setClienteWhatsapp(formatWhatsappMask(e.target.value))}
                placeholder="(11) 99999-9999"
                className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-zinc-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700">Data</label>
            <input
              type="date"
              required
              value={data}
              onChange={(e) => {
                setData(e.target.value);
                setHoraInicio('');
              }}
              className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-zinc-900"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Serviços
            </label>
            <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-2xl border border-zinc-200 p-2">
              {activeServices.map((srv) => {
                const checked = selectedServiceIds.includes(srv.id);
                return (
                  <label
                    key={srv.id}
                    className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-zinc-50"
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleService(srv.id)}
                        className="h-4 w-4 accent-zinc-900"
                      />
                      <span className="font-medium text-zinc-900">{srv.nome}</span>
                    </div>
                    <span className="tabular-nums text-xs text-zinc-500">
                      {formatCurrencyBRL(srv.preco)} · {formatDurationPt(srv.duracaoMinutos)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Horários livres {totalDuracao > 0 ? `(${formatDurationPt(totalDuracao)})` : ''}
            </label>
            {selectedServiceIds.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Selecione pelo menos um serviço para ver os horários disponíveis.
              </p>
            ) : availableSlots.length === 0 ? (
              <p className="rounded-xl bg-zinc-50 px-3 py-2.5 text-xs text-zinc-600">
                Nenhum horário disponível para esta duração nesta data.
              </p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {availableSlots.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setHoraInicio(slot)}
                    className="tabular-nums rounded-xl border py-2 text-xs font-semibold"
                    style={{
                      borderColor: horaInicio === slot ? 'var(--studio-primary)' : '#e4e4e7',
                      backgroundColor: horaInicio === slot ? 'var(--studio-primary)' : '#ffffff',
                      color: horaInicio === slot ? 'var(--studio-primary-fg)' : '#18181b',
                    }}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold disabled:opacity-60"
            style={{
              backgroundColor: 'var(--studio-primary)',
              color: 'var(--studio-primary-fg)',
            }}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Confirmar encaixe
          </button>
        </form>
      </div>
    </div>
  );
}
