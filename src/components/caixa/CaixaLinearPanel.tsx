import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { formatCentavosBRL, formatDateBR, getTodayBrtISO } from '../../lib/saasBilling';
import { addDaysBrtISO } from '../../lib/slots';

export type CaixaTipo = 'entrada' | 'saida';
export type CaixaMetodo = 'pix' | 'cartao' | 'dinheiro' | 'infinitepay' | 'transferencia';
export type CaixaOrigem = 'automatico' | 'manual';
export type CaixaStatus = 'realizado' | 'previsto';
export type CaixaContext = 'estudio' | 'master';
export type CaixaPeriodo = 'hoje' | '7d' | 'mes';

export interface CaixaEntry {
  id: string;
  data: string; // YYYY-MM-DD
  hora: string; // HH:mm
  tipo: CaixaTipo;
  descricao: string;
  categoria: string;
  metodo: CaixaMetodo;
  valorCentavos: number;
  origem: CaixaOrigem;
  status?: CaixaStatus; // default: 'realizado'
}

interface CaixaEntryWithBalance extends CaixaEntry {
  resolvedStatus: CaixaStatus;
  saldoAposCentavos: number;
}

interface DailyPoint {
  data: string;
  labelShort: string;
  entradas: number;
  saidas: number;
  saldoFinal: number;
  hasPrevisto: boolean;
  allPrevisto: boolean;
}

const METODO_LABELS: Record<CaixaMetodo, string> = {
  pix: 'Pix',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
  infinitepay: 'InfinitePay',
  transferencia: 'Transferência',
};

const CATEGORIAS_BY_CONTEXT: Record<CaixaContext, Record<CaixaTipo, string[]>> = {
  estudio: {
    entrada: ['Atendimento', 'Sinal', 'Pacote / Manutenção', 'Produto', 'Outra entrada'],
    saida: ['Insumos', 'Aluguel / Sala', 'Energia / Água', 'Marketing / Tráfego', 'Equipamento', 'Retirada', 'Outra saída'],
  },
  master: {
    entrada: ['Mensalidade SaaS', 'Setup / Implantação', 'Domínio próprio', 'Serviço extra', 'Outra entrada'],
    saida: ['Infraestrutura / Firebase', 'Domínio / Hospedagem', 'Anúncios / Tráfego', 'Impostos / Taxas', 'Retirada / Pró-labore', 'Outra saída'],
  },
};

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function addMonthsKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month0 = Number(mStr) - 1;
  const total = year * 12 + month0 + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
}

export function getDaysInMonthKey(monthKey: string): number {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month1 = Number(mStr);
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

export function getMonthDateClamped(monthKey: string, day: number): string {
  const maxDay = getDaysInMonthKey(monthKey);
  const clamped = Math.max(1, Math.min(maxDay, day));
  return `${monthKey}-${String(clamped).padStart(2, '0')}`;
}

function formatMonthLabelPt(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const monthIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
  return `${MONTH_NAMES_PT[monthIdx]} ${yStr}`;
}

function formatDayShort(isoDate: string): string {
  const [, m, d] = isoDate.split('-');
  return `${d}/${m}`;
}

function formatDateHeading(isoDate: string, todayIso: string): string {
  const yesterdayIso = addDaysBrtISO(todayIso, -1);
  const tomorrowIso = addDaysBrtISO(todayIso, 1);
  if (isoDate === todayIso) return `Hoje · ${formatDateBR(isoDate)}`;
  if (isoDate === yesterdayIso) return `Ontem · ${formatDateBR(isoDate)}`;
  if (isoDate === tomorrowIso) return `Amanhã · ${formatDateBR(isoDate)}`;
  const dt = new Date(`${isoDate}T12:00:00-03:00`);
  const weekday = dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
  return `${weekday.charAt(0).toUpperCase() + weekday.slice(1)} · ${formatDateBR(isoDate)}`;
}

function parseCurrencyToCentavos(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, '');
  if (!cleaned) return 0;
  // Aceita tanto "120,50" quanto "120.50" ou "1.200,50"
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const val = Number(normalized);
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.round(val * 100);
}

function parseSignedCurrencyToCentavos(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const isNegative = trimmed.startsWith('-') || trimmed.startsWith('−');
  const cleaned = trimmed.replace(/[^\d.,]/g, '');
  if (!cleaned) return null;
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const val = Number(normalized);
  if (!Number.isFinite(val)) return null;
  const centavos = Math.round(val * 100);
  return isNegative ? -centavos : centavos;
}

function formatCentavosInputValue(centavos: number): string {
  return (centavos / 100).toFixed(2).replace('.', ',');
}

interface CaixaLinearPanelProps {
  context: CaixaContext;
  title: string;
  subtitle: string;
  entries: CaixaEntry[];
  saldoInicialCentavos: number;
  loading?: boolean;
  onAddEntry: (entry: Omit<CaixaEntry, 'id' | 'origem'>) => Promise<void> | void;
  onDeleteEntry: (id: string) => Promise<void> | void;
  onToggleStatus?: (id: string, nextStatus: CaixaStatus) => Promise<void> | void;
  onUpdateSaldoInicial?: (saldoInicialCentavos: number) => Promise<void> | void;
}

