import { useEffect, useState } from 'react';
import { Bell, Loader2, Plus, Trash2 } from 'lucide-react';
import { useTenant } from '../../context/TenantContext';
import { requestFcmToken } from '../../lib/firebase';
import { PwaInstallBanner } from '../PwaInstallBanner';
import type { LinkBio, LinkBioTipo, Studio } from '../../types/domain';

interface AdminConfigTabProps {
  studio: Studio;
  isDemo: boolean;
}

export function AdminConfigTab({ studio, isDemo }: AdminConfigTabProps) {
  const { atualizarStudio, salvarAdminFcmToken } = useTenant();

  const [nome, setNome] = useState(studio.nome);
  const [subtitulo, setSubtitulo] = useState(studio.subtitulo || '');
  const [bio, setBio] = useState(studio.bio);
  const [logoUrl, setLogoUrl] = useState(studio.logoUrl);
  const [fotoCapaUrl, setFotoCapaUrl] = useState(studio.fotoCapaUrl || '');
  const [primaria, setPrimaria] = useState(studio.cores.primaria);
  const [secundaria, setSecundaria] = useState(studio.cores.secundaria);
  const [fundo, setFundo] = useState(studio.cores.fundo);
  const [linksBio, setLinksBio] = useState<LinkBio[]>(studio.linksBio);

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [pushState, setPushState] = useState<'idle' | 'loading' | 'ok' | 'err'>('idle');
  const [pushMsg, setPushMsg] = useState<string | null>(null);

  useEffect(() => {
    setNome(studio.nome);
    setSubtitulo(studio.subtitulo || '');
    setBio(studio.bio);
    setLogoUrl(studio.logoUrl);
    setFotoCapaUrl(studio.fotoCapaUrl || '');
    setPrimaria(studio.cores.primaria);
    setSecundaria(studio.cores.secundaria);
    setFundo(studio.cores.fundo);
    setLinksBio(studio.linksBio);
  }, [studio]);

  const handleEnableAdminPush = async () => {
    if (isDemo) {
      setPushState('ok');
      setPushMsg('Notificações do painel simuladas no modo demonstração.');
      return;
    }

    setPushState('loading');
    setPushMsg(null);
    const { token, error } = await requestFcmToken();
    if (!token) {
      setPushState('err');
      setPushMsg(error || 'Falha ao ativar notificações.');
      return;
    }
    await salvarAdminFcmToken(token);
    setPushState('ok');
    setPushMsg('Este celular receberá alertas de novos agendamentos e cancelamentos.');
  };

  const handleAddLink = () => {
    setLinksBio((prev) => [
      ...prev,
      { titulo: 'Novo link', descricao: '', url: 'https://', tipo: 'outro' },
    ]);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await atualizarStudio({
        nome: nome.trim() || studio.nome,
        subtitulo: subtitulo.trim() || undefined,
        bio: bio.trim(),
        logoUrl: logoUrl.trim(),
        fotoCapaUrl: fotoCapaUrl.trim() || undefined,
        cores: { primaria, secundaria, fundo },
        linksBio: linksBio.filter((l) => l.titulo.trim() && l.url.trim()),
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 pb-24">
      <PwaInstallBanner studioName={studio.nome} mode="admin" />

      {/* Card de Notificações Push da Administradora */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: 'var(--studio-secondary)',
              color: 'var(--studio-primary)',
            }}
          >
            <Bell className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-zinc-900">
              Notificações neste celular
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              Receba um aviso imediato sempre que uma cliente agendar ou desmarcar um horário.
            </p>
            <button
              type="button"
              onClick={handleEnableAdminPush}
              disabled={pushState === 'loading'}
              className="mt-3 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--studio-primary)',
                color: 'var(--studio-primary-fg)',
              }}
            >
              {pushState === 'loading' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {pushState === 'ok'
                ? 'Notificações ativas'
                : 'Ativar notificações Push'}
            </button>
            {pushMsg && (
              <p
                className={`mt-2 text-xs ${
                  pushState === 'err' ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {pushMsg}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Perfil, cores e links da Bio */}
      <form
        onSubmit={handleSaveProfile}
        className="space-y-4 rounded-3xl border border-zinc-200 bg-white p-5"
      >
        <h2 className="text-base font-bold text-zinc-900">Perfil e Link na Bio</h2>

        <div>
          <label className="mb-1 block text-xs font-semibold text-zinc-700">
            Nome do estabelecimento
          </label>
          <input
            type="text"
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-zinc-700">
            Subtítulo / Especialidade (ex: Nail Designer, Lash Designer)
          </label>
          <input
            type="text"
            value={subtitulo}
            onChange={(e) => setSubtitulo(e.target.value)}
            placeholder="Ex: Nail Designer"
            className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-zinc-700">Bio</label>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-zinc-700">
            Foto de capa editorial (URL, opcional)
          </label>
          <input
            type="url"
            value={fotoCapaUrl}
            onChange={(e) => setFotoCapaUrl(e.target.value)}
            placeholder="https://... (foto vertical da profissional)"
            className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-zinc-700">
            URL da logo (opcional)
          </label>
          <input
            type="url"
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
            placeholder="https://..."
            className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold text-zinc-700">
            Identidade visual
          </label>
          <div className="grid grid-cols-3 gap-2.5">
            <label className="rounded-xl border border-zinc-200 p-2.5 text-center text-xs">
              <span className="block font-medium text-zinc-600">Primária</span>
              <input
                type="color"
                value={primaria}
                onChange={(e) => setPrimaria(e.target.value)}
                className="mt-1.5 h-8 w-full cursor-pointer rounded-md border-0"
              />
            </label>
            <label className="rounded-xl border border-zinc-200 p-2.5 text-center text-xs">
              <span className="block font-medium text-zinc-600">Secundária</span>
              <input
                type="color"
                value={secundaria}
                onChange={(e) => setSecundaria(e.target.value)}
                className="mt-1.5 h-8 w-full cursor-pointer rounded-md border-0"
              />
            </label>
            <label className="rounded-xl border border-zinc-200 p-2.5 text-center text-xs">
              <span className="block font-medium text-zinc-600">Fundo</span>
              <input
                type="color"
                value={fundo}
                onChange={(e) => setFundo(e.target.value)}
                className="mt-1.5 h-8 w-full cursor-pointer rounded-md border-0"
              />
            </label>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-zinc-100 pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-700">Links da Bio</span>
            <button
              type="button"
              onClick={handleAddLink}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar link
            </button>
          </div>

          {linksBio.map((link, idx) => (
            <div
              key={idx}
              className="space-y-2 rounded-2xl border border-zinc-200 bg-zinc-50/60 p-3"
            >
              <div className="flex gap-2">
                <select
                  value={link.tipo}
                  onChange={(e) => {
                    const next = [...linksBio];
                    next[idx] = { ...link, tipo: e.target.value as LinkBioTipo };
                    setLinksBio(next);
                  }}
                  className="rounded-xl border border-zinc-300 bg-white px-2.5 py-2 text-xs font-medium"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="instagram">Instagram</option>
                  <option value="maps">Localização</option>
                  <option value="outro">Outro</option>
                </select>
                <input
                  type="text"
                  value={link.titulo}
                  onChange={(e) => {
                    const next = [...linksBio];
                    next[idx] = { ...link, titulo: e.target.value };
                    setLinksBio(next);
                  }}
                  placeholder="Título do botão"
                  className="flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setLinksBio((prev) => prev.filter((_, i) => i !== idx))}
                  className="rounded-xl p-2 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <input
                type="text"
                value={link.descricao || ''}
                onChange={(e) => {
                  const next = [...linksBio];
                  next[idx] = { ...link, descricao: e.target.value };
                  setLinksBio(next);
                }}
                placeholder="Descrição curta do botão (opcional)"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="url"
                value={link.url}
                onChange={(e) => {
                  const next = [...linksBio];
                  next[idx] = { ...link, url: e.target.value };
                  setLinksBio(next);
                }}
                placeholder="https://..."
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs"
              />
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold disabled:opacity-60"
          style={{
            backgroundColor: 'var(--studio-primary)',
            color: 'var(--studio-primary-fg)',
          }}
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Salvar alterações
        </button>

        {savedNotice && (
          <p className="text-center text-xs font-medium text-emerald-700">
            Configurações atualizadas com sucesso.
          </p>
        )}
      </form>
    </div>
  );
}
