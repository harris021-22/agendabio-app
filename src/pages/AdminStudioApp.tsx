import { useEffect, useState } from 'react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  LogOut,
  Settings,
  ShieldAlert,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { TopModeSwitcher } from '../components/TopModeSwitcher';
import { PwaInstallBanner } from '../components/PwaInstallBanner';
import { PushNotificationBanner } from '../components/PushNotificationBanner';
import { AdminAgendaTab } from '../components/admin/AdminAgendaTab';
import { AdminBillingBanner } from '../components/admin/AdminBillingBanner';
import { AdminConfigTab } from '../components/admin/AdminConfigTab';
import { AdminHorariosTab } from '../components/admin/AdminHorariosTab';
import { AdminLoginGate } from '../components/admin/AdminLoginGate';
import { AdminServicosTab } from '../components/admin/AdminServicosTab';
import { AdminSuspendedGate } from '../components/admin/AdminSuspendedGate';
import { useAuth } from '../context/AuthContext';
import { useTenant } from '../context/TenantContext';
import { useDynamicPwaMeta } from '../hooks/useDynamicPwaMeta';
import { canManageStudio, isSuperAdminEmail } from '../lib/adminAccess';
import { callVerificarPagamentoMensalidade } from '../lib/saasApi';
import {
  buildAdminSearch,
  parseAdminTab,
  type AdminTab,
} from '../lib/navigationState';
import { addDaysISO, getTodayBrtISO } from '../lib/saasBilling';
import type { MinhaAssinaturaResumo, Studio } from '../types/domain';

function buildDemoSaasResumo(
  mode: 'ativo' | 'aviso' | 'bloqueado'
): MinhaAssinaturaResumo {
  const today = getTodayBrtISO();
  const proximoVencimento =
    mode === 'ativo'
      ? addDaysISO(today, 12)
      : mode === 'aviso'
        ? addDaysISO(today, -3)
        : addDaysISO(today, -12);
  const prorrogacaoAte =
    mode === 'ativo' ? undefined : addDaysISO(proximoVencimento, 10);

  return {
    configurada: true,
    acessoStatus: mode,
    acessoBloquearBio: false,
    plano: 'Pro Mensal',
    valorCentavos: 9900,
    diaVencimento: Number(proximoVencimento.slice(8, 10)) || 10,
    proximoVencimento,
    diasProrrogacao: 10,
    prorrogacaoAte,
    diasAtraso: mode === 'ativo' ? 0 : mode === 'aviso' ? 3 : 12,
    diasRestantesProrrogacao: mode === 'aviso' ? 8 : 0,
    statusFinanceiro:
      mode === 'ativo' ? 'em_dia' : mode === 'aviso' ? 'prorrogacao' : 'bloqueado',
    isento: false,
    whatsappSuporte: '5545999999999',
    infinitepayPronto: true,
    faturas: [
      {
        orderNsu: 'ab-gabriela-2026-11',
        studioId: 'demo',
        referenciaMes: '2026-11',
        descricao: 'Mensalidade Agenda na Bio (2026-11)',
        valorCentavos: 9900,
        status: 'paga',
        metodo: 'infinitepay',
        receiptUrl: 'https://infinitepay.io',
        pagoEmMs: Date.now() - 32 * 24 * 60 * 60 * 1000,
      },
      {
        orderNsu: 'ab-gabriela-2026-10',
        studioId: 'demo',
        referenciaMes: '2026-10',
        descricao: 'Mensalidade Agenda na Bio (2026-10)',
        valorCentavos: 9900,
        status: 'paga',
        metodo: 'infinitepay',
        receiptUrl: 'https://infinitepay.io',
        pagoEmMs: Date.now() - 62 * 24 * 60 * 60 * 1000,
      },
    ],
  };
}