export function CaixaLinearPanel({
  context,
  title,
  subtitle,
  entries,
  saldoInicialCentavos,
  loading = false,
  onAddEntry,
  onDeleteEntry,
  onToggleStatus,
  onUpdateSaldoInicial,
}: CaixaLinearPanelProps) {
  const todayIso = getTodayBrtISO();
  const currentMonthKey = todayIso.slice(0, 7);
  const [periodo, setPeriodo] = useState<CaixaPeriodo>('mes');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(currentMonthKey);
  const [filtroTipo, setFiltroTipo] = useState<'todos' | CaixaTipo>('todos');
  const [busca, setBusca] = useState('');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [modalTipo, setModalTipo] = useState<CaixaTipo | null>(null);
  const [saldoModalOpen, setSaldoModalOpen] = useState(false);
  const [formSaldoInicial, setFormSaldoInicial] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyEntryId, setBusyEntryId] = useState<string | null>(null);

  // Estado do formulário modal
  const [formDesc, setFormDesc] = useState('');
  const [formValor, setFormValor] = useState('');
  const [formCategoria, setFormCategoria] = useState('');
  const [formMetodo, setFormMetodo] = useState<CaixaMetodo>(
    context === 'master' ? 'infinitepay' : 'pix'
  );
  const [formData, setFormData] = useState(todayIso);
  const [formPrevisto, setFormPrevisto] = useState(false);

  const monthRelation: 'past' | 'current' | 'future' =
    selectedMonthKey < currentMonthKey
      ? 'past'
      : selectedMonthKey > currentMonthKey
        ? 'future'
        : 'current';

  const openModal = (tipo: CaixaTipo) => {
    const isFutureView = periodo === 'mes' && monthRelation === 'future';
    setActionError(null);
    setModalTipo(tipo);
    setFormDesc('');
    setFormValor('');
    setFormCategoria(CATEGORIAS_BY_CONTEXT[context][tipo][0]);
    setFormMetodo(
      tipo === 'entrada' ? (context === 'master' ? 'infinitepay' : 'pix') : 'pix'
    );
    setFormData(isFutureView ? `${selectedMonthKey}-10` : todayIso);
    setFormPrevisto(isFutureView);
  };

  const openSaldoModal = () => {
    setActionError(null);
    setFormSaldoInicial(formatCentavosInputValue(saldoInicialCentavos));
    setSaldoModalOpen(true);
  };

  const handleSubmitSaldoModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateSaldoInicial || saving) return;
    const parsed = parseSignedCurrencyToCentavos(formSaldoInicial);
    if (parsed === null) {
      setActionError('Informe um valor numérico válido para o saldo inicial.');
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await onUpdateSaldoInicial(parsed);
      setSaldoModalOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao salvar saldo inicial.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTipo || saving) return;
    const valorCentavos = parseCurrencyToCentavos(formValor);
    if (!formDesc.trim() || valorCentavos <= 0) {
      setActionError('Preencha a descrição e um valor maior que zero.');
      return;
    }
    const now = new Date();
    const hora = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const finalData = formData || todayIso;
    setSaving(true);
    setActionError(null);
    try {
      await onAddEntry({
        data: finalData,
        hora,
        tipo: modalTipo,
        descricao: formDesc.trim(),
        categoria: formCategoria || CATEGORIAS_BY_CONTEXT[context][modalTipo][0],
        metodo: formMetodo,
        valorCentavos,
        status: formPrevisto ? 'previsto' : 'realizado',
      });
      if (periodo === 'mes' && finalData.slice(0, 7) !== selectedMonthKey) {
        setSelectedMonthKey(finalData.slice(0, 7));
        setSelectedDay(null);
      }
      setModalTipo(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao salvar lançamento.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEntryStatus = async (id: string, nextStatus: CaixaStatus) => {
    if (!onToggleStatus || busyEntryId) return;
    setBusyEntryId(id);
    setActionError(null);
    try {
      await onToggleStatus(id, nextStatus);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao atualizar lançamento.');
    } finally {
      setBusyEntryId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (busyEntryId) return;
    setBusyEntryId(id);
    setActionError(null);
    try {
      await onDeleteEntry(id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao remover lançamento.');
    } finally {
      setBusyEntryId(null);
    }
  };

  const { periodoStartIso, periodoEndIso } = useMemo(() => {
    if (periodo === 'hoje') return { periodoStartIso: todayIso, periodoEndIso: todayIso };
    if (periodo === '7d') {
      return { periodoStartIso: addDaysBrtISO(todayIso, -6), periodoEndIso: todayIso };
    }
    const endDay = String(getDaysInMonthKey(selectedMonthKey)).padStart(2, '0');
    return {
      periodoStartIso: `${selectedMonthKey}-01`,
      periodoEndIso: `${selectedMonthKey}-${endDay}`,
    };
  }, [periodo, todayIso, selectedMonthKey]);

  const {
    saldoAberturaPeriodoCentavos,
    saldoRealizadoAtualCentavos,
    saldoFechamentoPeriodoCentavos,
    entradasRealizadas,
    saidasRealizadas,
    entradasPrevistas,
    saidasPrevistas,
    countEntradasRealizadas,
    countSaidasRealizadas,
    countEntradasPrevistas,
    countSaidasPrevistas,
    entriesWithBalanceDesc,
    dailySeries,
    chartHasForecast,
  } = useMemo(() => {
    const sortedAsc = [...entries].sort((a, b) =>
      `${a.data} ${a.hora}`.localeCompare(`${b.data} ${b.hora}`)
    );

    let runningProj = saldoInicialCentavos;
    let runningRealized = saldoInicialCentavos;

    const allWithBal: CaixaEntryWithBalance[] = sortedAsc.map((entry) => {
      const resolvedStatus: CaixaStatus = entry.status === 'previsto' ? 'previsto' : 'realizado';
      const delta = entry.tipo === 'entrada' ? entry.valorCentavos : -entry.valorCentavos;
      runningProj += delta;
      if (resolvedStatus === 'realizado') {
        runningRealized += delta;
      }
      return {
        ...entry,
        resolvedStatus,
        saldoAposCentavos: runningProj,
      };
    });

    const beforePeriod = allWithBal.filter((e) => e.data < periodoStartIso);
    const abertura =
      beforePeriod.length > 0
        ? beforePeriod[beforePeriod.length - 1].saldoAposCentavos
        : saldoInicialCentavos;

    const inPeriodAsc = allWithBal.filter(
      (e) => e.data >= periodoStartIso && e.data <= periodoEndIso
    );

    const closing =
      inPeriodAsc.length > 0 ? inPeriodAsc[inPeriodAsc.length - 1].saldoAposCentavos : abertura;

    let entReal = 0;
    let saiReal = 0;
    let entPrev = 0;
    let saiPrev = 0;
    let cEntReal = 0;
    let cSaiReal = 0;
    let cEntPrev = 0;
    let cSaiPrev = 0;

    const byDay = new Map<
      string,
      {
        entradas: number;
        saidas: number;
        saldoFinal: number;
        hasPrevisto: boolean;
        hasRealizado: boolean;
      }
    >();

    for (const e of inPeriodAsc) {
      const isPrev = e.resolvedStatus === 'previsto';
      if (e.tipo === 'entrada') {
        if (isPrev) {
          entPrev += e.valorCentavos;
          cEntPrev += 1;
        } else {
          entReal += e.valorCentavos;
          cEntReal += 1;
        }
      } else if (isPrev) {
        saiPrev += e.valorCentavos;
        cSaiPrev += 1;
      } else {
        saiReal += e.valorCentavos;
        cSaiReal += 1;
      }

      const cur = byDay.get(e.data) || {
        entradas: 0,
        saidas: 0,
        saldoFinal: e.saldoAposCentavos,
        hasPrevisto: false,
        hasRealizado: false,
      };
      if (e.tipo === 'entrada') cur.entradas += e.valorCentavos;
      else cur.saidas += e.valorCentavos;
      cur.saldoFinal = e.saldoAposCentavos;
      if (isPrev) cur.hasPrevisto = true;
      else cur.hasRealizado = true;
      byDay.set(e.data, cur);
    }

    const sortedDays = Array.from(byDay.keys()).sort();
    const series: DailyPoint[] = sortedDays.map((d) => {
      const v = byDay.get(d)!;
      return {
        data: d,
        labelShort: formatDayShort(d),
        entradas: v.entradas,
        saidas: v.saidas,
        saldoFinal: v.saldoFinal,
        hasPrevisto: v.hasPrevisto,
        allPrevisto: v.hasPrevisto && !v.hasRealizado,
      };
    });

    return {
      saldoAberturaPeriodoCentavos: abertura,
      saldoRealizadoAtualCentavos: runningRealized,
      saldoFechamentoPeriodoCentavos: closing,
      entradasRealizadas: entReal,
      saidasRealizadas: saiReal,
      entradasPrevistas: entPrev,
      saidasPrevistas: saiPrev,
      countEntradasRealizadas: cEntReal,
      countSaidasRealizadas: cSaiReal,
      countEntradasPrevistas: cEntPrev,
      countSaidasPrevistas: cSaiPrev,
      entriesWithBalanceDesc: [...inPeriodAsc].reverse(),
      dailySeries: series,
      chartHasForecast: series.some((d) => d.hasPrevisto),
    };
  }, [entries, saldoInicialCentavos, periodoStartIso, periodoEndIso]);

  const resultadoRealizado = entradasRealizadas - saidasRealizadas;
  const resultadoPrevisto = entradasPrevistas - saidasPrevistas;

  // Filtro de busca e tipo sobre o extrato
  const filteredEntries = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return entriesWithBalanceDesc.filter((e) => {
      if (filtroTipo !== 'todos' && e.tipo !== filtroTipo) return false;
      if (selectedDay && e.data !== selectedDay) return false;
      if (!q) return true;
      return (
        e.descricao.toLowerCase().includes(q) ||
        e.categoria.toLowerCase().includes(q) ||
        METODO_LABELS[e.metodo].toLowerCase().includes(q)
      );
    });
  }, [entriesWithBalanceDesc, filtroTipo, selectedDay, busca]);

  // Agrupa por data mantendo a ordem cronológica decrescente
  const groupedEntries = useMemo(() => {
    const groups: Array<{ data: string; items: CaixaEntryWithBalance[] }> = [];
    for (const item of filteredEntries) {
      const last = groups[groups.length - 1];
      if (!last || last.data !== item.data) {
        groups.push({ data: item.data, items: [item] });
      } else {
        last.items.push(item);
      }
    }
    return groups;
  }, [filteredEntries]);

  // Geometria do gráfico linear SVG
  const chart = useMemo(() => {
    const width = 620;
    const height = 180;
    const padX = 28;
    const padTop = 20;
    const padBottom = 30;
    const innerW = width - padX * 2;
    const innerH = height - padTop - padBottom;

    if (dailySeries.length === 0) return null;

    const vals = dailySeries.map((p) => p.saldoFinal);
    const minRaw = Math.min(...vals);
    const maxRaw = Math.max(...vals);
    const spread = Math.max(10000, maxRaw - minRaw); // evita divisão por zero
    const minV = minRaw - spread * 0.14;
    const maxV = maxRaw + spread * 0.14;

    const coords = dailySeries.map((pt, idx) => {
      const x =
        dailySeries.length === 1
          ? width / 2
          : padX + (idx / (dailySeries.length - 1)) * innerW;
      const y = padTop + (1 - (pt.saldoFinal - minV) / (maxV - minV)) * innerH;
      return { ...pt, x, y };
    });

    const segments = coords.slice(1).map((to, idx) => {
      const from = coords[idx];
      const isForecastSeg = from.hasPrevisto || to.hasPrevisto;
      return { from, to, isForecastSeg };
    });

    const realizedCoords = coords.filter((c) => !c.hasPrevisto);
    const realizedAreaPath =
      realizedCoords.length >= 2
        ? `${realizedCoords
            .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
            .join(' ')} L ${realizedCoords[realizedCoords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${realizedCoords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
        : null;

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const fullAreaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`;

    return {
      width,
      height,
      padTop,
      innerH,
      coords,
      segments,
      realizedAreaPath,
      fullAreaPath,
      minV,
      maxV,
    };
  }, [dailySeries]);

  const activePoint = useMemo(() => {
    if (!dailySeries.length) return null;
    if (selectedDay) {
      const found = dailySeries.find((d) => d.data === selectedDay);
      if (found) return found;
    }
    return dailySeries[dailySeries.length - 1];
  }, [dailySeries, selectedDay]);

  return (
    <div className="space-y-4">
      {/* Cabeçalho + Ações rápidas */}
      <div className="flex flex-col gap-3 rounded-3xl border border-zinc-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-zinc-900">{title}</h2>
          <p className="text-xs text-zinc-500">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onUpdateSaldoInicial && (
            <button
              type="button"
              onClick={openSaldoModal}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
              title="Editar saldo inicial do caixa"
            >
              <Pencil className="h-3.5 w-3.5" />
              Saldo inicial
            </button>
          )}
          <button
            type="button"
            onClick={() => openModal('entrada')}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 sm:flex-none"
          >
            <Plus className="h-4 w-4" />
            Entrada
          </button>
          <button
            type="button"
            onClick={() => openModal('saida')}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 sm:flex-none"
          >
            <Minus className="h-4 w-4" />
            Saída
          </button>
        </div>
      </div>

      {actionError && !modalTipo && !saldoModalOpen && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="shrink-0 font-semibold underline"
          >
            Fechar
          </button>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 rounded-3xl border border-zinc-200 bg-white py-10 text-xs font-medium text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Sincronizando lançamentos do caixa...
        </div>
      )}

      {/* Seletor de período + Navegação de meses */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-fit rounded-2xl border border-zinc-200 bg-white p-1 text-xs font-semibold">
          {(
            [
              ['hoje', 'Hoje'],
              ['7d', '7 dias'],
              ['mes', 'Mensal'],
            ] as Array<[CaixaPeriodo, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setPeriodo(id);
                setSelectedDay(null);
              }}
              className={`rounded-xl px-3.5 py-1.5 transition ${
                periodo === id
                  ? 'text-white shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
              style={
                periodo === id
                  ? { backgroundColor: 'var(--studio-primary)', color: 'var(--studio-primary-fg)' }
                  : undefined
              }
            >
              {label}
            </button>
          ))}
        </div>

        {periodo === 'mes' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-2xl border border-zinc-200 bg-white p-1">
              <button
                type="button"
                aria-label="Mês anterior"
                onClick={() => {
                  setSelectedMonthKey((cur) => addMonthsKey(cur, -1));
                  setSelectedDay(null);
                }}
                className="rounded-xl p-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="flex min-w-[168px] items-center justify-center gap-2 px-2">
                <span className="text-xs font-bold text-zinc-900">
                  {formatMonthLabelPt(selectedMonthKey)}
                </span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                    monthRelation === 'past'
                      ? 'bg-zinc-100 text-zinc-600'
                      : monthRelation === 'future'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {monthRelation === 'past'
                    ? 'Passado'
                    : monthRelation === 'future'
                      ? 'Previsão'
                      : 'Atual'}
                </span>
              </div>

              <button
                type="button"
                aria-label="Próximo mês"
                onClick={() => {
                  setSelectedMonthKey((cur) => addMonthsKey(cur, 1));
                  setSelectedDay(null);
                }}
                className="rounded-xl p-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {selectedMonthKey !== currentMonthKey && (
              <button
                type="button"
                onClick={() => {
                  setSelectedMonthKey(currentMonthKey);
                  setSelectedDay(null);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
              >
                <RotateCcw className="h-3 w-3" />
                Voltar ao mês atual
              </button>
            )}
          </div>
        )}
      </div>

      {/* Banner informativo em meses futuros */}
      {periodo === 'mes' && monthRelation === 'future' && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            <strong>Previsão de {formatMonthLabelPt(selectedMonthKey)}</strong> — projeção com
            base em recorrências e{' '}
            {context === 'master' ? 'mensalidades futuras.' : 'agendamentos futuros.'}
          </p>
        </div>
      )}

      {/* Cards KPI contextuais */}
      {periodo === 'mes' && monthRelation === 'past' ? (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div
            className="col-span-2 rounded-3xl p-4 shadow-xs lg:col-span-1"
            style={{
              backgroundColor: 'var(--studio-primary)',
              color: 'var(--studio-primary-fg)',
            }}
          >
            <div className="flex items-center justify-between text-[11px] font-medium opacity-80">
              <span>Saldo de fechamento</span>
              <Wallet className="h-4 w-4" />
            </div>
            <p className="tabular-nums mt-1.5 text-2xl font-bold leading-tight">
              {formatCentavosBRL(saldoFechamentoPeriodoCentavos)}
            </p>
            <p className="tabular-nums mt-1 text-[11px] opacity-80">
              Resultado do mês:{' '}
              <strong>
                {resultadoRealizado >= 0 ? '+' : ''}
                {formatCentavosBRL(resultadoRealizado)}
              </strong>
            </p>
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-4">
            <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
              <span>Entradas realizadas</span>
              <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="tabular-nums mt-1.5 text-xl font-bold text-emerald-700">
              {formatCentavosBRL(entradasRealizadas)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-400">
              {countEntradasRealizadas} lançamentos
            </p>
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-4">
            <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
              <span>Saídas realizadas</span>
              <ArrowUpRight className="h-4 w-4 text-red-600" />
            </div>
            <p className="tabular-nums mt-1.5 text-xl font-bold text-red-600">
              {formatCentavosBRL(saidasRealizadas)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-400">
              {countSaidasRealizadas} lançamentos
            </p>
          </div>

          <div className="col-span-2 rounded-3xl border border-zinc-200 bg-white p-4 lg:col-span-1">
            <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
              <span>Saldo inicial do mês</span>
              <TrendingUp className="h-4 w-4 text-zinc-500" />
            </div>
            <p className="tabular-nums mt-1.5 text-xl font-bold text-zinc-900">
              {formatCentavosBRL(saldoAberturaPeriodoCentavos)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-400">Transportado do mês anterior</p>
          </div>
        </section>
      ) : periodo === 'mes' && monthRelation === 'future' ? (
        <section
          className={`grid grid-cols-2 gap-3 ${
            context === 'master' ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          }`}
        >
          {context === 'master' && (
            <div className="col-span-2 rounded-3xl border border-dashed border-amber-400 bg-amber-50/70 p-4 text-zinc-900 shadow-2xs lg:col-span-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800">
                <span>Saldo projetado</span>
                <CalendarClock className="h-4 w-4 text-amber-600" />
              </div>
              <p className="tabular-nums mt-1.5 text-2xl font-bold leading-tight text-zinc-900">
                {formatCentavosBRL(saldoFechamentoPeriodoCentavos)}
              </p>
              <p className="tabular-nums mt-1 text-[11px] text-amber-900/80">
                Abertura prevista: <strong>{formatCentavosBRL(saldoAberturaPeriodoCentavos)}</strong>
              </p>
            </div>
          )}

          <div
            className={
              context === 'master'
                ? 'rounded-3xl border border-dashed border-amber-200 bg-white p-4'
                : 'col-span-2 rounded-3xl border border-dashed border-amber-400 bg-amber-50/70 p-4 text-zinc-900 shadow-2xs lg:col-span-1'
            }
          >
            <div
              className={`flex items-center justify-between text-[11px] ${
                context === 'master'
                  ? 'font-medium text-zinc-500'
                  : 'font-semibold text-amber-800'
              }`}
            >
              <span>Entradas previstas</span>
              <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
            </div>
            <p
              className={`tabular-nums mt-1.5 font-bold text-emerald-700 ${
                context === 'master' ? 'text-xl' : 'text-2xl leading-tight'
              }`}
            >
              {formatCentavosBRL(entradasPrevistas)}
            </p>
            <p
              className={`mt-1 text-[11px] ${
                context === 'master' ? 'text-zinc-400' : 'text-amber-900/80'
              }`}
            >
              {countEntradasPrevistas}{' '}
              {countEntradasPrevistas === 1 ? 'previsão' : 'previsões'}
              {context === 'estudio' ? ' para cair no mês' : ''}
            </p>
          </div>

          <div className="rounded-3xl border border-dashed border-amber-200 bg-white p-4">
            <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
              <span>Saídas previstas</span>
              <ArrowUpRight className="h-4 w-4 text-red-600" />
            </div>
            <p className="tabular-nums mt-1.5 text-xl font-bold text-red-600">
              {formatCentavosBRL(saidasPrevistas)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-400">
              {countSaidasPrevistas} previsões
            </p>
          </div>

          <div
            className={`${
              context === 'master' ? 'col-span-2 lg:col-span-1' : ''
            } rounded-3xl border border-dashed border-amber-200 bg-white p-4`}
          >
            <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
              <span>Resultado previsto</span>
              <TrendingUp className="h-4 w-4 text-amber-600" />
            </div>
            <p
              className={`tabular-nums mt-1.5 text-xl font-bold ${
                resultadoPrevisto >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {resultadoPrevisto >= 0 ? '+' : ''}
              {formatCentavosBRL(resultadoPrevisto)}
            </p>
            <p className="mt-1 text-[11px] text-zinc-400">Sobra estimada no mês</p>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div
            className="col-span-2 rounded-3xl p-4 shadow-xs lg:col-span-1"
            style={{
              backgroundColor: 'var(--studio-primary)',
              color: 'var(--studio-primary-fg)',
            }}
          >
            <div className="flex items-center justify-between text-[11px] font-medium opacity-80">
              <span>Saldo atual</span>
              <Wallet className="h-4 w-4" />
            </div>
            <p className="tabular-nums mt-1.5 text-2xl font-bold leading-tight">
              {formatCentavosBRL(saldoRealizadoAtualCentavos)}
            </p>
            <p className="tabular-nums mt-1 text-[11px] opacity-80">
              Realizado no período:{' '}
              <strong>
                {resultadoRealizado >= 0 ? '+' : ''}
                {formatCentavosBRL(resultadoRealizado)}
              </strong>
            </p>
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-4">
            <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
              <span>Entradas realizadas</span>
              <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="tabular-nums mt-1.5 text-xl font-bold text-emerald-700">
              {formatCentavosBRL(entradasRealizadas)}
            </p>
            <p className="tabular-nums mt-1 text-[11px] text-zinc-400">
              {countEntradasRealizadas} lançamentos
              {entradasPrevistas > 0 ? ` · +${formatCentavosBRL(entradasPrevistas)} prev.` : ''}
            </p>
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-4">
            <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
              <span>Saídas realizadas</span>
              <ArrowUpRight className="h-4 w-4 text-red-600" />
            </div>
            <p className="tabular-nums mt-1.5 text-xl font-bold text-red-600">
              {formatCentavosBRL(saidasRealizadas)}
            </p>
            <p className="tabular-nums mt-1 text-[11px] text-zinc-400">
              {countSaidasRealizadas} lançamentos
              {saidasPrevistas > 0 ? ` · −${formatCentavosBRL(saidasPrevistas)} prev.` : ''}
            </p>
          </div>

          {context === 'master' ? (
            <div className="col-span-2 rounded-3xl border border-zinc-200 bg-white p-4 lg:col-span-1">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
                <span>Previsto p/ fechar</span>
                <TrendingUp className="h-4 w-4 text-amber-600" />
              </div>
              <p className="tabular-nums mt-1.5 text-xl font-bold text-zinc-900">
                {formatCentavosBRL(saldoFechamentoPeriodoCentavos)}
              </p>
              <p className="tabular-nums mt-1 text-[11px] text-zinc-400">
                {entradasPrevistas > 0 || saidasPrevistas > 0
                  ? `A receber ${formatCentavosBRL(entradasPrevistas)} · A pagar ${formatCentavosBRL(saidasPrevistas)}`
                  : 'Sem previsões pendentes'}
              </p>
            </div>
          ) : (
            <div className="col-span-2 rounded-3xl border border-zinc-200 bg-white p-4 lg:col-span-1">
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500">
                <span>Entradas previstas</span>
                <TrendingUp className="h-4 w-4 text-amber-600" />
              </div>
              <p className="tabular-nums mt-1.5 text-xl font-bold text-emerald-700">
                {formatCentavosBRL(entradasPrevistas)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-400">
                {countEntradasPrevistas > 0
                  ? `${countEntradasPrevistas} a receber no mês`
                  : 'Sem entradas previstas'}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Gráfico Linear de Evolução do Saldo */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-sm font-bold text-zinc-900">Evolução linear do saldo</h3>
              {chartHasForecast && (
                <div className="inline-flex items-center gap-3 text-[11px] font-medium text-zinc-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-0.5 w-4 rounded-full"
                      style={{ backgroundColor: 'var(--studio-primary)' }}
                    />
                    Realizado
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-amber-700">
                    <span className="inline-block h-0 w-4 border-t-2 border-dashed border-amber-500" />
                    Previsto
                  </span>
                </div>
              )}
            </div>
            <p className="text-[11px] text-zinc-500">
              Toque em um ponto para filtrar o extrato daquele dia.
            </p>
          </div>
          {activePoint && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-[11px]">
              <span className="font-bold text-zinc-900">{formatDateBR(activePoint.data)}</span>
              {activePoint.hasPrevisto && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  Previsto
                </span>
              )}
              <span className="tabular-nums text-emerald-700">
                +{formatCentavosBRL(activePoint.entradas)}
              </span>
              <span className="tabular-nums text-red-600">
                −{formatCentavosBRL(activePoint.saidas)}
              </span>
              <span className="tabular-nums font-bold text-zinc-900">
                {activePoint.hasPrevisto ? 'Saldo proj.:' : 'Saldo:'}{' '}
                {formatCentavosBRL(activePoint.saldoFinal)}
              </span>
              {selectedDay && (
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="ml-1 font-semibold text-zinc-500 underline hover:text-zinc-900"
                >
                  Limpar
                </button>
              )}
            </div>
          )}
        </div>

        {chart ? (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chart.width} ${chart.height}`}
              className="h-44 w-full min-w-[320px]"
              role="img"
              aria-label="Gráfico linear da evolução do saldo em caixa"
            >
              <defs>
                <linearGradient id={`caixa-grad-${context}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--studio-primary)" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="var(--studio-primary)" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id={`caixa-grad-prev-${context}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#d97706" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#d97706" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Linhas guia horizontais sutis */}
              {[0, 0.5, 1].map((t) => {
                const y = chart.padTop + t * chart.innerH;
                return (
                  <line
                    key={t}
                    x1={28}
                    x2={chart.width - 28}
                    y1={y}
                    y2={y}
                    stroke="#e4e4e7"
                    strokeDasharray="4 4"
                    strokeWidth={1}
                  />
                );
              })}

              {/* Área sob a curva (âmbar sutil se todo o gráfico for previsão) */}
              {chart.realizedAreaPath ? (
                <path d={chart.realizedAreaPath} fill={`url(#caixa-grad-${context})`} />
              ) : (
                <path d={chart.fullAreaPath} fill={`url(#caixa-grad-prev-${context})`} />
              )}

              {/* Segmentos da linha: contínuo para realizado, tracejado para previsto */}
              {chart.segments.map((seg, idx) => (
                <line
                  key={idx}
                  x1={seg.from.x}
                  y1={seg.from.y}
                  x2={seg.to.x}
                  y2={seg.to.y}
                  stroke={seg.isForecastSeg ? '#d97706' : 'var(--studio-primary)'}
                  strokeWidth={2.5}
                  strokeDasharray={seg.isForecastSeg ? '6 4' : undefined}
                  strokeLinecap="round"
                />
              ))}

              {/* Pontos clicáveis */}
              {chart.coords.map((pt) => {
                const isSelected = selectedDay === pt.data;
                const strokeColor = pt.hasPrevisto ? '#d97706' : 'var(--studio-primary)';
                return (
                  <g
                    key={pt.data}
                    onClick={() =>
                      setSelectedDay((cur) => (cur === pt.data ? null : pt.data))
                    }
                    className="cursor-pointer"
                  >
                    <circle cx={pt.x} cy={pt.y} r={14} fill="transparent" />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSelected ? 6 : 4}
                      fill={isSelected ? strokeColor : '#ffffff'}
                      stroke={strokeColor}
                      strokeWidth={2.5}
                    />
                    <text
                      x={pt.x}
                      y={chart.height - 8}
                      textAnchor="middle"
                      fontSize="10"
                      fill={isSelected ? '#18181b' : pt.hasPrevisto ? '#b45309' : '#71717a'}
                      fontWeight={isSelected ? 700 : 500}
                    >
                      {pt.labelShort}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          <p className="rounded-2xl bg-zinc-50 py-8 text-center text-xs text-zinc-500">
            Nenhuma movimentação neste período ainda.
          </p>
        )}
      </section>

      {/* Extrato Linear (Livro-Caixa) */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-zinc-900">Extrato linear (livro-caixa)</h3>
            <p className="text-[11px] text-zinc-500">
              Cada linha mostra o saldo exato após aquela entrada ou saída.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-48 sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar..."
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-1.5 pr-3 pl-8 text-xs outline-none focus:border-zinc-900 focus:bg-white"
              />
            </div>

            <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-semibold">
              {(
                [
                  ['todos', 'Todos'],
                  ['entrada', 'Entradas'],
                  ['saida', 'Saídas'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFiltroTipo(id)}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    filtroTipo === id ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {groupedEntries.length === 0 ? (
          <p className="py-10 text-center text-xs text-zinc-500">
            Nenhum lançamento encontrado com este filtro.
          </p>
        ) : (
          <div className="mt-4 space-y-5">
            {groupedEntries.map((group) => (
              <div key={group.data}>
                <p className="mb-2 text-[11px] font-bold tracking-wide text-zinc-500 uppercase">
                  {formatDateHeading(group.data, todayIso)}
                </p>

                <div className="relative space-y-2 border-l-2 border-zinc-200/80 pl-4">
                  {group.items.map((item) => {
                    const isEntrada = item.tipo === 'entrada';
                    const isPrevisto = item.resolvedStatus === 'previsto';
                    return (
                      <article
                        key={item.id}
                        className={`relative flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 transition ${
                          isPrevisto
                            ? 'border-dashed border-amber-300/90 bg-amber-50/30 hover:border-amber-400'
                            : 'border-zinc-200/90 bg-white hover:border-zinc-300'
                        }`}
                      >
                        {/* Bolinha da linha do tempo linear */}
                        <span
                          aria-hidden="true"
                          className={`absolute top-1/2 -left-[22px] h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 ${
                            isPrevisto
                              ? 'border-amber-500 bg-white'
                              : isEntrada
                                ? 'border-white bg-emerald-500'
                                : 'border-white bg-red-500'
                          }`}
                        />

                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                              isEntrada
                                ? isPrevisto
                                  ? 'bg-emerald-50/70 text-emerald-700'
                                  : 'bg-emerald-50 text-emerald-700'
                                : isPrevisto
                                  ? 'bg-red-50/70 text-red-600'
                                  : 'bg-red-50 text-red-600'
                            }`}
                          >
                            {isEntrada ? (
                              <ArrowDownLeft className="h-4 w-4" />
                            ) : (
                              <ArrowUpRight className="h-4 w-4" />
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-sm font-semibold text-zinc-900">
                                {item.descricao}
                              </p>
                              {isPrevisto && (
                                <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                  Previsto
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                              <span className="tabular-nums">{item.hora}</span>
                              <span>·</span>
                              <span>{item.categoria}</span>
                              <span>·</span>
                              <span>{METODO_LABELS[item.metodo]}</span>
                              <span
                                className={`rounded-md px-1.5 py-0.2 text-[10px] font-semibold ${
                                  item.origem === 'automatico'
                                    ? 'bg-zinc-100 text-zinc-600'
                                    : 'bg-sky-50 text-sky-700'
                                }`}
                              >
                                {item.origem === 'automatico' ? 'Automático' : 'Manual'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5 text-right">
                          <div>
                            <p
                              className={`tabular-nums text-sm font-bold ${
                                isEntrada ? 'text-emerald-700' : 'text-red-600'
                              } ${isPrevisto ? 'opacity-85' : ''}`}
                            >
                              {isEntrada ? '+' : '−'}
                              {formatCentavosBRL(item.valorCentavos)}
                            </p>
                            <p
                              className={`tabular-nums text-[10px] font-medium ${
                                isPrevisto ? 'text-amber-700' : 'text-zinc-400'
                              }`}
                            >
                              {isPrevisto ? 'Saldo proj. ' : 'Saldo '}
                              {formatCentavosBRL(item.saldoAposCentavos)}
                            </p>
                          </div>

                          {item.origem === 'manual' && (
                            <div className="flex items-center gap-1">
                              {onToggleStatus && isPrevisto && (
                                <button
                                  type="button"
                                  disabled={busyEntryId === item.id}
                                  onClick={() => handleToggleEntryStatus(item.id, 'realizado')}
                                  title="Marcar como realizado"
                                  className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 disabled:opacity-40"
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busyEntryId === item.id}
                                onClick={() => handleDelete(item.id)}
                                title="Remover lançamento manual"
                                className="rounded-lg p-1.5 text-zinc-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal rápido de Nova Entrada / Nova Saída */}
      {modalTipo && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-zinc-900">
                {modalTipo === 'entrada' ? 'Nova entrada no caixa' : 'Nova saída no caixa'}
              </h3>
              <button
                type="button"
                onClick={() => setModalTipo(null)}
                className="rounded-xl p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Descrição
                </label>
                <input
                  type="text"
                  required
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder={
                    modalTipo === 'entrada'
                      ? context === 'master'
                        ? 'Ex: Setup Studio Maria'
                        : 'Ex: Venda de escovinha de cílios'
                      : context === 'master'
                        ? 'Ex: Renovação de domínio'
                        : 'Ex: Compra de cola e pads'
                  }
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Valor (R$)
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="decimal"
                    value={formValor}
                    onChange={(e) => setFormValor(e.target.value)}
                    placeholder="150,00"
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Data
                  </label>
                  <input
                    type="date"
                    required
                    value={formData}
                    onChange={(e) => setFormData(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-zinc-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Categoria
                  </label>
                  <select
                    value={formCategoria}
                    onChange={(e) => setFormCategoria(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-zinc-900"
                  >
                    {CATEGORIAS_BY_CONTEXT[context][modalTipo].map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-700">
                    Forma
                  </label>
                  <select
                    value={formMetodo}
                    onChange={(e) => setFormMetodo(e.target.value as CaixaMetodo)}
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-zinc-900"
                  >
                    {Object.entries(METODO_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs text-amber-950">
                <input
                  type="checkbox"
                  checked={formPrevisto}
                  onChange={(e) => setFormPrevisto(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-amber-400 accent-amber-600"
                />
                <span>
                  <strong className="block font-semibold">
                    Lançamento previsto (projeção futura)
                  </strong>
                  <span className="text-[11px] text-amber-800">
                    Entra na linha tracejada do gráfico e no saldo projetado até ser realizado.
                  </span>
                </span>
              </label>

              {actionError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {actionError}
                </p>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalTipo(null)}
                  className="flex-1 rounded-2xl border border-zinc-300 py-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl py-3 text-sm font-semibold text-white disabled:opacity-60 ${
                    modalTipo === 'entrada'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {formPrevisto
                    ? modalTipo === 'entrada'
                      ? 'Agendar entrada'
                      : 'Agendar saída'
                    : modalTipo === 'entrada'
                      ? 'Registrar entrada'
                      : 'Registrar saída'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de edição do saldo inicial */}
      {saldoModalOpen && onUpdateSaldoInicial && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-sm rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-zinc-900">Saldo inicial do caixa</h3>
              <button
                type="button"
                onClick={() => setSaldoModalOpen(false)}
                className="rounded-xl p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              Valor base antes do primeiro lançamento registrado. Pode ser 0,00 ou negativo.
            </p>

            <form onSubmit={handleSubmitSaldoModal} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Saldo inicial (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={formSaldoInicial}
                  onChange={(e) => setFormSaldoInicial(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
                />
              </div>

              {actionError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {actionError}
                </p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setSaldoModalOpen(false)}
                  className="flex-1 rounded-2xl border border-zinc-300 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-zinc-900 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Salvar saldo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
