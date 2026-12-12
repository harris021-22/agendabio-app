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

  const quickSocials: LinkBio[] = studio.linksBio.slice(0, 3);

  return (
    <div className="-mx-4 -mt-5 pb-10">
      {/* Cabeçalho Editorial Full-Bleed */}
      <header
        className="relative overflow-hidden"
        style={{ backgroundColor: 'var(--studio-bg)' }}
      >
        {hasHeroPhoto ? (
          <div className="relative min-h-[370px] w-full">
            {/* Foto de fundo editorial com sujeito à esquerda */}
            <img
              src={heroPhoto}
              alt={studio.nome}
              onError={() => setHeroImgError(true)}
              className="absolute inset-0 h-full w-full object-cover object-left-top"
            />

            {/* Véu suave da esquerda para direita para dar leitura impecável à coluna editorial */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(92deg, rgba(255,255,255,0) 22%, color-mix(in srgb, var(--studio-bg) 78%, transparent) 45%, var(--studio-bg) 60%)',
              }}
            />

            {/* Transição suave para a pilha de cartões na base */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-20"
              style={{
                background:
                  'linear-gradient(to bottom, rgba(255,255,255,0), var(--studio-bg))',
              }}
            />

            {/* Coluna editorial direita: Monograma oval + Nome serifado + Bio + Ícones */}
            <div className="relative z-10 ml-auto flex min-h-[370px] w-[58%] flex-col items-center justify-center px-4 pt-6 pb-10 text-center">
              <div
                className="flex h-[76px] w-[54px] items-center justify-center rounded-full border p-1"
                style={{ borderColor: 'var(--studio-primary)' }}
              >
                <div
                  className="flex h-full w-full items-center justify-center rounded-full border"
                  style={{
                    borderColor:
                      'color-mix(in srgb, var(--studio-primary) 35%, transparent)',
                  }}
                >
                  <span
                    className="font-editorial text-2xl font-medium tracking-tight"
                    style={{ color: 'var(--studio-primary)' }}
                  >
                    {monogram}
                  </span>
                </div>
              </div>

              <h1
                className="font-editorial mt-3.5 text-[28px] font-semibold leading-[1.06] tracking-tight"
                style={{ color: 'var(--studio-primary)' }}
              >
                {studio.nome}
              </h1>

              {studio.subtitulo && (
                <p
                  className="mt-1.5 text-[11px] font-medium tracking-[0.16em] uppercase opacity-80"
                  style={{ color: 'var(--studio-primary)' }}
                >
                  {studio.subtitulo}
                </p>
              )}

              <div className="my-3 flex w-28 items-center gap-2">
                <span
                  className="h-px flex-1 opacity-30"
                  style={{ backgroundColor: 'var(--studio-primary)' }}
                />
                <span
                  className="h-1.5 w-1.5 rotate-45 opacity-55"
                  style={{ backgroundColor: 'var(--studio-primary)' }}
                />
                <span
                  className="h-px flex-1 opacity-30"
                  style={{ backgroundColor: 'var(--studio-primary)' }}
                />
              </div>

              {studio.bio && (
                <p className="max-w-[26ch] text-xs leading-relaxed text-zinc-700">
                  {studio.bio}
                </p>
              )}

              {quickSocials.length > 0 && (
                <div className="mt-4 flex items-center justify-center gap-2">
                  {quickSocials.map((item, idx) => (
                    <a
                      key={`quick-${idx}`}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={item.titulo}
                      className="transition-surface flex h-8 w-8 items-center justify-center rounded-lg bg-white/95 shadow-xs hover:scale-105"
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
              className="flex h-[82px] w-[60px] items-center justify-center rounded-full border p-1"
              style={{ borderColor: 'var(--studio-primary)' }}
            >
              <span
                className="font-editorial text-2xl font-medium"
                style={{ color: 'var(--studio-primary)' }}
              >
                {monogram}
              </span>
            </div>

            <h1
              className="font-editorial mt-4 text-3xl font-semibold leading-tight"
              style={{ color: 'var(--studio-primary)' }}
            >
              {studio.nome}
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

      {/* Pilha de cards flutuantes arredondados */}
      <section
        aria-label="Ações e links do estúdio"
        className="relative z-20 -mt-5 space-y-3.5 px-4"
      >
        <button
          type="button"
          onClick={onStartBooking}
          className="bio-card-shadow transition-surface group flex w-full items-center gap-4 rounded-[26px] border border-white/90 bg-white/90 px-4 py-4 text-left backdrop-blur-xs hover:bg-white active:scale-[0.99]"
        >
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-xs"
            style={{
              backgroundColor: 'var(--studio-primary)',
              color: 'var(--studio-primary-fg)',
            }}
          >
            <Calendar className="h-5 w-5 stroke-[1.7]" />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="text-sm font-semibold tracking-[0.06em] uppercase"
              style={{ color: 'var(--studio-primary)' }}
            >
              Agendamento
            </p>
            <p className="mt-0.5 text-xs leading-snug text-zinc-600">
              Escolha seus serviços e reserve seu horário online em tempo real.
            </p>
          </div>
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-xs transition-transform group-hover:translate-x-0.5"
            style={{ color: 'var(--studio-primary)' }}
          >
            <ChevronRight className="h-4 w-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={onStartBooking}
          className="bio-card-shadow transition-surface group flex w-full items-center gap-4 rounded-[26px] border border-white/90 bg-white/85 px-4 py-4 text-left backdrop-blur-xs hover:bg-white active:scale-[0.99]"
        >
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white shadow-xs"
            style={{ color: 'var(--studio-primary)' }}
          >
            <FileText className="h-5 w-5 stroke-[1.6]" />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="text-sm font-semibold tracking-[0.06em] uppercase"
              style={{ color: 'var(--studio-primary)' }}
            >
              Procedimentos
            </p>
            <p className="mt-0.5 text-xs leading-snug text-zinc-600">
              Conheça os procedimentos, valores e durações disponíveis no studio.
            </p>
          </div>
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-xs transition-transform group-hover:translate-x-0.5"
            style={{ color: 'var(--studio-primary)' }}
          >
            <ChevronRight className="h-4 w-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenMyBookings}
          className="bio-card-shadow transition-surface group flex w-full items-center gap-4 rounded-[26px] border border-white/90 bg-white/85 px-4 py-4 text-left backdrop-blur-xs hover:bg-white active:scale-[0.99]"
        >
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white shadow-xs"
            style={{ color: 'var(--studio-primary)' }}
          >
            <CalendarCheck className="h-5 w-5 stroke-[1.6]" />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="text-sm font-semibold tracking-[0.06em] uppercase"
              style={{ color: 'var(--studio-primary)' }}
            >
              Meus Horários
            </p>
            <p className="mt-0.5 text-xs leading-snug text-zinc-600">
              Acompanhe seus atendimentos marcados ou desmarque com facilidade.
            </p>
          </div>
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-xs transition-transform group-hover:translate-x-0.5"
            style={{ color: 'var(--studio-primary)' }}
          >
            <ChevronRight className="h-4 w-4" />
          </div>
        </button>

        {studio.linksBio.map((link, index) => (
          <a
            key={`${link.titulo}-${index}`}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="bio-card-shadow transition-surface group flex w-full items-center gap-4 rounded-[26px] border border-white/90 bg-white/85 px-4 py-4 text-left backdrop-blur-xs hover:bg-white active:scale-[0.99]"
          >
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white shadow-xs"
              style={{ color: 'var(--studio-primary)' }}
            >
              <LinkCardIcon tipo={link.tipo} />
            </div>
            <div className="min-w-0 flex-1">
              <p
                className="truncate text-sm font-semibold tracking-[0.06em] uppercase"
                style={{ color: 'var(--studio-primary)' }}
              >
                {link.titulo}
              </p>
              <p className="mt-0.5 text-xs leading-snug text-zinc-600">
                {link.descricao?.trim() || defaultDescriptionForTipo(link.tipo)}
              </p>
            </div>
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-xs transition-transform group-hover:translate-x-0.5"
              style={{ color: 'var(--studio-primary)' }}
            >
              <ChevronRight className="h-4 w-4" />
            </div>
          </a>
        ))}

        {/* Horário de atendimento expansível */}
        <div className="bio-card-shadow overflow-hidden rounded-[26px] border border-white/90 bg-white/80 backdrop-blur-xs">
          <button
            type="button"
            onClick={() => setHoursOpen((prev) => !prev)}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-400/50"
          >
            <div className="flex items-center gap-3">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-xs"
                style={{ color: 'var(--studio-primary)' }}
              >
                <Clock className="h-4 w-4 stroke-[1.6]" />
              </div>
              <span
                className="text-xs font-semibold tracking-[0.06em] uppercase"
                style={{ color: 'var(--studio-primary)' }}
              >
                Horário de atendimento
              </span>
            </div>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${hoursOpen ? 'rotate-180' : ''}`}
              style={{ color: 'var(--studio-primary)' }}
            />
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
      <footer className="mt-8 px-6 text-center">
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
