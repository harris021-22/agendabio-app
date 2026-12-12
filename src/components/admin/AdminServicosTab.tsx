import { useState } from 'react';
import { Edit2, Loader2, Plus, Power, Trash2, X } from 'lucide-react';
import { useTenant } from '../../context/TenantContext';
import { formatCurrencyBRL, formatDurationPt } from '../../lib/formatters';
import type { Servico } from '../../types/domain';

interface AdminServicosTabProps {
  servicos: Servico[];
}

export function AdminServicosTab({ servicos }: AdminServicosTabProps) {
  const { criarServico, atualizarServico, excluirServico } = useTenant();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Servico | null>(null);
  const [nome, setNome] = useState('');
  const [preco, setPreco] = useState('');
  const [duracaoMinutos, setDuracaoMinutos] = useState('60');
  const [ativo, setAtivo] = useState(true);
  const [busy, setBusy] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setNome('');
    setPreco('');
    setDuracaoMinutos('60');
    setAtivo(true);
    setModalOpen(true);
  };

  const openEdit = (srv: Servico) => {
    setEditing(srv);
    setNome(srv.nome);
    setPreco(String(srv.preco));
    setDuracaoMinutos(String(srv.duracaoMinutos));
    setAtivo(srv.ativo);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(preco.replace(',', '.'));
    const numericDur = Math.max(5, Math.round(Number(duracaoMinutos)));
    if (!nome.trim() || Number.isNaN(numericPrice) || Number.isNaN(numericDur)) return;

    setBusy(true);
    try {
      const payload = {
        nome: nome.trim(),
        preco: numericPrice,
        duracaoMinutos: numericDur,
        ativo,
      };
      if (editing) {
        await atualizarServico(editing.id, payload);
      } else {
        await criarServico(payload);
      }
      setModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-center justify-between rounded-3xl border border-zinc-200 bg-white p-4">
        <div>
          <h2 className="text-base font-bold text-zinc-900">Serviços</h2>
          <p className="text-xs text-zinc-500">
            {servicos.filter((s) => s.ativo).length} ativos no catálogo público
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--studio-primary)',
            color: 'var(--studio-primary-fg)',
          }}
        >
          <Plus className="h-4 w-4" />
          Novo serviço
        </button>
      </div>

      <div className="space-y-2.5">
        {servicos.map((srv) => (
          <div
            key={srv.id}
            className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p
                  className={`truncate text-sm font-semibold ${
                    srv.ativo ? 'text-zinc-900' : 'text-zinc-400 line-through'
                  }`}
                >
                  {srv.nome}
                </p>
                {!srv.ativo && (
                  <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-500">
                    Inativo
                  </span>
                )}
              </div>
              <p className="tabular-nums mt-0.5 text-xs text-zinc-600">
                {formatCurrencyBRL(srv.preco)} · {formatDurationPt(srv.duracaoMinutos)}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => atualizarServico(srv.id, { ativo: !srv.ativo })}
                title={srv.ativo ? 'Desativar serviço' : 'Ativar serviço'}
                className={`rounded-xl p-2 text-xs ${
                  srv.ativo
                    ? 'text-emerald-700 hover:bg-emerald-50'
                    : 'text-zinc-400 hover:bg-zinc-100'
                }`}
              >
                <Power className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => openEdit(srv)}
                title="Editar serviço"
                className="rounded-xl p-2 text-zinc-600 hover:bg-zinc-100"
              >
                <Edit2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => excluirServico(srv.id)}
                title="Excluir serviço"
                className="rounded-xl p-2 text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-zinc-900">
                {editing ? 'Editar serviço' : 'Novo serviço'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Nome do serviço
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Volume Brasileiro"
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Preço (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={preco}
                    onChange={(e) => setPreco(e.target.value)}
                    placeholder="160"
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Duração (minutos)
                  </label>
                  <input
                    type="number"
                    min="5"
                    step="5"
                    required
                    value={duracaoMinutos}
                    onChange={(e) => setDuracaoMinutos(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-zinc-50 px-3.5 py-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={ativo}
                  onChange={(e) => setAtivo(e.target.checked)}
                  className="h-4 w-4 accent-zinc-900"
                />
                <span>Visível para agendamento público</span>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--studio-primary)',
                  color: 'var(--studio-primary-fg)',
                }}
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar serviço
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
