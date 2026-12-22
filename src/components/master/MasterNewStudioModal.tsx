import { useState } from 'react';
import { Check, CheckCircle2, Copy, Loader2, X } from 'lucide-react';
import {
  callSuperAdminCriarStudio,
  type CriarStudioMasterResult,
} from '../../lib/saasApi';
import { getTodayBrtISO, normalizeSlug } from '../../lib/saasBilling';
import type { StudioNicho } from '../../types/domain';

interface MasterNewStudioModalProps {
  defaultValorCentavos: number;
  defaultDiasProrrogacao: number;
  onClose: () => void;
  onCreated: () => Promise<void>;
}

export function MasterNewStudioModal({
  defaultValorCentavos,
  defaultDiasProrrogacao,
  onClose,
  onCreated,
}: MasterNewStudioModalProps) {
  const today = getTodayBrtISO();
  const [nome, setNome] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [nicho, setNicho] = useState<StudioNicho>('cilios');
  const [donaNome, setDonaNome] = useState('');
  const [donaEmail, setDonaEmail] = useState('');
  const [donaWhatsapp, setDonaWhatsapp] = useState('');
  const [plano, setPlano] = useState('Padrão');
  const [valorReais, setValorReais] = useState(
    (defaultValorCentavos / 100).toFixed(2).replace('.', ',')
  );
  const [diaVencimento, setDiaVencimento] = useState(String(Number(today.slice(8, 10)) || 10));
  const [proximoVencimento, setProximoVencimento] = useState(today);
  const [diasProrrogacao, setDiasProrrogacao] = useState(String(defaultDiasProrrogacao));
  const [dominioProprio, setDominioProprio] = useState('');
  const [acessoBloquearBio, setAcessoBloquearBio] = useState(false);
  const [isento, setIsento] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CriarStudioMasterResult | null>(null);
  const [copied, setCopied] = useState(false);

  const handleNomeChange = (val: string) => {
    setNome(val);
    if (!slugTouched) {
      setSlug(normalizeSlug(val));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const parsedVal = Number(valorReais.replace(/\./g, '').replace(',', '.'));
      const valorCentavos = Number.isFinite(parsedVal) ? Math.round(parsedVal * 100) : 9900;
      const res = await callSuperAdminCriarStudio({
        nome: nome.trim(),
        slug: normalizeSlug(slug || nome),
        nicho,
        donaNome: donaNome.trim(),
        donaEmail: donaEmail.trim(),
        donaWhatsapp: donaWhatsapp.replace(/\D/g, ''),
        plano: plano.trim() || 'Padrão',
        valorCentavos: Math.max(0, valorCentavos),
        diaVencimento: Number(diaVencimento) || 10,
        proximoVencimento,
        diasProrrogacao: Number(diasProrrogacao) || 10,
        acessoBloquearBio,
        dominioProprio: dominioProprio.trim() || null,
        isento,
      });
      setCreated(res);
      await onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar estúdio.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!created) return;
    const text = [
      `Seu aplicativo *${nome}* já está no ar!`,
      `Link na Bio / Agendamento: ${created.publicUrl}`,
      `Painel Admin: ${created.adminUrl}`,
      `E-mail: ${created.donaEmail}`,
      created.senhaTemporaria ? `Senha temporária: ${created.senhaTemporaria}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-zinc-900">
              {created ? 'Estúdio criado!' : 'Novo estúdio cliente'}
            </h2>
            <p className="text-xs text-zinc-500">
              Cria login, página, serviços do nicho e assinatura automaticamente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {created ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div className="space-y-1">
                <p className="text-sm font-bold">Pronto para enviar para a cliente</p>
                <p>
                  <strong>Público:</strong> {created.publicUrl}
                </p>
                <p>
                  <strong>Admin:</strong> {created.adminUrl}
                </p>
                <p>
                  <strong>Login:</strong> {created.donaEmail}
                </p>
                {created.senhaTemporaria ? (
                  <p>
                    <strong>Senha temporária:</strong>{' '}
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold">
                      {created.senhaTemporaria}
                    </code>
                  </p>
                ) : (
                  <p className="text-emerald-800">
                    Usuário já existia no Firebase Auth (mantida a senha atual).
                  </p>
                )}
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={handleCopyCredentials}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-zinc-300 py-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Dados copiados!' : 'Copiar mensagem'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-2xl bg-zinc-900 py-3 text-sm font-semibold text-white hover:bg-zinc-800"
              >
                Concluir
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Nome do estúdio *
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => handleNomeChange(e.target.value)}
                  placeholder="Studio Maria Silva"
                  className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Slug (URL) *
                </label>
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(normalizeSlug(e.target.value));
                  }}
                  placeholder="studiomariasilva"
                  className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">Nicho</label>
                <select
                  value={nicho}
                  onChange={(e) => setNicho(e.target.value as StudioNicho)}
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900"
                >
                  <option value="cilios">Cílios & Sobrancelhas</option>
                  <option value="unhas">Unhas & Nail Design</option>
                  <option value="barbearia">Barbearia</option>
                  <option value="estetica">Estética</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Domínio próprio (opcional)
                </label>
                <input
                  type="text"
                  value={dominioProprio}
                  onChange={(e) => setDominioProprio(e.target.value)}
                  placeholder="studiomaria.com.br"
                  className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                />
              </div>
            </div>

            <div className="grid gap-3 border-t border-zinc-100 pt-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Nome da proprietária
                </label>
                <input
                  type="text"
                  value={donaNome}
                  onChange={(e) => setDonaNome(e.target.value)}
                  placeholder="Maria Silva"
                  className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  WhatsApp da proprietária
                </label>
                <input
                  type="text"
                  value={donaWhatsapp}
                  onChange={(e) => setDonaWhatsapp(e.target.value)}
                  placeholder="45999999999"
                  className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                E-mail de login da proprietária *
              </label>
              <input
                type="email"
                required
                value={donaEmail}
                onChange={(e) => setDonaEmail(e.target.value)}
                placeholder="maria@gmail.com"
                className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-zinc-100 pt-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">Plano</label>
                <input
                  type="text"
                  value={plano}
                  onChange={(e) => setPlano(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">Valor (R$)</label>
                <input
                  type="text"
                  value={valorReais}
                  onChange={(e) => setValorReais(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">Dia venc.</label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={diaVencimento}
                  onChange={(e) => setDiaVencimento(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">Prorr. (dias)</label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={diasProrrogacao}
                  onChange={(e) => setDiasProrrogacao(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                Próximo vencimento
              </label>
              <input
                type="date"
                value={proximoVencimento}
                onChange={(e) => setProximoVencimento(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
              />
            </div>

            <div className="space-y-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-xs">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={acessoBloquearBio}
                  onChange={(e) => setAcessoBloquearBio(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <span>
                  <strong>Tirar Link na Bio do ar quando bloqueado</strong>
                  <span className="block text-zinc-500">
                    Desmarcado (padrão): mantém o Link na Bio no ar e trava só agendamento + /admin.
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={isento}
                  onChange={(e) => setIsento(e.target.checked)}
                  className="rounded"
                />
                <span>Conta isenta (nunca bloquear automaticamente)</span>
              </label>
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </p>
            )}

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-2xl border border-zinc-300 py-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-zinc-900 py-3 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Criar estúdio
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
