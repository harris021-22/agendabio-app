import { useState } from 'react';
import {
  Calendar,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  Instagram,
  MapPin,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import type { DiaSemanaKey, LinkBio, LinkBioTipo, Studio } from '../../types/domain';

interface PublicBioTabProps {
  studio: Studio;
  onStartBooking: () => void;
  onOpenMyBookings: () => void;
}

const WEEKDAY_LABELS: Array<{ key: DiaSemanaKey; label: string }> = [
  { key: '1', label: 'Segunda' },
  { key: '2', label: 'Terça' },
  { key: '3', label: 'Quarta' },
  { key: '4', label: 'Quinta' },
  { key: '5', label: 'Sexta' },
  { key: '6', label: 'Sábado' },
  { key: '0', label: 'Domingo' },
];

function splitStudioTitle(fullName: string): { kicker: string | null; mainName: string } {
  const match = fullName
    .trim()
    .match(/^(Studio|Espaço|Clínica|Clinica|Atelier|Barbearia)\s+(.+)$/i);
  if (!match) {
    return { kicker: null, mainName: fullName.trim() };
  }
  return {
    kicker: match[1].toUpperCase(),
    mainName: match[2].trim(),
  };
}

function getMonogram(name: string): string {
  const ignore = new Set([
    '&',
    'studio',
    'clinica',
    'clínica',
    'atelier',
    'barbearia',
    'espaco',
    'espaço',
    'de',
    'da',
    'do',
    'e',
  ]);
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => /[a-zA-ZÀ-ÿ0-9]/.test(w));
  const meaningful = words.filter((w) => !ignore.has(w.toLowerCase()));
  const source = meaningful.length >= 2 ? meaningful : words;
  if (source.length === 0) return 'AB';
  if (source.length === 1) return source[0].slice(0, 2).toUpperCase();
  return `${source[0][0]}${source[1][0]}`.toUpperCase();
}

function defaultDescriptionForTipo(tipo: LinkBioTipo): string {
  if (tipo === 'whatsapp') return 'Tire suas dúvidas ou converse diretamente com nossa equipe.';
  if (tipo === 'instagram') return 'Veja resultados, avaliações e conteúdos exclusivos.';
  if (tipo === 'maps') return 'Um ambiente acolhedor, sofisticado e preparado para você.';
  return 'Acesse para saber mais informações.';
}

function LinkCardIcon({ tipo }: { tipo: LinkBioTipo }) {
  if (tipo === 'whatsapp') return <MessageCircle className="h-5 w-5 stroke-[1.6]" />;
  if (tipo === 'instagram') return <Sparkles className="h-5 w-5 stroke-[1.6]" />;
  if (tipo === 'maps') return <MapPin className="h-5 w-5 stroke-[1.6]" />;
  return <ExternalLink className="h-5 w-5 stroke-[1.6]" />;
}

function QuickSocialIcon({ tipo }: { tipo: LinkBioTipo }) {
  if (tipo === 'instagram') return <Instagram className="h-4 w-4 stroke-[1.6]" />;
  if (tipo === 'whatsapp') return <MessageCircle className="h-4 w-4 stroke-[1.6]" />;
  if (tipo === 'maps') return <MapPin className="h-4 w-4 stroke-[1.6]" />;
  return <Globe className="h-4 w-4 stroke-[1.6]" />;
}

