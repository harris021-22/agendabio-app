import { useEffect, useState } from 'react';
import { ShieldCheck, Store } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AdminBottomNav } from '../components/admin/AdminBottomNav';
import { CaixaLinearPanel, type CaixaEntry } from '../components/caixa/CaixaLinearPanel';
import {
  buildSeedEstudioEntries,
  buildSeedMasterEntries,
} from '../lib/caixaDemoSeeds';
import { applyStudioTheme } from '../lib/theme';

export function DemoCaixaPreview() {
  const location = useLocation();
  const navigate = useNavigate();
  const visao = new URLSearchParams(location.search).get('visao') === 'master' ? 'master' : 'admin';

  const [estudioEntries, setEstudioEntries] = useState<CaixaEntry[]>(() =>
    buildSeedEstudioEntries()
  );
  const [estudioSaldoInicial, setEstudioSaldoInicial] = useState(85000);
  const [masterEntries, setMasterEntries] = useState<CaixaEntry[]>(() =>
    buildSeedMasterEntries()
  );
  const [masterSaldoInicial, setMasterSaldoInicial] = useState(32000);

  useEffect(() => {
    if (visao === 'master') {
      applyStudioTheme({ primaria: '#18181b', secundaria: '#f4f4f5', fundo: '#FAF8F6' });
    } else {
      applyStudioTheme({ primaria: '#1B1815', secundaria: '#DFC286', fundo: '#F4EDE3' });
    }
  }, [visao]);

  const setVisao = (next: 'admin' | 'master') => {
    const params = new URLSearchParams(location.search);
    if (next === 'master') params.set('visao', 'master');
    else params.delete('visao');
    const qs = params.toString();
    navigate({ pathname: location.pathname, search: qs ? `?${qs}` : '' }, { replace: true });
  };

  return (
    <div className={visao === 'admin' ? 'min-h-dvh pb-24' : 'min-h-dvh pb-14'}>
      {/* Barra de prévia (alternar entre Administradora e Master) */}
      <div className="sticky top-0 z-40 border-b border-black/10 bg-zinc-950 px-3 py-2 text-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-wide text-zinc-300">
            Prévia visual · Fluxo de Caixa Linear (dados fictícios)
          </span>
          <div className="inline-flex rounded-xl bg-zinc-800 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setVisao('admin')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 transition ${
                visao === 'admin' ? 'bg-white text-zinc-950' : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              Painel Administradora
            </button>
            <button
              type="button"
              onClick={() => setVisao('master')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 transition ${
                visao === 'master' ? 'bg-white text-zinc-950' : 'text-zinc-300 hover:text-white'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Painel Master (SaaS)
            </button>
          </div>
        </div>
      </div>

      {/* Header contextual */}
      <header className="border-b border-zinc-200 bg-white/90">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <div>
            <p className="text-sm font-bold text-zinc-900">
              {visao === 'master' ? 'Agenda na Bio · Master' : 'Studio Gabriela Cordeiro'}
            </p>
            <p className="text-xs text-zinc-500">
              {visao === 'master'
                ? 'Financeiro SaaS · Caixa Linear'
                : 'Painel da administradora · Aba Caixa'}
            </p>
          </div>
          <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-600">
            Somente demonstração
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-5">
        {visao === 'admin' ? (
          <CaixaLinearPanel
            context="estudio"
            title="Caixa do estúdio"
            subtitle="Entradas automáticas dos atendimentos concluídos + lançamentos manuais, histórico mensal e previsão."
            entries={estudioEntries}
            saldoInicialCentavos={estudioSaldoInicial}
            onAddEntry={(entry) =>
              setEstudioEntries((prev) => [
                ...prev,
                { ...entry, id: `est-m-${Date.now()}`, origem: 'manual' },
              ])
            }
            onDeleteEntry={(id) =>
              setEstudioEntries((prev) => prev.filter((e) => e.id !== id))
            }
            onToggleStatus={(id, nextStatus) =>
              setEstudioEntries((prev) =>
                prev.map((e) => (e.id === id ? { ...e, status: nextStatus } : e))
              )
            }
            onUpdateSaldoInicial={setEstudioSaldoInicial}
          />
        ) : (
          <CaixaLinearPanel
            context="master"
            title="Fluxo de caixa SaaS"
            subtitle="Mensalidades InfinitePay, setups, custos de infra, histórico mensal e projeção de recorrência."
            entries={masterEntries}
            saldoInicialCentavos={masterSaldoInicial}
            onAddEntry={(entry) =>
              setMasterEntries((prev) => [
                ...prev,
                { ...entry, id: `mst-m-${Date.now()}`, origem: 'manual' },
              ])
            }
            onDeleteEntry={(id) =>
              setMasterEntries((prev) => prev.filter((e) => e.id !== id))
            }
            onToggleStatus={(id, nextStatus) =>
              setMasterEntries((prev) =>
                prev.map((e) => (e.id === id ? { ...e, status: nextStatus } : e))
              )
            }
            onUpdateSaldoInicial={setMasterSaldoInicial}
          />
        )}
      </main>

      {visao === 'admin' && (
        <AdminBottomNav
          activeTab="caixa"
          onSelectTab={() => {}}
          ariaLabel="Prévia da navegação administrativa com Agenda em círculo central"
        />
      )}
    </div>
  );
}
