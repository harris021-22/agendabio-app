import { useEffect, useState } from 'react';
import { CreditCard, ExternalLink, Loader2, Receipt, RefreshCw } from 'lucide-react';
import {
  callCriarCheckoutMensalidade,
  callObterMinhaAssinatura,
  callVerificarPagamentoMensalidade,
} from '../../lib/saasApi';
import {
  formatCentavosBRL,
  formatDateBR,
  getStatusFinanceiroMeta,
} from '../../lib/saasBilling';
import type { MinhaAssinaturaResumo, Studio } from '../../types/domain';

interface AdminSubscriptionCardProps {
  studio: Studio;
  onStatusChanged?: () => Promise<void>;
  demoResumo?: MinhaAssinaturaResumo;
}

export function AdminSubscriptionCard({
  studio,
  onStatusChanged,
  demoResumo,
}: AdminSubscriptionCardProps) {
  const [resumo, setResumo] = useState<MinhaAssinaturaResumo | null>(demoResumo || null);
  const [loading, setLoading] = useState(!demoResumo);
  const [paying, setPaying] = useState(false);
  const [verifyingNsu, setVerifyingNsu] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (demoResumo) {
      setResumo(demoResumo);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await callObterMinhaAssinatura(studio.id);
      setResumo(data);
    } catch {
      // Silencioso se não configurado
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studio.id]);

  const handlePay = async () => {
    if (demoResumo) {
      setFeedback('Prévia visual: na conta real este botão abre o checkout Pix/Cartão da InfinitePay.');
      return;
    }
    setPaying(true);
    setError(null);
    setFeedback(null);
    try {
      const { checkoutUrl } = await callCriarCheckoutMensalidade(studio.id);
      window.location.href = checkoutUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao abrir pagamento.');
      setPaying(false);
    }
  };

  const handleVerify = async (orderNsu: string) => {
    setVerifyingNsu(orderNsu);
    setError(null);
    setFeedback(null);
    try {
      const res = await callVerificarPagamentoMensalidade({ studioId: studio.id, orderNsu });
      if (res.paid) {
        setFeedback('Pagamento confirmado com sucesso!');
        await load();
        if (onStatusChanged) await onStatusChanged();
      } else {
        setFeedback('Esta fatura ainda está pendente na InfinitePay.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao verificar pagamento.');
    } finally {
      setVerifyingNsu(null);
    }
  };

  if (loading) {
    return (
      <section className="rounded-3xl border border-zinc-200 bg-white p-5">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando informações da assinatura...
        </div>
      </section>
    );
  }

  if (!resumo || !resumo.configurada) {
    return null;
  }

  const meta = getStatusFinanceiroMeta(resumo.statusFinanceiro);

  return (
    <section className="space-y-4 rounded-3xl border border-zinc-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-zinc-900">Minha assinatura</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Plano {resumo.plano} · Pagamento seguro via InfinitePay (Pix ou Cartão)
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${meta.badgeClass}`}
        >
          {meta.label}
        </span>
      </div>

      {!resumo.isento && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
          <div>
            <p className="text-xs text-zinc-500">Valor mensal</p>
            <p className="text-xl font-bold text-zinc-900">
              {formatCentavosBRL(resumo.valorCentavos)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-600">
              Próximo vencimento: <strong>{formatDateBR(resumo.proximoVencimento)}</strong>
            </p>
          </div>
          {resumo.infinitepayPronto && (
            <button
              type="button"
              onClick={handlePay}
              disabled={paying}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-60"
              style={{
                backgroundColor: 'var(--studio-primary)',
                color: 'var(--studio-primary-fg)',
              }}
            >
              {paying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CreditCard className="h-3.5 w-3.5" />
              )}
              Pagar / Renovar agora
            </button>
          )}
        </div>
      )}

      {feedback && (
        <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          {feedback}
        </p>
      )}
      {error && (
        <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      {resumo.faturas.length > 0 && (
        <div className="space-y-2 border-t border-zinc-100 pt-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
            <Receipt className="h-3.5 w-3.5" />
            Histórico de pagamentos
          </div>
          <div className="space-y-2">
            {resumo.faturas.slice(0, 6).map((f) => (
              <div
                key={f.orderNsu}
                className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-100 bg-zinc-50/80 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-zinc-800">
                    Ref. {f.referenciaMes || '—'} · {formatCentavosBRL(f.valorCentavos)}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {f.status === 'paga'
                      ? `Pago${f.pagoEmMs ? ` em ${new Date(f.pagoEmMs).toLocaleDateString('pt-BR')}` : ''}`
                      : 'Aguardando pagamento'}
                  </p>
                </div>
                {f.status === 'paga' && f.receiptUrl ? (
                  <a
                    href={f.receiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                  >
                    Comprovante
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : f.status === 'pendente' ? (
                  <button
                    type="button"
                    onClick={() => handleVerify(f.orderNsu)}
                    disabled={verifyingNsu === f.orderNsu}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
                  >
                    {verifyingNsu === f.orderNsu ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3 w-3" />
                    )}
                    Verificar
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
