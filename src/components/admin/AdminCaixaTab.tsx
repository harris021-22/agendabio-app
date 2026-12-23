import { useEffect, useMemo, useState } from 'react';
import {
  CaixaLinearPanel,
  type CaixaEntry,
  type CaixaStatus,
} from '../caixa/CaixaLinearPanel';
import { useTenant } from '../../context/TenantContext';
import {
  addStudioCaixaEntry,
  deleteStudioCaixaEntry,
  mapAgendamentosToCaixaEntries,
  subscribeStudioAgendamentosForCaixa,
  subscribeStudioCaixaManual,
  updateStudioCaixaEntryStatus,
} from '../../lib/caixaApi';
import { buildSeedEstudioEntries } from '../../lib/caixaDemoSeeds';
import { getTodayBrtISO } from '../../lib/slots';
import type { Agendamento, Studio } from '../../types/domain';

interface AdminCaixaTabProps {
  studio: Studio;
  isDemo?: boolean;
}

export function AdminCaixaTab({ studio, isDemo = false }: AdminCaixaTabProps) {
  const { atualizarStudio } = useTenant();
  const todayIso = getTodayBrtISO();

  // Estado em memória quando estiver em modo demonstração (/demo, /demo/apresentacao)
  const [demoEntries, setDemoEntries] = useState<CaixaEntry[]>(() =>
    buildSeedEstudioEntries()
  );
  const [demoSaldoInicial, setDemoSaldoInicial] = useState<number>(85000);

  // Estado real do Firestore
  const [manualEntries, setManualEntries] = useState<CaixaEntry[]>([]);
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([]);
  const [loadingManual, setLoadingManual] = useState(!isDemo);
  const [loadingAg, setLoadingAg] = useState(!isDemo);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (isDemo) return;
    setLoadingManual(true);
    setLoadingAg(true);
    setLoadError(null);

    const unsubManual = subscribeStudioCaixaManual(
      studio.id,
      (items) => {
        setManualEntries(items);
        setLoadingManual(false);
      },
      (err) => {
        setLoadError(err.message || 'Erro ao carregar lançamentos manuais do caixa.');
        setLoadingManual(false);
      }
    );

    const unsubAg = subscribeStudioAgendamentosForCaixa(
      studio.id,
      (items) => {
        setAgendamentos(items);
        setLoadingAg(false);
      },
      (err) => {
        setLoadError(err.message || 'Erro ao carregar atendimentos para o caixa.');
        setLoadingAg(false);
      }
    );

    return () => {
      unsubManual();
      unsubAg();
    };
  }, [studio.id, isDemo]);

  const entries = useMemo(() => {
    if (isDemo) return demoEntries;
    const autoEntries = mapAgendamentosToCaixaEntries(agendamentos, todayIso);
    return [...autoEntries, ...manualEntries];
  }, [isDemo, demoEntries, agendamentos, manualEntries, todayIso]);

  const saldoInicialCentavos = isDemo
    ? demoSaldoInicial
    : Number(studio.caixaSaldoInicialCentavos ?? 0);

  return (
    <div className="space-y-3">
      {loadError && (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {loadError}
        </p>
      )}
      <CaixaLinearPanel
        context="estudio"
        title="Caixa do estúdio"
        subtitle="Entradas automáticas dos atendimentos, previsões futuras e lançamentos manuais."
        entries={entries}
        saldoInicialCentavos={saldoInicialCentavos}
        loading={!isDemo && (loadingManual || loadingAg)}
        onAddEntry={async (entry) => {
          if (isDemo) {
            setDemoEntries((prev) => [
              ...prev,
              { ...entry, id: `est-m-${Date.now()}`, origem: 'manual' },
            ]);
            return;
          }
          await addStudioCaixaEntry(studio.id, entry);
        }}
        onDeleteEntry={async (id) => {
          if (isDemo) {
            setDemoEntries((prev) => prev.filter((e) => e.id !== id));
            return;
          }
          await deleteStudioCaixaEntry(studio.id, id);
        }}
        onToggleStatus={async (id, nextStatus: CaixaStatus) => {
          if (isDemo) {
            setDemoEntries((prev) =>
              prev.map((e) => (e.id === id ? { ...e, status: nextStatus } : e))
            );
            return;
          }
          await updateStudioCaixaEntryStatus(studio.id, id, nextStatus);
        }}
        onUpdateSaldoInicial={async (nextCentavos) => {
          if (isDemo) {
            setDemoSaldoInicial(nextCentavos);
            return;
          }
          await atualizarStudio({ caixaSaldoInicialCentavos: nextCentavos });
        }}
      />
    </div>
  );
}
