import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Loader2,
  LogOut,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { PwaInstallBanner } from '../components/PwaInstallBanner';
import { MasterBillingConfigModal } from '../components/master/MasterBillingConfigModal';
import { MasterLoginGate } from '../components/master/MasterLoginGate';
import { MasterNewStudioModal } from '../components/master/MasterNewStudioModal';
import { MasterStudioDrawer } from '../components/master/MasterStudioDrawer';
import { useAuth } from '../context/AuthContext';
import { useDynamicPwaMeta } from '../hooks/useDynamicPwaMeta';
import { isSuperAdminEmail } from '../lib/adminAccess';
import {
  callSuperAdminObterConfigBilling,
  fetchAllAssinaturasMaster,
  fetchAllStudiosMaster,
} from '../lib/saasApi';
import {
  calcularStatusAssinatura,
  formatCentavosBRL,
  formatDateBR,
  getStatusFinanceiroMeta,
  getTodayBrtISO,
} from '../lib/saasBilling';
import type {
  SaasAssinatura,
  SaasConfigBilling,
  SaasStatusFinanceiro,
  Studio,
} from '../types/domain';

type FilterStatus = 'todos' | 'ativo' | 'prorrogacao' | 'bloqueado' | 'sem_assinatura';

const DEFAULT_BILLING_CONFIG: SaasConfigBilling = {
  infinitepayHandle: '',
  whatsappSuporte: '',
  diasProrrogacaoPadrao: 10,
  valorMensalPadraoCentavos: 9900,
  webhookUrl: '',
  apiKeyConfigurada: false,
};

