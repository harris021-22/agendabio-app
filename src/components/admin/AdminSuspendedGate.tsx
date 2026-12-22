import { useEffect, useState } from 'react';
import { CreditCard, Loader2, Lock, LogOut, MessageCircle, RefreshCw } from 'lucide-react';
import {
  callCriarCheckoutMensalidade,
  callObterMinhaAssinatura,
  callVerificarPagamentoMensalidade,
} from '../../lib/saasApi';
import {
  formatCentavosBRL,
  formatDateBR,
  normalizeWhatsappDigits,
} from '../../lib/saasBilling';
import type { MinhaAssinaturaResumo, Studio } from '../../types/domain';

interface AdminSuspendedGateProps {
  studio: Studio;
  onUnlocked: () => Promise<void>;
  onLogout: () => void;
  initialVerifyOrderNsu?: string;
  initialVerifyTransactionNsu?: string;
  initialVerifySlug?: string;
  demoResumo?: MinhaAssinaturaResumo;
}

export function AdminSuspendedGate({
  studio,
  onUnlocked,
  onLogout,
  initialVerifyOrderNsu,
  initialVerifyTransactionNsu,
  initialVerifySlug,
  demoResumo,
}: AdminSuspendedGateProps) {
  const [resumo, setResumo] = useState<MinhaAssinaturaResumo | null>(demoResumo || null);
  const [loading, setLoading] = useState(!demoResumo);
  const [paying, setPaying] = useState(false);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadResumo = async () => {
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
      // Exibe tela básica mesmo se resumo falhar
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadResumo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studio.id]);

  useEffect(() => {
    if (!initialVerifyOrderNsu) return;
    let active = true;
    async function verifyOnReturn() {
      setChecking(true);
      setError(null);
      try {
        const res = await callVerificarPagamentoMensalidade({
          studioId: studio.id,
          orderNsu: initialVerifyOrderNsu!,
          transactionNsu: initialVerifyTransactionNsu,
          slug: initialVerifySlug,
        });
        if (!active) return;
        if (res.paid) {
          setMessage('Pagamento confirmado! Liberando seu painel...');
          await onUnlocked();
        } else {
          setMessage('Ainda não identificamos a confirmação do pagamento. Aguarde alguns segundos e clique em verificar novamente.');
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Erro ao verificar pagamento.');
        }
      } finally {
        if (active) setChecking(false);
      }
    }
    void verifyOnReturn();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialVerifyOrderNsu, studio.id]);

  const handlePayNow = async () => {
    if (demoResumo) {
      setMessage('Prévia visual: na conta real este botão abre o checkout Pix/Cartão da InfinitePay e desbloqueia automaticamente após o pagamento.');
      return;
    }
    setPaying(true);
    setError(null);
    setMessage(null);
    try {
      const { checkoutUrl } = await callCriarCheckoutMensalidade(studio.id);
      window.location.href = checkoutUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível gerar o link de pagamento.');
      setPaying(false);
    }
  };

  const handleCheckPending = async () => {
    if (demoResumo) {
      setMessage('Prévia visual: este botão consulta o /payment_check da InfinitePay e libera o painel na hora se já estiver pago.');
      return;
    }
    const pendente =
      initialVerifyOrderNsu ||
      resumo?.faturas.find((f) => f.status === 'pendente' && f.metodo === 'infinitepay')?.orderNsu;
    if (!pendente) {
      setMessage('Nenhuma tentativa de pagamento pendente encontrada. Clique em pagar para gerar o link.');
      return;
    }
    setChecking(true);
    setError(null);
    setMessage(null);
    try {
      const res = await callVerificarPagamentoMensalidade({
        studioId: studio.id,
        orderNsu: pendente,
        transactionNsu: initialVerifyTransactionNsu,
        slug: initialVerifySlug,
      });
      if (res.paid) {
        setMessage('Pagamento confirmado! Liberando seu painel...');
        await onUnlocked();
      } else {
        setMessage('Pagamento ainda consta como pendente na InfinitePay.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao verificar pagamento.');
    } finally {
      setChecking(false);
    }
  };

  const suporteDigits = normalizeWhatsappDigits(resumo?.whatsappSuporte);
  const suporteHref = suporteDigits
    ? `https://wa.me/${suporteDigits}?text=${encodeURIComponent(
        `Olá! Preciso de ajuda para reativar o painel do estúdio *${studio.nome}*.`
      )}`
    : null;

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-xs">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <Lock className="h-7 w-7" />
        </div>

        <h1 className="mt-4 text-xl font-bold text-zinc-900">Acesso temporariamente suspenso</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600">
          O período de prorrogação da mensalidade de <strong>{studio.nome}</strong> encerrou. Assim
          que o pagamento for confirmado, o painel e o agendamento online voltam automaticamente.
        </p>

        {!studio.acessoBloquearBio && (
          <p className="mt-2 rounded-2xl bg-zinc-50 px-3.5 py-2 text-xs text-zinc-600">
            Seu Link na Bio continua no ar com seus contatos e WhatsApp enquanto regulariza.
          </p>
        )}

        {loading ? (
          <div className="mt-5 flex items-center justify-center gap-2 text-xs text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Consultando assinatura...
          </div>
        ) : resumo && resumo.configurada && resumo.valorCentavos > 0 ? (
          <div className="mt-5 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-left">
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>{resumo.plano}</span>
              <span>Venc. {formatDateBR(resumo.proximoVencimento)}</span>
            </div>
            <p className="mt-1 text-2xl font-bold text-zinc-900">
              {formatCentavosBRL(resumo.valorCentavos)}
            </p>
          </div>
        ) : null}

        {message && (
          <p className="mt-4 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            {message}
          </p>
        )}
        {error && (
          <p className="mt-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        <div className="mt-5 space-y-2.5">
          {(!resumo || resumo.infinitepayPronto) && (
            <button
              type="button"
              onClick={handlePayNow}
              disabled={paying || checking}
              className="flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
              style={{ backgroundColor: 'var(--studio-primary)' }}
            >
              {paying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )}
              Pagar mensalidade e liberar agora
            </button>
          )}

          <button
            type="button"
            onClick={handleCheckPending}
            disabled={checking || paying}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-60"
          >
            {checking ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Já paguei — verificar agora
          </button>

          {suporteHref && (
            <a
              href={suporteHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <MessageCircle className="h-4 w-4" />
              Falar com o suporte no WhatsApp
            </a>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold text-zinc-500 hover:text-zinc-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair da conta
          </button>
        </div>
      </div>
    </div>
  );
}
