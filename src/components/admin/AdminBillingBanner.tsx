import { useState } from 'react';
import { AlertTriangle, CreditCard, Loader2 } from 'lucide-react';
import { callCriarCheckoutMensalidade } from '../../lib/saasApi';
import { diffDaysISO, formatDateBR, getTodayBrtISO } from '../../lib/saasBilling';
import type { Studio } from '../../types/domain';

interface AdminBillingBannerProps {
  studio: Studio;
  isDemoPreview?: boolean;
}

export function AdminBillingBanner({ studio, isDemoPreview = false }: AdminBillingBannerProps) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [demoNotice, setDemoNotice] = useState<string | null>(null);

  const today = getTodayBrtISO();
  const limite = studio.acessoProrrogacaoAte;
  const diasRestantes = limite ? Math.max(0, diffDaysISO(today, limite) + 1) : null;

  const handlePayNow = async () => {
    if (isDemoPreview) {
      setDemoNotice('Prévia visual: na conta real este botão abre o checkout Pix/Cartão da InfinitePay.');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const { checkoutUrl } = await callCriarCheckoutMensalidade(studio.id);
      window.location.href = checkoutUrl;
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Não foi possível abrir o checkout.');
      setBusy(false);
    }
  };

  return (
    <div className="rounded-3xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">Mensalidade em prorrogação</p>
          <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
            {studio.acessoAvisoAdmin ||
              (limite
                ? `Seu painel está no período de tolerância até ${formatDateBR(limite)}${
                    diasRestantes !== null
                      ? ` (${diasRestantes} ${diasRestantes === 1 ? 'dia restante' : 'dias restantes'})`
                      : ''
                  }. Suas clientes continuam agendando normalmente durante esse prazo.`
                : 'Sua mensalidade está vencida. Regularize para evitar a pausa automática do agendamento online.')}
          </p>
          <button
            type="button"
            onClick={handlePayNow}
            disabled={busy}
            className="mt-3 inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CreditCard className="h-3.5 w-3.5" />}
            Pagar agora (Pix ou Cartão)
          </button>
          {demoNotice && <p className="mt-2 text-xs font-medium text-emerald-800">{demoNotice}</p>}
          {err && <p className="mt-2 text-xs font-medium text-red-700">{err}</p>}
        </div>
      </div>
    </div>
  );
}