export function PublicBioTab({
  studio,
  onStartBooking,
  onOpenMyBookings,
}: PublicBioTabProps) {
  const [heroImgError, setHeroImgError] = useState(false);
  const [hoursOpen, setHoursOpen] = useState(false);

  const heroPhoto = !heroImgError ? studio.fotoCapaUrl || studio.logoUrl : '';
  const hasHeroPhoto = Boolean(heroPhoto);
  const monogram = getMonogram(studio.nome);
  const { kicker, mainName } = splitStudioTitle(studio.nome);

  const quickSocials: LinkBio[] = studio.linksBio.slice(0, 3);

  return (
    <div className="relative -mx-4 -mt-5 overflow-hidden pb-8">
      {/* Onda orgânica de fundo suave inspirada no layout editorial */}
      <svg
        aria-hidden="true"
        viewBox="0 0 430 460"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 top-[290px] h-[460px] w-full opacity-55"
      >
        <path
          d="M0,72 C95,12 185,128 295,64 C355,28 400,45 430,78 L430,460 L0,460 Z"
          fill="var(--studio-secondary)"
          fillOpacity="0.45"
        />
      </svg>

      {/* Cabeçalho Editorial Full-Bleed */}
      <header
        className="relative overflow-hidden"
        style={{ backgroundColor: 'var(--studio-bg)' }}
      >
        {hasHeroPhoto ? (
          <div className="relative min-h-[348px] w-full">
            {/* Retrato confinado à faixa esquerda para nunca colidir com o texto à direita */}
            <div className="pointer-events-none absolute inset-y-0 left-0 w-[50%] overflow-hidden">
              <img
                src={heroPhoto}
                alt={studio.nome}
                onError={() => setHeroImgError(true)}
                className="h-full w-full object-cover object-[center_14%]"
              />
              {/* Degradê suave apenas na costura direita e base da foto */}
              <div
                aria-hidden="true"
                className="absolute inset-y-0 right-0 w-16"
                style={{
                  background:
                    'linear-gradient(to right, rgba(255,255,255,0), var(--studio-bg))',
                }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-16"
                style={{
                  background:
                    'linear-gradient(to bottom, rgba(255,255,255,0), var(--studio-bg))',
                }}
              />
            </div>

            {/* Brilho suave no canto superior direito */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full opacity-55 blur-2xl"
              style={{ backgroundColor: 'var(--studio-secondary)' }}
            />

            {/* Transição geral da base para a pilha de cartões */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-12"
              style={{
                background:
                  'linear-gradient(to bottom, rgba(255,255,255,0), var(--studio-bg))',
              }}
            />

            {/* Coluna editorial direita limpa: Monograma oval + Kicker + Nome serifado + Bio + Ícones */}
            <div className="relative z-10 ml-auto flex min-h-[348px] w-[55%] flex-col items-center justify-center px-3 pt-5 pb-8 text-center">
              <div
                className="flex h-[70px] w-[48px] items-center justify-center rounded-full border p-[3px]"
                style={{
                  borderColor:
                    'color-mix(in srgb, var(--studio-primary) 70%, transparent)',
                }}
              >
                <div
                  className="flex h-full w-full items-center justify-center rounded-full border"
                  style={{
                    borderColor:
                      'color-mix(in srgb, var(--studio-primary) 28%, transparent)',
                  }}
                >
                  <span
                    className="font-editorial text-[22px] font-medium tracking-tight"
                    style={{ color: 'var(--studio-primary)' }}
                  >
                    {monogram}
                  </span>
                </div>
              </div>

              {kicker && (
                <span
                  className="mt-2.5 text-[9.5px] font-semibold tracking-[0.28em] uppercase opacity-75"
                  style={{ color: 'var(--studio-primary)' }}
                >
                  {kicker}
                </span>
              )}

              <h1
                className={`font-editorial text-[26px] font-semibold leading-[1.04] tracking-tight ${
                  kicker ? 'mt-0.5' : 'mt-3'
                }`}
                style={{ color: 'var(--studio-primary)' }}
              >
                {mainName}
              </h1>

              {studio.subtitulo && (
                <p
                  className="mt-1 text-[9.5px] font-medium tracking-[0.2em] uppercase opacity-75"
                  style={{ color: 'var(--studio-primary)' }}
                >
                  {studio.subtitulo}
                </p>
              )}

              <div className="my-2.5 flex w-24 items-center gap-2">
                <span
                  className="h-px flex-1 opacity-25"
                  style={{ backgroundColor: 'var(--studio-primary)' }}
                />
                <span
                  className="h-1 w-1 rotate-45 opacity-50"
                  style={{ backgroundColor: 'var(--studio-primary)' }}
                />
                <span
                  className="h-px flex-1 opacity-25"
                  style={{ backgroundColor: 'var(--studio-primary)' }}
                />
              </div>

              {studio.bio && (
                <p className="max-w-[23ch] text-[11px] leading-[1.45] text-zinc-600">
                  {studio.bio}
                </p>
              )}

              {quickSocials.length > 0 && (
                <div className="mt-3 flex items-center justify-center gap-1.5">
                  {quickSocials.map((item, idx) => (
                    <a
                      key={`quick-${idx}`}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={item.titulo}
                      className="transition-surface flex h-7 w-7 items-center justify-center rounded-md border border-black/10 bg-white/70 hover:bg-white"
                      style={{ color: 'var(--studio-primary)' }}
                    >
                      <QuickSocialIcon tipo={item.tipo} />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center px-6 pt-9 pb-8 text-center">
            <div
              className="flex h-[78px] w-[54px] items-center justify-center rounded-full border p-1"
              style={{ borderColor: 'var(--studio-primary)' }}
            >
              <span
                className="font-editorial text-2xl font-medium"
                style={{ color: 'var(--studio-primary)' }}
              >
                {monogram}
              </span>
            </div>

            {kicker && (
              <span
                className="mt-3 text-[10px] font-semibold tracking-[0.28em] uppercase opacity-75"
                style={{ color: 'var(--studio-primary)' }}
              >
                {kicker}
              </span>
            )}

            <h1
              className={`font-editorial text-3xl font-semibold leading-tight ${
                kicker ? 'mt-0.5' : 'mt-3.5'
              }`}
              style={{ color: 'var(--studio-primary)' }}
            >
              {mainName}
            </h1>

            {studio.subtitulo && (
              <p
                className="mt-1 text-xs font-medium tracking-[0.18em] uppercase opacity-80"
                style={{ color: 'var(--studio-primary)' }}
              >
                {studio.subtitulo}
              </p>
            )}

            {studio.bio && (
              <p className="mt-3 max-w-[38ch] text-sm leading-relaxed text-zinc-600">
                {studio.bio}
              </p>
            )}
          </div>
        )}
      </header>

      {/* Pilha de cards flutuantes arredondados estilo editorial */}
      <section
        aria-label="Ações e links do estúdio"
        className="relative z-20 -mt-3 space-y-2.5 px-4"
      >
        <button
          type="button"
          onClick={onStartBooking}
          className="bio-card-shadow transition-surface group flex w-full items-center gap-3.5 rounded-[28px] border border-white/95 bg-white/92 px-3.5 py-3 text-left backdrop-blur-xs hover:bg-white active:scale-[0.99]"
        >
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border shadow-2xs"
            style={{
              backgroundColor: 'var(--studio-secondary)',
              borderColor: 'color-mix(in srgb, var(--studio-primary) 22%, transparent)',
              color: 'var(--studio-primary)',
            }}
          >
            <Calendar className="h-[18px] w-[18px] stroke-[1.5]" />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="text-[13px] font-semibold tracking-[0.07em] uppercase"
              style={{ color: 'var(--studio-primary)' }}
            >
              Agendamento
            </p>
            <p className="mt-0.5 text-[11.5px] leading-snug text-zinc-600">
              Escolha seus serviços e reserve seu horário online.
            </p>
          </div>
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/6 bg-[#FAF8F5] transition-transform group-hover:translate-x-0.5"
            style={{ color: 'var(--studio-primary)' }}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={onStartBooking}
          className="bio-card-shadow transition-surface group flex w-full items-center gap-3.5 rounded-[28px] border border-white/95 bg-white/88 px-3.5 py-3 text-left backdrop-blur-xs hover:bg-white active:scale-[0.99]"
        >
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-black/6 bg-[#FAF8F5]"
            style={{ color: 'var(--studio-primary)' }}
          >
            <FileText className="h-[18px] w-[18px] stroke-[1.45]" />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="text-[13px] font-semibold tracking-[0.07em] uppercase"
              style={{ color: 'var(--studio-primary)' }}
            >
              Procedimentos
            </p>
            <p className="mt-0.5 text-[11.5px] leading-snug text-zinc-600">
              Conheça os procedimentos, valores e durações do studio.
            </p>
          </div>
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/6 bg-[#FAF8F5] transition-transform group-hover:translate-x-0.5"
            style={{ color: 'var(--studio-primary)' }}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenMyBookings}
          className="bio-card-shadow transition-surface group flex w-full items-center gap-3.5 rounded-[28px] border border-white/95 bg-white/88 px-3.5 py-3 text-left backdrop-blur-xs hover:bg-white active:scale-[0.99]"
        >
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-black/6 bg-[#FAF8F5]"
            style={{ color: 'var(--studio-primary)' }}
          >
            <CalendarCheck className="h-[18px] w-[18px] stroke-[1.45]" />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="text-[13px] font-semibold tracking-[0.07em] uppercase"
              style={{ color: 'var(--studio-primary)' }}
            >
              Meus Horários
            </p>
            <p className="mt-0.5 text-[11.5px] leading-snug text-zinc-600">
              Acompanhe seus atendimentos marcados ou desmarque fácil.
            </p>
          </div>
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/6 bg-[#FAF8F5] transition-transform group-hover:translate-x-0.5"
            style={{ color: 'var(--studio-primary)' }}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </div>
        </button>

        {studio.linksBio.map((link, index) => (
          <a
            key={`${link.titulo}-${index}`}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="bio-card-shadow transition-surface group flex w-full items-center gap-3.5 rounded-[28px] border border-white/95 bg-white/88 px-3.5 py-3 text-left backdrop-blur-xs hover:bg-white active:scale-[0.99]"
          >
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-black/6 bg-[#FAF8F5]"
              style={{ color: 'var(--studio-primary)' }}
            >
              <LinkCardIcon tipo={link.tipo} />
            </div>
            <div className="min-w-0 flex-1">
              <p
                className="text-[13px] font-semibold tracking-[0.07em] uppercase"
                style={{ color: 'var(--studio-primary)' }}
              >
                {link.titulo}
              </p>
              <p className="mt-0.5 text-[11.5px] leading-snug text-zinc-600">
                {link.descricao?.trim() || defaultDescriptionForTipo(link.tipo)}
              </p>
            </div>
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/6 bg-[#FAF8F5] transition-transform group-hover:translate-x-0.5"
              style={{ color: 'var(--studio-primary)' }}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </div>
          </a>
        ))}

        {/* Horário de atendimento expansível */}
        <div className="bio-card-shadow overflow-hidden rounded-[28px] border border-white/95 bg-white/85 backdrop-blur-xs">
          <button
            type="button"
            onClick={() => setHoursOpen((prev) => !prev)}
            className="flex w-full items-center justify-between px-3.5 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-400/50"
          >
            <div className="flex items-center gap-3.5">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-full border border-black/6 bg-[#FAF8F5]"
                style={{ color: 'var(--studio-primary)' }}
              >
                <Clock className="h-[18px] w-[18px] stroke-[1.45]" />
              </div>
              <span
                className="text-[13px] font-semibold tracking-[0.07em] uppercase"
                style={{ color: 'var(--studio-primary)' }}
              >
                Horário de atendimento
              </span>
            </div>
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/6 bg-[#FAF8F5]"
              style={{ color: 'var(--studio-primary)' }}
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${hoursOpen ? 'rotate-180' : ''}`}
              />
            </div>
          </button>

          {hoursOpen && (
            <dl className="divide-y divide-black/5 border-t border-black/5 px-5 py-2 text-xs">
              {WEEKDAY_LABELS.map(({ key, label }) => {
                const dia = studio.expediente[key];
                return (
                  <div key={key} className="flex items-center justify-between py-2">
                    <dt className="text-zinc-600">{label}</dt>
                    <dd className="tabular-nums font-medium text-zinc-900">
                      {dia?.ativo ? `${dia.inicio} às ${dia.fim}` : 'Fechado'}
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
        </div>
      </section>

      {/* Rodapé editorial CONECTE-SE */}
      <footer className="relative z-10 mt-6 px-6 text-center">
        <p
          className="text-xs font-semibold tracking-[0.18em] uppercase opacity-80"
          style={{ color: 'var(--studio-primary)' }}
        >
          Conecte-se
        </p>

        <div className="mx-auto my-3 flex w-36 items-center gap-2">
          <span
            className="h-px flex-1 opacity-25"
            style={{ backgroundColor: 'var(--studio-primary)' }}
          />
          <span
            className="h-1.5 w-1.5 rotate-45 opacity-45"
            style={{ backgroundColor: 'var(--studio-primary)' }}
          />
          <span
            className="h-px flex-1 opacity-25"
            style={{ backgroundColor: 'var(--studio-primary)' }}
          />
        </div>

        {quickSocials.length > 0 && (
          <div className="flex items-center justify-center gap-4">
            {quickSocials.map((item, idx) => (
              <a
                key={`footer-social-${idx}`}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={item.titulo}
                className="transition-surface rounded-full p-2 opacity-80 hover:opacity-100"
                style={{ color: 'var(--studio-primary)' }}
              >
                <QuickSocialIcon tipo={item.tipo} />
              </a>
            ))}
          </div>
        )}

        <p className="mt-4 text-[11px] text-zinc-500">
          © {new Date().getFullYear()} {studio.nome}. Todos os direitos reservados.
        </p>
      </footer>
    </div>
  );
}
