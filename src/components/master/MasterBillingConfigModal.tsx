import { useState } from 'react';
import { Check, CheckCircle2, Copy, Loader2, ShieldAlert, X } from 'lucide-react';
import { callSuperAdminSalvarConfigBilling } from '../../lib/saasApi';
import type { SaasConfigBilling } from '../../types/domain';

interface MasterBillingConfigModalProps {
  config: SaasConfigBilling;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function MasterBillingConfigModal({
  config,
  onClose,
  onSaved,
}: MasterBillingConfigModalProps) {
  const [infinitepayHandle, setInfinitepayHandle] = useState(config.infinitepayHandle || '');
  const [whatsappSuporte, setWhatsappSuporte] = useState(config.whatsappSuporte || '');
  const [diasProrrogacaoPadrao, setDiasProrrogacaoPadrao] = useState(
    String(config.diasProrrogacaoPadrao ?? 10)
  );
  const [valorPadraoReais, setValorPadraoReais] = useState(
    ((config.valorMensalPadraoCentavos ?? 9900) / 100).toFixed(2).replace('.', ',')
  );
  const [webhookUrl, setWebhookUrl] = useState(config.webhookUrlEfetiva || config.webhookUrl || '');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const parsedVal = Number(valorPadraoReais.replace(/\./g, '').replace(',', '.'));
      const valorCentavos = Number.isFinite(parsedVal) ? Math.round(parsedVal * 100) : 9900;
      await callSuperAdminSalvarConfigBilling({
        infinitepayHandle: infinitepayHandle.replace(/^[$@]+/, '').trim(),
        whatsappSuporte,
        diasProrrogacaoPadrao: Number(diasProrrogacaoPadrao) || 10,
        valorMensalPadraoCentavos: Math.max(100, valorCentavos),
        webhookUrl: webhookUrl.trim(),
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-zinc-900">Configuração InfinitePay & SaaS</h2>
            <p className="text-xs text-zinc-500">
              Ajuste sua InfiniteTag, prorrogação padrão e WhatsApp de suporte.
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

        <div
          className={`mt-4 flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs ${
            config.apiKeyConfigurada
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          {config.apiKeyConfigurada ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          )}
          <div>
            <p className="font-semibold">
              {config.apiKeyConfigurada
                ? 'INFINITEPAY_API_KEY detectada no servidor'
                : 'INFINITEPAY_API_KEY pendente no servidor'}
            </p>
            <p className="mt-0.5 opacity-90">
              {config.apiKeyConfigurada
                ? 'A chave secreta nunca é exibida no navegador; basta informar sua InfiniteTag abaixo.'
                : 'Configure INFINITEPAY_API_KEY em functions/.env e faça deploy das Cloud Functions.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700">
              InfiniteTag (handle sem o $)
            </label>
            <input
              type="text"
              value={infinitepayHandle}
              onChange={(e) => setInfinitepayHandle(e.target.value)}
              placeholder="ex: hrwebdesign"
              className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                Valor mensal padrão (R$)
              </label>
              <input
                type="text"
                value={valorPadraoReais}
                onChange={(e) => setValorPadraoReais(e.target.value)}
                placeholder="99,00"
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                Prorrogação padrão (dias)
              </label>
              <input
                type="number"
                min={0}
                max={90}
                value={diasProrrogacaoPadrao}
                onChange={(e) => setDiasProrrogacaoPadrao(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700">
              Seu WhatsApp de suporte (com DDD)
            </label>
            <input
              type="text"
              value={whatsappSuporte}
              onChange={(e) => setWhatsappSuporte(e.target.value)}
              placeholder="5545999999999"
              className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700">
              URL do Webhook InfinitePay
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-zinc-300 px-3 py-2 text-xs outline-none focus:border-zinc-900"
              />
              <button
                type="button"
                onClick={handleCopyWebhook}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-300 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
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
              disabled={saving}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-zinc-900 py-3 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Salvar config.
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