export function SuperAdminDashboard() {
  const { user, logout } = useAuth();
  const isSuperAdmin = isSuperAdminEmail(user?.email);

  useDynamicPwaMeta({ kind: 'super_admin' }, null, 'master');

  const [studios, setStudios] = useState<Studio[]>([]);
  const [assinaturas, setAssinaturas] = useState<Record<string, SaasAssinatura>>({});
  const [billingConfig, setBillingConfig] = useState<SaasConfigBilling>(DEFAULT_BILLING_CONFIG);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState<FilterStatus>('todos');
  const [selectedStudioId, setSelectedStudioId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stList, assMap, cfg] = await Promise.all([
        fetchAllStudiosMaster(),
        fetchAllAssinaturasMaster(),
        callSuperAdminObterConfigBilling().catch(() => DEFAULT_BILLING_CONFIG),
      ]);
      setStudios(stList);
      setAssinaturas(assMap);
      setBillingConfig(cfg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados do painel Master.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isSuperAdmin) {
      void loadAll();
    }
  }, [isSuperAdmin, loadAll]);

  const rows = useMemo(() => {
    const todayBrt = getTodayBrtISO();
    return studios.map((studio) => {
      const ass = assinaturas[studio.id];
      const acesso = studio.acessoStatus || 'ativo';
      let statusFinanceiro: SaasStatusFinanceiro | 'sem_assinatura' = 'sem_assinatura';
      let diasRestantesProrrogacao = 0;

      if (ass) {
        if (acesso === 'bloqueado') {
          statusFinanceiro = 'bloqueado';
        } else if (ass.isento) {
          statusFinanceiro = 'isento';
        } else if (ass.proximoVencimento) {
          const calc = calcularStatusAssinatura({
            proximoVencimento: ass.proximoVencimento,
            diasProrrogacao: ass.diasProrrogacao,
            todayBrt,
            isento: ass.isento,
          });
          statusFinanceiro = acesso === 'aviso' ? 'prorrogacao' : calc.statusFinanceiro;
          diasRestantesProrrogacao = calc.diasRestantesProrrogacao;
        } else {
          statusFinanceiro = ass.statusFinanceiro;
        }
      }

      return { studio, ass, acesso, statusFinanceiro, diasRestantesProrrogacao };
    });
  }, [studios, assinaturas]);

  const kpis = useMemo(() => {
    const monthPrefix = getTodayBrtISO().slice(0, 7);
    let mrrCentavos = 0;
    let prorrogacao = 0;
    let bloqueados = 0;
    let ativos = 0;
    let recebidosMesCount = 0;

    for (const r of rows) {
      if (r.acesso === 'bloqueado') {
        bloqueados += 1;
      } else if (r.statusFinanceiro === 'prorrogacao') {
        prorrogacao += 1;
      } else {
        ativos += 1;
      }
      if (r.ass && !r.ass.isento && r.acesso !== 'bloqueado') {
        mrrCentavos += r.ass.valorCentavos || 0;
      }
      if (r.ass?.ultimoPagamentoEmMs) {
        const dt = new Date(r.ass.ultimoPagamentoEmMs - 3 * 60 * 60 * 1000).toISOString();
        if (dt.startsWith(monthPrefix)) {
          recebidosMesCount += 1;
        }
      }
    }

    return { total: rows.length, ativos, prorrogacao, bloqueados, mrrCentavos, recebidosMesCount };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === 'ativo' && (r.acesso !== 'ativo' || r.statusFinanceiro === 'prorrogacao')) {
        return false;
      }
      if (filter === 'prorrogacao' && r.statusFinanceiro !== 'prorrogacao') {
        return false;
      }
      if (filter === 'bloqueado' && r.acesso !== 'bloqueado') {
        return false;
      }
      if (filter === 'sem_assinatura' && r.statusFinanceiro !== 'sem_assinatura') {
        return false;
      }
      if (!term) return true;
      return (
        r.studio.nome.toLowerCase().includes(term) ||
        r.studio.slug.toLowerCase().includes(term) ||
        (r.studio.dominioProprio || '').toLowerCase().includes(term) ||
        (r.ass?.contatoDonaEmail || '').toLowerCase().includes(term)
      );
    });
  }, [rows, filter, searchTerm]);

  const selectedStudio = studios.find((s) => s.id === selectedStudioId) || null;

  if (!isSuperAdmin) {
    return <MasterLoginGate />;
  }

  return (
    <div className="min-h-dvh bg-[#FAF8F6] pb-14 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-zinc-900">
                Agenda na Bio · Master
              </h1>
              <p className="text-xs text-zinc-500">
                Gestão SaaS · Prorrogação 10 dias · InfinitePay
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowConfigModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
            >
              <Settings className="h-3.5 w-3.5" />
              Config. InfinitePay
            </button>
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Novo Estúdio
            </button>
            <button
              type="button"
              onClick={logout}
              title="Sair"
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-6 sm:px-6">
        <PwaInstallBanner studioName="Agenda na Bio" mode="master" compact />
        {!loading && (!billingConfig.apiKeyConfigurada || !billingConfig.infinitepayHandle) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold">Finalize a configuração da InfinitePay</p>
                <p className="mt-0.5 text-amber-900">
                  {!billingConfig.apiKeyConfigurada && 'Falta INFINITEPAY_API_KEY no servidor. '}
                  {!billingConfig.infinitepayHandle &&
                    'Informe sua InfiniteTag (handle) para ativar links automáticos.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowConfigModal(true)}
              className="rounded-xl bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
            >
              Configurar agora
            </button>
          </div>
        )}

        {/* KPIs */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-medium text-zinc-500">MRR ativo</p>
            <p className="mt-1 text-xl font-bold text-zinc-900">
              {formatCentavosBRL(kpis.mrrCentavos)}
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-medium text-zinc-500">Pagos no mês</p>
            <p className="mt-1 text-xl font-bold text-emerald-700">{kpis.recebidosMesCount}</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-medium text-zinc-500">Em prorrogação</p>
            <p className="mt-1 text-xl font-bold text-amber-600">{kpis.prorrogacao}</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-medium text-zinc-500">Bloqueados</p>
            <p className="mt-1 text-xl font-bold text-red-600">{kpis.bloqueados}</p>
          </div>
          <div className="col-span-2 rounded-2xl border border-zinc-200 bg-white p-4 sm:col-span-1">
            <p className="text-[11px] font-medium text-zinc-500">Total de estúdios</p>
            <p className="mt-1 text-xl font-bold text-zinc-900">{kpis.total}</p>
          </div>
        </section>

        {/* Busca e Filtros */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar estúdio, slug, domínio ou e-mail..."
              className="w-full rounded-xl border border-zinc-300 bg-white py-2.5 pr-3.5 pl-10 text-sm outline-none focus:border-zinc-900"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['todos', 'Todos'],
                ['ativo', 'Ativos'],
                ['prorrogacao', 'Prorrogação'],
                ['bloqueado', 'Bloqueados'],
                ['sem_assinatura', 'Configurar'],
              ] as Array<[FilterStatus, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  filter === key
                    ? 'bg-zinc-900 text-white'
                    : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {error && (
          <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        {/* Lista de Clientes */}
        {loading ? (
          <div className="flex items-center justify-center rounded-3xl border border-zinc-200 bg-white py-14 text-sm text-zinc-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Carregando clientes...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="rounded-3xl border border-zinc-200 bg-white py-12 text-center text-sm text-zinc-500">
            Nenhum estúdio encontrado com este filtro.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRows.map(({ studio, ass, statusFinanceiro, diasRestantesProrrogacao }) => {
              const badge =
                statusFinanceiro === 'sem_assinatura'
                  ? {
                      label: 'Configurar assinatura',
                      badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-300',
                    }
                  : getStatusFinanceiroMeta(statusFinanceiro);

              const publicHref = studio.dominioProprio
                ? `https://${studio.dominioProprio}/`
                : `/${studio.slug}`;
              const adminHref = studio.dominioProprio
                ? `https://${studio.dominioProprio}/admin`
                : `/${studio.slug}/admin`;

              return (
                <div
                  key={studio.id}
                  className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-bold text-zinc-900">{studio.nome}</h2>
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.badgeClass}`}
                      >
                        {badge.label}
                        {statusFinanceiro === 'prorrogacao' && diasRestantesProrrogacao > 0
                          ? ` (${diasRestantesProrrogacao}d rest.)`
                          : ''}
                      </span>
                      {studio.acessoBloquearBio ? (
                        <span className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium text-zinc-600">
                          Bloqueia Bio
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium text-zinc-500">
                          Mantém Bio no ar
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500">
                      /{studio.slug}
                      {studio.dominioProprio ? ` · ${studio.dominioProprio}` : ''}
                      {ass ? ` · ${ass.plano} · ${formatCentavosBRL(ass.valorCentavos)}` : ''}
                      {ass?.proximoVencimento ? ` · Venc. ${formatDateBR(ass.proximoVencimento)}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={publicHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                    >
                      Bio
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href={adminHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                    >
                      Admin
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setSelectedStudioId(studio.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Gerenciar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {selectedStudio && (
        <MasterStudioDrawer
          studio={selectedStudio}
          assinatura={assinaturas[selectedStudio.id]}
          defaultValorCentavos={billingConfig.valorMensalPadraoCentavos}
          defaultDiasProrrogacao={billingConfig.diasProrrogacaoPadrao}
          onClose={() => setSelectedStudioId(null)}
          onUpdated={loadAll}
        />
      )}

      {showNewModal && (
        <MasterNewStudioModal
          defaultValorCentavos={billingConfig.valorMensalPadraoCentavos}
          defaultDiasProrrogacao={billingConfig.diasProrrogacaoPadrao}
          onClose={() => setShowNewModal(false)}
          onCreated={loadAll}
        />
      )}

      {showConfigModal && (
        <MasterBillingConfigModal
          config={billingConfig}
          onClose={() => setShowConfigModal(false)}
          onSaved={loadAll}
        />
      )}
    </div>
  );
}
