import { useMemo, useState } from 'react';
import { ArrowRight, Calendar, Check, Palette, Shield, Sparkles } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { NICHO_CONFIGS, normalizeNicho } from '../lib/demoPresets';
import { parseHexParam } from '../lib/tenant';
import { getContrastForeground } from '../lib/theme';
import type { StudioCores, StudioNicho } from '../types/domain';

const NICHOS: StudioNicho[] = ['cilios', 'unhas', 'barbearia', 'estetica'];

interface PalettePreset {
  id: string;
  nome: string;
  cores: StudioCores;
}

const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: 'areia-cacau',
    nome: 'Areia & Cacau',
    cores: { primaria: '#856552', secundaria: '#F4ECE6', fundo: '#F9F4F0' },
  },
  {
    id: 'rose-editorial',
    nome: 'Rosé Editorial',
    cores: { primaria: '#8C3B4A', secundaria: '#F4EAEB', fundo: '#FCF8F8' },
  },
  {
    id: 'verde-botanico',
    nome: 'Verde Botânico',
    cores: { primaria: '#1F3B2E', secundaria: '#E9EFEA', fundo: '#F6F7F4' },
  },
  {
    id: 'azul-mineral',
    nome: 'Azul Mineral',
    cores: { primaria: '#28525C', secundaria: '#EBF1F3', fundo: '#F7F9FA' },
  },
  {
    id: 'noir-marfim',
    nome: 'Noir & Marfim',
    cores: { primaria: '#1C1917', secundaria: '#EFECE8', fundo: '#FAF9F6' },
  },
];

function getInitials(name: string): string {
  const ignore = new Set(['&', 'studio', 'clinica', 'clínica', 'atelier', 'barbearia', 'espaco', 'espaço', 'de', 'da', 'do', 'e']);
  const words = name.trim().split(/\s+/).filter((w) => /[a-zA-ZÀ-ÿ0-9]/.test(w));
  const meaningful = words.filter((w) => !ignore.has(w.toLowerCase()));
  const src = meaningful.length >= 2 ? meaningful : words;
  if (src.length === 0) return 'AB';
  if (src.length === 1) return src[0].slice(0, 2).toUpperCase();
  return `${src[0][0]}${src[1][0]}`.toUpperCase();
}