export function AdminStudioApp() {
  const { resolution, studio, servicos, loading, error, isDemo, basePath, refreshStudio } =
    useTenant();
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = parseAdminTab(location.search);
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null);

  const searchParams = new URLSearchParams(location.search);
  const isPaymentReturn = searchParams.get('pagamento') === 'retorno';
  const returnOrderNsu = searchParams.get('order_nsu') || undefined;
  const returnTransactionNsu = searchParams.get('transaction_nsu') || undefined;
  const returnSlug = searchParams.get('slug') || searchParams.get('invoice_slug') || undefined;

  const isSuperAdmin = isSuperAdminEmail(user?.email);
  const rawPreviewSaas = isDemo ? searchParams.get('previewSaas') : null;
  const previewSaasMode =
    rawPreviewSaas === 'aviso' || rawPreviewSaas === 'bloqueado' || rawPreviewSaas === 'ativo'
      ? rawPreviewSaas
      : null;
  const demoResumo = previewSaasMode ? buildDemoSaasResumo(previewSaasMode) : undefined;
  const effectiveStudio: Studio | null =
    studio && previewSaasMode
      ? {
          ...studio,
          acessoStatus: previewSaasMode,
          acessoProrrogacaoAte: demoResumo?.prorrogacaoAte,
          acessoBloquearBio: false,
        }
      : studio;
  const isBlocked = previewSaasMode
    ? previewSaasMode === 'bloqueado'
    : !isDemo && studio?.acessoStatus === 'bloqueado';

  const selectTab = (tab: AdminTab) => {
    const nextSearch = buildAdminSearch(location.search, tab);
    if (nextSearch === location.search) return;
    navigate({ pathname: location.pathname, search: nextSearch });
  };

  // Confirma pagamento automaticamente no retorno do Checkout InfinitePay (quando painel não está bloqueado)
  useEffect(() => {
    if (!isPaymentReturn || !returnOrderNsu || !studio || isDemo || !user) return;
    if (isBlocked && !isSuperAdmin) return; // AdminSuspendedGate trata o retorno quando bloqueado

    let active = true;
    async function verifyReturn() {
      try {
        const res = await callVerificarPagamentoMensalidade({
          studioId: studio!.id,
          orderNsu: returnOrderNsu!,
          transactionNsu: returnTransactionNsu,
          slug: returnSlug,
        });
        if (!active) return;
        if (res.paid) {
          setPaymentNotice('Pagamento confirmado com sucesso! Sua assinatura foi renovada.');
          await refreshStudio();
        } else {
          setPaymentNotice('Pagamento em processamento. Assim que a InfinitePay confirmar, atualizamos automaticamente.');
        }
      } catch {
        // Silencioso para não bloquear o painel
      } finally {
        if (!active) return;
        const clean = new URLSearchParams(location.search);
        clean.delete('pagamento');
        clean.delete('order_nsu');
        clean.delete('transaction_nsu');
        clean.delete('slug');
        clean.delete('invoice_slug');
        clean.delete('capture_method');
        clean.delete('receipt_url');
        const qs = clean.toString();
        navigate({ pathname: location.pathname, search: qs ? `?${qs}` : '' }, { replace: true });
      }
    }
    void verifyReturn();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPaymentReturn, returnOrderNsu, studio?.id, user?.uid, isDemo, isBlocked]);

  useDynamicPwaMeta(resolution, studio, 'admin');

  const buildPublicUrl = (aba?: 'bio' | 'agendar') => {
    const params = new URLSearchParams(location.search);
    params.delete('tab');
    params.delete('passo');
    if (aba) {
      params.set('aba', aba);
    } else {
      params.delete('aba');
    }
    const qs = params.toString();
    const root = basePath || '/';
    return `${root}${qs ? `?${qs}` : ''}`;
  };

  const buildCustomizeUrl = () => {
    const params = new URLSearchParams(location.search);
    params.delete('aba');
    params.delete('tab');
    params.delete('passo');
    const qs = params.toString();
    return `/${qs ? `?${qs}` : ''}`;
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <div className="flex items-center gap-2 text-sm text-zinc-600">
          <Loader2 className="h-5 w-5 animate-spin" />
          Carregando painel administrativo...
        </div>
      </div>
    );
  }

  if (error || !studio) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-xs">
          <h1 className="text-lg font-bold text-zinc-900">Estúdio não encontrado</h1>
          <p className="mt-2 text-sm text-zinc-600">
            {error || 'Verifique o endereço digitado.'}
          </p>
        </div>
      </div>
    );
  }

  if (!previewSaasMode && !canManageStudio(user, studio.ownerId)) {
    return (
      <div className="min-h-dvh">
        {isDemo && (
          <TopModeSwitcher
            activeView="admin"
            onSelectBio={() => navigate(buildPublicUrl('bio'))}
            onSelectBook={() => navigate(buildPublicUrl('agendar'))}
            onSelectAdmin={() => {}}
            onCustomizeDemo={() => navigate(buildCustomizeUrl())}
          />
        )}
        <AdminLoginGate studio={studio} isDemo={isDemo} />
      </div>
    );
  }

  if (isBlocked && (previewSaasMode === 'bloqueado' || !isSuperAdmin)) {
    return (
      <AdminSuspendedGate
        studio={effectiveStudio || studio}
        demoResumo={demoResumo}
        onLogout={logout}
        onUnlocked={async () => {
          await refreshStudio();
          navigate({ pathname: location.pathname, search: '' }, { replace: true });
        }}
        initialVerifyOrderNsu={isPaymentReturn ? returnOrderNsu : undefined}
        initialVerifyTransactionNsu={isPaymentReturn ? returnTransactionNsu : undefined}
        initialVerifySlug={isPaymentReturn ? returnSlug : undefined}
      />
    );
  }

  return (
    <div className="min-h-dvh pb-20">
      {isBlocked && isSuperAdmin && (
        <div className="bg-red-600 px-4 py-2 text-center text-xs font-semibold text-white">
          <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-center gap-2">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Visualizando como Super Admin — conta suspensa para a proprietária.</span>
            <Link to="/master" className="underline">
              Abrir /master
            </Link>
          </div>
        </div>
      )}

      {isDemo && (
        <TopModeSwitcher
          activeView="admin"
          onSelectBio={() => navigate(buildPublicUrl('bio'))}
          onSelectBook={() => navigate(buildPublicUrl('agendar'))}
          onSelectAdmin={() => {}}
          onCustomizeDemo={() => navigate(buildCustomizeUrl())}
        />
      )}

      <header className="border-b border-zinc-200 bg-white/90">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-zinc-900">{studio.nome}</p>
            <p className="text-xs text-zinc-500">Painel da administradora</p>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sair"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl space-y-4 px-4 pt-5">
        {paymentNotice && (
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{paymentNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setPaymentNotice(null)}
              className="shrink-0 font-semibold text-emerald-700 hover:underline"
            >
              Fechar
            </button>
          </div>
        )}
        {((!isDemo && studio.acessoStatus === 'aviso') || previewSaasMode === 'aviso') && (
          <AdminBillingBanner
            studio={effectiveStudio || studio}
            isDemoPreview={Boolean(previewSaasMode)}
          />
        )}
        {activeTab !== 'config' && (
          <div className="space-y-2.5">
            <PwaInstallBanner studioName={studio.nome} mode="admin" compact />
            <PushNotificationBanner studio={studio} mode="admin" isDemo={isDemo} compact />
          </div>
        )}
        {activeTab === 'agenda' && (
          <AdminAgendaTab studio={studio} servicos={servicos} />
        )}
        {activeTab === 'servicos' && <AdminServicosTab servicos={servicos} />}
        {activeTab === 'horarios' && <AdminHorariosTab studio={studio} />}
        {activeTab === 'config' && (
          <AdminConfigTab
            studio={effectiveStudio || studio}
            isDemo={isDemo}
            demoResumo={demoResumo}
          />
        )}
      </main>

      <nav
        aria-label="Navegação administrativa"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 backdrop-blur-xs"
      >
        <div className="mx-auto grid h-16 max-w-2xl grid-cols-4">
          <button
            type="button"
            onClick={() => selectTab('agenda')}
            className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
            style={{ color: activeTab === 'agenda' ? 'var(--studio-primary)' : '#71717a' }}
          >
            <Calendar className="h-5 w-5" />
            Agenda
          </button>
          <button
            type="button"
            onClick={() => selectTab('servicos')}
            className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
            style={{ color: activeTab === 'servicos' ? 'var(--studio-primary)' : '#71717a' }}
          >
            <Briefcase className="h-5 w-5" />
            Serviços
          </button>
          <button
            type="button"
            onClick={() => selectTab('horarios')}
            className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
            style={{ color: activeTab === 'horarios' ? 'var(--studio-primary)' : '#71717a' }}
          >
            <Clock className="h-5 w-5" />
            Horários
          </button>
          <button
            type="button"
            onClick={() => selectTab('config')}
            className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
            style={{ color: activeTab === 'config' ? 'var(--studio-primary)' : '#71717a' }}
          >
            <Settings className="h-5 w-5" />
            Ajustes
          </button>
        </div>
      </nav>
    </div>
  );
}
