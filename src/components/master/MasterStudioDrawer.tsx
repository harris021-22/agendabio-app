import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  callCriarCheckoutMensalidade,
  callSuperAdminExcluirStudio,
  callSuperAdminRegistrarPagamentoManual,
  callSuperAdminSalvarAssinatura,
  callVerificarPagamentoMensalidade,
  fetchFaturasStudioMaster,
} from '../../lib/saasApi';
import { HoldToDeleteButton } from './HoldToDeleteButton';
import {
  buildWhatsappCobrancaUrl,
  formatCentavosBRL,
  getTodayBrtISO,
} from '../../lib/saasBilling';
import type {
  SaasAssinatura,
  SaasFatura,
  Studio,
  StudioAcessoStatus,
} from '../../types/domain';

interface MasterStudioDrawerProps {
  studio: Studio;
  assinatura?: SaasAssinatura;
  defaultValorCentavos: number;
  defaultDiasProrrogacao: number;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function MasterStudioDrawer({
  studio,
  assinatura,
  defaultValorCentavos,
  defaultDiasProrrogacao,
  onClose,
  onUpdated,
}: MasterStudioDrawerProps) {
  const today = getTodayBrtISO();
  const [plano, setPlano] = useState(assinatura?.plano || 'Padrão');
  const [valorReais, setValorReais] = useState(
    (((assinatura?.valorCentavos ?? defaultValorCentavos) || 0) / 100)
      .toFixed(2)
      .replace('.', ',')
  );
  const [diaVencimento, setDiaVencimento] = useState(
    String(assinatura?.diaVencimento || Number(today.slice(8, 10)) || 10)
  );
  const [proximoVencimento, setProximoVencimento] = useState(
    assinatura?.proximoVencimento || today
  );
  const [diasProrrogacao, setDiasProrrogacao] = useState(
    String(assinatura?.diasProrrogacao ?? defaultDiasProrrogacao)
  );
  const [acessoStatus, setAcessoStatus] = useState<StudioAcessoStatus>(
    studio.acessoStatus || 'ativo'
  );
  const [acessoBloquearBio, setAcessoBloquearBio] = useState(Boolean(studio.acessoBloquearBio));
  const [autoBloqueioAtivo, setAutoBloqueioAtivo] = useState(
    assinatura ? assinatura.autoBloqueioAtivo : true
  );
  const [isento, setIsento] = useState(Boolean(assinatura?.isento));
  const [acessoAvisoAdmin, setAcessoAvisoAdmin] = useState(studio.acessoAvisoAdmin || '');
  const [dominioProprio, setDominioProprio] = useState(studio.dominioProprio || '');
  const [contatoDonaNome, setContatoDonaNome] = useState(assinatura?.contatoDonaNome || '');
  const [contatoDonaWhatsapp, setContatoDonaWhatsapp] = useState(
    assinatura?.contatoDonaWhatsapp || ''
  );
  const [contatoDonaEmail, setContatoDonaEmail] = useState(assinatura?.contatoDonaEmail || '');
  const [notasInternas, setNotasInternas] = useState(assinatura?.notasInternas || '');

  const [faturas, setFaturas] = useState<SaasFatura[]>([]);
  const [loadingFaturas, setLoadingFaturas] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  const loadFaturas = async () => {
    setLoadingFaturas(true);
    try {
      const list = await fetchFaturasStudioMaster(studio.id);
      setFaturas(list);
    } catch {
      setFaturas([]);
    } finally {
      setLoadingFaturas(false);
    }
  };

  useEffect(() => {
    void loadFaturas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studio.id]);

  const parseValorCentavos = () => {
    const parsed = Number(valorReais.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) : 0;
  };

  const publicUrl = studio.dominioProprio
    ? `https://${studio.dominioProprio}/`
    : `${window.location.origin}/${studio.slug}`;
  const adminUrl = studio.dominioProprio
    ? `https://${studio.dominioProprio}/admin`
    : `${window.location.origin}/${studio.slug}/admin`;

  const waUrl = buildWhatsappCobrancaUrl({
    whatsapp: contatoDonaWhatsapp,
    studioNome: studio.nome,
    valorCentavos: parseValorCentavos(),
    proximoVencimento,
    statusFinanceiro:
      acessoStatus === 'bloqueado'
        ? 'bloqueado'
        : acessoStatus === 'aviso'
          ? 'prorrogacao'
          : 'em_dia',
    adminUrl,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await callSuperAdminSalvarAssinatura({
        studioId: studio.id,
        plano: plano.trim() || 'Padrão',
        valorCentavos: parseValorCentavos(),
        diaVencimento: Number(diaVencimento) || 10,
        proximoVencimento,
        diasProrrogacao: Number(diasProrrogacao) || 10,
        autoBloqueioAtivo,
        isento,
        acessoStatus,
        acessoBloquearBio,
        acessoAvisoAdmin,
        dominioProprio: dominioProprio.trim() || null,
        contatoDonaNome,
        contatoDonaWhatsapp,
        contatoDonaEmail,
        notasInternas,
      });
      await onUpdated();
      setFeedback('Assinatura e permissões de acesso salvas!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  };

  const handleGerarLink = async () => {
    setActionBusy('link');
    setError(null);
    setFeedback(null);
    try {
      const res = await callCriarCheckoutMensalidade(studio.id);
      setCopiedLink(res.checkoutUrl);
      try {
        await navigator.clipboard.writeText(res.checkoutUrl);
        setFeedback('Link InfinitePay gerado e copiado para a área de transferência!');
      } catch {
        setFeedback('Link InfinitePay gerado abaixo!');
      }
      await loadFaturas();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar link InfinitePay.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleBaixaManual = async () => {
    setActionBusy('manual');
    setError(null);
    setFeedback(null);
    try {
      const res = await callSuperAdminRegistrarPagamentoManual({
        studioId: studio.id,
        valorCentavos: parseValorCentavos(),
        metodo: 'manual_pix',
        observacao: 'Baixa manual via Dashboard Master',
      });
      setAcessoStatus('ativo');
      if (res.novoVencimento) setProximoVencimento(res.novoVencimento);
      await onUpdated();
      await loadFaturas();
      setFeedback('Pagamento registrado! Estúdio liberado e vencimento avançado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao dar baixa manual.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleVerifyFatura = async (orderNsu: string) => {
    setActionBusy(orderNsu);
    setError(null);
    setFeedback(null);
    try {
      const res = await callVerificarPagamentoMensalidade({ studioId: studio.id, orderNsu });
      if (res.paid) {
        setAcessoStatus('ativo');
        if (res.novoVencimento) setProximoVencimento(res.novoVencimento);
        await onUpdated();
        await loadFaturas();
        setFeedback('Pagamento confirmado na InfinitePay! Estúdio liberado.');
      } else {
        setFeedback('Fatura ainda consta como pendente na InfinitePay.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao consultar InfinitePay.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleDeleteStudio = async () => {
    setActionBusy('delete');
    setError(null);
    setFeedback(null);
    try {
      await callSuperAdminExcluirStudio(studio.id);
      await onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir estúdio.');
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
      <div className="h-dvh w-full max-w-xl overflow-y-auto bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-zinc-900">{studio.nome}</h2>
            <p className="text-xs text-zinc-500">/{studio.slug}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Abrir Bio
                <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href={adminUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Abrir Admin
                <ExternalLink className="h-3 w-3" />
              </a>
              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <MessageCircle className="h-3 w-3" />
                  Cobrar WhatsApp
                </a>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Ações rápidas */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleGerarLink}
            disabled={actionBusy !== null || !assinatura}
            title={!assinatura ? 'Salve a assinatura primeiro' : ''}
            className="flex items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-3 py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {actionBusy === 'link' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CreditCard className="h-3.5 w-3.5" />
            )}
            Gerar link InfinitePay
          </button>
          <button
            type="button"
            onClick={handleBaixaManual}
            disabled={actionBusy !== null || !assinatura}
            title={!assinatura ? 'Salve a assinatura primeiro' : ''}
            className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
          >
            {actionBusy === 'manual' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            Dar baixa manual
          </button>
        </div>

        {copiedLink && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-[11px]">
            <span className="min-w-0 flex-1 truncate text-zinc-700">{copiedLink}</span>
            <button
              type="button"
              onClick={() => void navigator.clipboard.writeText(copiedLink)}
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-zinc-900"
            >
              <Copy className="h-3 w-3" />
              Copiar
            </button>
          </div>
        )}

        {feedback && (
          <p className="mt-3 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            {feedback}
          </p>
        )}
        {error && (
          <p className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          {/* Status de acesso */}
          <div className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4">
            <span className="block text-xs font-bold text-zinc-800">Controle de acesso</span>
            <div className="grid grid-cols-3 gap-2">
              {(['ativo', 'aviso', 'bloqueado'] as StudioAcessoStatus[]).map((st) => {
                const selected = acessoStatus === st;
                const label = st === 'ativo' ? 'Ativo' : st === 'aviso' ? 'Prorrogação' : 'Bloqueado';
                const activeClass =
                  st === 'ativo'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : st === 'aviso'
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-red-600 text-white border-red-600';
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setAcessoStatus(st)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      selected ? activeClass : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-xs">
              <input
                type="checkbox"
                checked={acessoBloquearBio}
                onChange={(e) => setAcessoBloquearBio(e.target.checked)}
                className="mt-0.5 rounded"
              />
              <span>
                <strong className="text-zinc-900">Tirar Link na Bio do ar quando bloqueado</strong>
                <span className="block text-zinc-500">
                  Desmarcado (padrão): quando bloqueado, o Link na Bio continua ativo e apenas o
                  agendamento + painel /admin ficam pausados.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs">
              <input
                type="checkbox"
                checked={autoBloqueioAtivo}
                onChange={(e) => setAutoBloqueioAtivo(e.target.checked)}
                className="rounded"
              />
              <span className="text-zinc-800">
                Aplicar prorrogação e bloqueio automático diariamente (08:00 BRT)
              </span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs">
              <input
                type="checkbox"
                checked={isento}
                onChange={(e) => setIsento(e.target.checked)}
                className="rounded"
              />
              <span className="text-zinc-800">Cliente isento (nunca cobrar ou bloquear)</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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

          <div className="grid gap-3 sm:grid-cols-2">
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
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">
                Domínio próprio
              </label>
              <input
                type="text"
                value={dominioProprio}
                onChange={(e) => setDominioProprio(e.target.value)}
                placeholder="ex: studiogabriela.com.br"
                className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">Nome dona</label>
              <input
                type="text"
                value={contatoDonaNome}
                onChange={(e) => setContatoDonaNome(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">WhatsApp dona</label>
              <input
                type="text"
                value={contatoDonaWhatsapp}
                onChange={(e) => setContatoDonaWhatsapp(e.target.value)}
                placeholder="45999999999"
                className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700">E-mail dona</label>
              <input
                type="email"
                value={contatoDonaEmail}
                onChange={(e) => setContatoDonaEmail(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700">
              Aviso personalizado no /admin (opcional)
            </label>
            <input
              type="text"
              value={acessoAvisoAdmin}
              onChange={(e) => setAcessoAvisoAdmin(e.target.value)}
              placeholder="Deixe vazio para usar a mensagem automática da prorrogação"
              className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700">
              Notas internas (privado — a cliente nunca vê)
            </label>
            <textarea
              rows={2}
              value={notasInternas}
              onChange={(e) => setNotasInternas(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 py-3.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar alterações
          </button>
        </form>

        {/* Histórico de faturas */}
        <div className="mt-6 border-t border-zinc-100 pt-5">
          <h3 className="text-sm font-bold text-zinc-900">Histórico de faturas</h3>
          {loadingFaturas ? (
            <p className="mt-2 flex items-center gap-2 text-xs text-zinc-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Carregando faturas...
            </p>
          ) : faturas.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-500">Nenhuma fatura registrada ainda.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {faturas.map((f) => (
                <div
                  key={f.orderNsu}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-zinc-900">
                      {f.referenciaMes || '—'} · {formatCentavosBRL(f.valorCentavos)}{' '}
                      <span
                        className={`ml-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          f.status === 'paga'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {f.status === 'paga' ? 'Paga' : 'Pendente'}
                      </span>
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {f.metodo || 'infinitepay'} · {f.orderNsu}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {f.status === 'pendente' && (
                      <button
                        type="button"
                        onClick={() => handleVerifyFatura(f.orderNsu)}
                        disabled={actionBusy === f.orderNsu}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-50"
                      >
                        {actionBusy === f.orderNsu ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3 w-3" />
                        )}
                        Verificar
                      </button>
                    )}
                    {f.receiptUrl && (
                      <a
                        href={f.receiptUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-50"
                      >
                        Recibo
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {f.checkoutUrl && f.status === 'pendente' && (
                      <button
                        type="button"
                        onClick={() => void navigator.clipboard.writeText(f.checkoutUrl!)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-50"
                      >
                        <Check className="h-3 w-3" />
                        Copiar link
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Zona de perigo: exclusão permanente com timer de 5s */}
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50/40 p-4">
          <h3 className="text-sm font-bold text-red-900">Zona de perigo</h3>
          <p className="mt-1 text-xs leading-relaxed text-red-800/90">
            Exclui permanentemente o salão <strong>/{studio.slug}</strong>, todos os serviços,
            agendamentos e o histórico de assinatura. A conta de login não é apagada.
          </p>
          <div className="mt-3">
            <HoldToDeleteButton
              durationMs={5000}
              label="Segure 5s para excluir este salão"
              loadingLabel="Excluindo salão..."
              loading={actionBusy === 'delete'}
              disabled={saving || (actionBusy !== null && actionBusy !== 'delete')}
              onConfirm={handleDeleteStudio}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