export function LandingPage() {
  const [searchParams] = useSearchParams();
  const initialNicho = normalizeNicho(searchParams.get('nicho'));
  const defaultNichoCores = NICHO_CONFIGS[initialNicho].cores;

  const paramPrimaria = parseHexParam(searchParams.get('primaria'));
  const paramSecundaria = parseHexParam(searchParams.get('secundaria'));
  const paramFundo = parseHexParam(searchParams.get('fundo'));
  const hasParamColors = Boolean(paramPrimaria || paramSecundaria || paramFundo);

  const [nicho, setNicho] = useState<StudioNicho>(initialNicho);
  const [nomeStudio, setNomeStudio] = useState(() => searchParams.get('nome')?.trim() || '');
  const [cores, setCores] = useState<StudioCores>(() => ({
    primaria: paramPrimaria || defaultNichoCores.primaria,
    secundaria: paramSecundaria || defaultNichoCores.secundaria,
    fundo: paramFundo || defaultNichoCores.fundo,
  }));
  const [customColorTouched, setCustomColorTouched] = useState<boolean>(hasParamColors);

  const nichoConfig = NICHO_CONFIGS[nicho];
  const displayName = nomeStudio.trim() || nichoConfig.nomePadrao;
  const monogram = useMemo(() => getInitials(displayName), [displayName]);
  const primaryFg = useMemo(() => getContrastForeground(cores.primaria), [cores.primaria]);

  const handleSelectNicho = (nextNicho: StudioNicho) => {
    setNicho(nextNicho);
    setCores(NICHO_CONFIGS[nextNicho].cores);
    setCustomColorTouched(false);
  };

  const handleSelectPalette = (palette: PalettePreset) => {
    setCores(palette.cores);
    setCustomColorTouched(true);
  };

  const baseParams = useMemo(() => {
    const p = new URLSearchParams({
      nicho,
      primaria: cores.primaria,
      secundaria: cores.secundaria,
      fundo: cores.fundo,
    });
    if (nomeStudio.trim()) {
      p.set('nome', nomeStudio.trim());
    }
    return p;
  }, [nicho, cores, nomeStudio]);

  const bioUrl = `/demo?${new URLSearchParams({ ...Object.fromEntries(baseParams), aba: 'bio' }).toString()}`;
  const appUrl = `/demo?${new URLSearchParams({ ...Object.fromEntries(baseParams), aba: 'agendar' }).toString()}`;
  const adminUrl = `/demo/admin?${baseParams.toString()}`;

  return (
    <div className="min-h-dvh bg-[#FAF8F6] text-zinc-900">
      <header className="border-b border-zinc-200/80 bg-white/90 backdrop-blur-xs">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5">
          <span className="font-editorial text-xl font-semibold tracking-tight text-zinc-900">
            Agenda na Bio
          </span>
          <Link
            to={bioUrl}
            className="transition-surface rounded-xl px-3.5 py-2 text-xs font-semibold shadow-xs"
            style={{ backgroundColor: cores.primaria, color: primaryFg }}
          >
            Ver prévia pronta
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:py-12">
        <section className="max-w-2xl">
          <h1 className="font-editorial text-3xl font-semibold tracking-tight text-zinc-900 sm:text-5xl sm:leading-[1.06]">
            Personalize a prévia do seu estúdio em segundos.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-base">
            Escolha seu segmento, digite o nome do seu espaço e selecione as cores da sua marca. Usamos uma foto editorial padrão por nicho para você testar o Link na Bio, o App da Cliente e o Painel Admin agora mesmo.
          </p>
        </section>

        <div className="mt-7 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          {/* Configurador do cliente */}
          <section className="space-y-6 rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-xs sm:p-6">
            {/* 1. Nicho */}
            <div>
              <span className="block text-xs font-semibold text-zinc-700">
                1. Qual é o nicho do seu negócio?
              </span>
              <p className="mt-0.5 text-xs text-zinc-500">
                Cada nicho já vem com serviços realistas e uma foto editorial padrão.
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {NICHOS.map((item) => {
                  const cfg = NICHO_CONFIGS[item];
                  const active = nicho === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => handleSelectNicho(item)}
                      className={`transition-surface flex items-center gap-3 rounded-2xl border p-2.5 text-left ${
                        active
                          ? 'border-zinc-900 bg-zinc-50 shadow-xs'
                          : 'border-zinc-200 bg-white hover:border-zinc-300'
                      }`}
                    >
                      <img
                        src={cfg.fotoCapaUrl}
                        alt={cfg.label}
                        className="h-12 w-10 shrink-0 rounded-xl object-cover object-top"
                      />
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-xs font-bold leading-tight text-zinc-900">
                          {cfg.label}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                          {cfg.servicos.length} serviços
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Nome do projeto/local */}
            <div>
              <label
                htmlFor="studio-name"
                className="block text-xs font-semibold text-zinc-700"
              >
                2. Nome do seu espaço ou projeto
              </label>
              <input
                id="studio-name"
                name="studioName"
                type="text"
                value={nomeStudio}
                onChange={(e) => setNomeStudio(e.target.value)}
                placeholder={nichoConfig.nomePadrao}
                className="mt-2 w-full rounded-2xl border border-zinc-300 px-4 py-3 text-sm outline-none focus:border-zinc-900"
              />
            </div>

            {/* 3. Cores */}
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
                  <Palette className="h-3.5 w-3.5" />
                  3. Cores da sua marca
                </span>
                {customColorTouched && (
                  <button
                    type="button"
                    onClick={() => {
                      setCores(NICHO_CONFIGS[nicho].cores);
                      setCustomColorTouched(false);
                    }}
                    className="text-xs font-medium text-zinc-500 underline hover:text-zinc-900"
                  >
                    Restaurar padrão do nicho
                  </button>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap gap-2">
                {PALETTE_PRESETS.map((preset) => {
                  const selected =
                    cores.primaria.toLowerCase() === preset.cores.primaria.toLowerCase() &&
                    cores.fundo.toLowerCase() === preset.cores.fundo.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPalette(preset)}
                      className={`transition-surface inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
                        selected
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-black/15"
                        style={{ backgroundColor: preset.cores.primaria }}
                      />
                      {preset.nome}
                      {selected && <Check className="h-3 w-3" />}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2.5">
                <label className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-2.5 text-center text-xs">
                  <span className="block font-medium text-zinc-600">Principal</span>
                  <input
                    type="color"
                    value={cores.primaria}
                    onChange={(e) => {
                      setCores((prev) => ({ ...prev, primaria: e.target.value }));
                      setCustomColorTouched(true);
                    }}
                    className="mt-1.5 h-8 w-full cursor-pointer rounded-md border-0 bg-transparent"
                  />
                </label>
                <label className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-2.5 text-center text-xs">
                  <span className="block font-medium text-zinc-600">Secundária</span>
                  <input
                    type="color"
                    value={cores.secundaria}
                    onChange={(e) => {
                      setCores((prev) => ({ ...prev, secundaria: e.target.value }));
                      setCustomColorTouched(true);
                    }}
                    className="mt-1.5 h-8 w-full cursor-pointer rounded-md border-0 bg-transparent"
                  />
                </label>
                <label className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-2.5 text-center text-xs">
                  <span className="block font-medium text-zinc-600">Fundo</span>
                  <input
                    type="color"
                    value={cores.fundo}
                    onChange={(e) => {
                      setCores((prev) => ({ ...prev, fundo: e.target.value }));
                      setCustomColorTouched(true);
                    }}
                    className="mt-1.5 h-8 w-full cursor-pointer rounded-md border-0 bg-transparent"
                  />
                </label>
              </div>
            </div>

            {/* CTAs principais */}
            <div className="space-y-2.5 border-t border-zinc-100 pt-4">
              <Link
                to={bioUrl}
                className="transition-surface flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold shadow-xs active:scale-[0.99]"
                style={{ backgroundColor: cores.primaria, color: primaryFg }}
              >
                <Sparkles className="h-4 w-4" />
                Criar prévia e abrir Link na Bio
                <ArrowRight className="h-4 w-4" />
              </Link>

              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  to={appUrl}
                  className="transition-surface inline-flex items-center justify-center gap-1.5 rounded-2xl border border-zinc-300 bg-white px-4 py-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  App de Agendamentos
                </Link>
                <Link
                  to={adminUrl}
                  className="transition-surface inline-flex items-center justify-center gap-1.5 rounded-2xl border border-zinc-300 bg-white px-4 py-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Painel /admin
                </Link>
              </div>
            </div>
          </section>

          {/* Mini prévia ao vivo */}
          <aside className="rounded-3xl border border-zinc-200/90 bg-white p-4 shadow-xs">
            <p className="mb-3 text-xs font-semibold text-zinc-500">
              Prévia ao vivo do seu espaço
            </p>

            <div
              className="overflow-hidden rounded-3xl border border-black/8"
              style={{ backgroundColor: cores.fundo }}
            >
              <div className="relative flex min-h-[210px] items-center overflow-hidden">
                <img
                  src={nichoConfig.fotoCapaUrl}
                  alt={nichoConfig.label}
                  className="absolute inset-0 h-full w-full object-cover object-left-top"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background: `linear-gradient(92deg, rgba(255,255,255,0) 20%, ${cores.fundo}CC 46%, ${cores.fundo} 62%)`,
                  }}
                />
                <div className="relative z-10 ml-auto flex w-[58%] flex-col items-center px-3 py-5 text-center">
                  <div
                    className="flex h-12 w-9 items-center justify-center rounded-full border"
                    style={{ borderColor: cores.primaria }}
                  >
                    <span
                      className="font-editorial text-sm font-semibold"
                      style={{ color: cores.primaria }}
                    >
                      {monogram}
                    </span>
                  </div>
                  <p
                    className="font-editorial mt-2 text-lg font-semibold leading-tight"
                    style={{ color: cores.primaria }}
                  >
                    {displayName}
                  </p>
                  <p
                    className="mt-1 text-[10px] font-medium tracking-[0.14em] uppercase opacity-75"
                    style={{ color: cores.primaria }}
                  >
                    {nichoConfig.subtitulo}
                  </p>
                </div>
              </div>

              <div className="space-y-2 p-3">
                <div
                  className="flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-semibold"
                  style={{ backgroundColor: cores.primaria, color: primaryFg }}
                >
                  <span>Agendamento Online</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
                <div
                  className="rounded-2xl px-3.5 py-2.5 text-xs font-medium text-zinc-700"
                  style={{ backgroundColor: cores.secundaria }}
                >
                  {nichoConfig.servicos[0]?.nome} ·{' '}
                  <span className="tabular-nums font-semibold">
                    R$ {nichoConfig.servicos[0]?.preco}
                  </span>
                </div>
              </div>
            </div>

            <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">
              Foto padrão do nicho aplicada na demonstração. Ao fechar o contrato, trocamos pela sua foto e logotipo reais.
            </p>
          </aside>
        </div>
      </main>
    </div>
  );
}
