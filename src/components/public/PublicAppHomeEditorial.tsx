import { useState } from 'react';
import { ArrowRight, ChevronRight, Clock, MapPin, MessageCircle } from 'lucide-react';
import { formatCurrencyBRL, formatDurationPt } from '../../lib/formatters';
import { getDayOfWeekKey, getTodayBrtISO } from '../../lib/slots';
import { getContrastForeground } from '../../lib/theme';
import type { Servico, Studio } from '../../types/domain';

interface PublicAppHomeEditorialProps {
  studio: Studio;
  servicos: Servico[];
  onStartBooking: () => void;
  onSelectServiceAndBook: (servicoId: string) => void;
  onOpenBio?: () => void;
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

export function PublicAppHomeEditorial({
  studio,
  servicos,
  onStartBooking,
  onSelectServiceAndBook,
  onOpenBio,
}: PublicAppHomeEditorialProps) {
  const [capaError, setCapaError] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const activeServices = servicos.filter((s) => s.ativo);
  const expHoje = studio.expediente[getDayOfWeekKey(getTodayBrtISO())];
  const isOpen = Boolean(expHoje?.ativo);
  const whatsappLink = studio.linksBio.find((l) => l.tipo === 'whatsapp');
  const mapsLink = studio.linksBio.find((l) => l.tipo === 'maps');

  const showCapaAvatar = Boolean(studio.fotoCapaUrl && !capaError);
  const showLogoInHero = Boolean(studio.logoUrl && !logoError);
  const ctaFg = getContrastForeground(studio.cores.secundaria || '#f4f4f5');
  const isPrimaryVeryDark = getContrastForeground(studio.cores.primaria || '#18181b') === '#ffffff';

  return (
    <div className="space-y-6 pb-10">
      {/* Cabeçalho Atelier */}
      <header className="flex flex-col items-center pt-1 text-center">
        {showCapaAvatar ? (
          <div
            className="rounded-full border p-1 shadow-xs"
            style={{
              borderColor: 'color-mix(in srgb, var(--studio-secondary) 85%, var(--studio-primary))',
              backgroundColor: 'rgba(255,255,255,0.65)',
            }}
          >
            <img
              src={studio.fotoCapaUrl}
              alt={studio.nome}
              onError={() => setCapaError(true)}
              className="h-[76px] w-[76px] rounded-full object-cover object-[center_18%]"
            />
          </div>
        ) : (
          <div
            className="flex h-[74px] w-[52px] items-center justify-center rounded-full border p-[3px]"
            style={{
              borderColor: 'color-mix(in srgb, var(--studio-primary) 70%, transparent)',
            }}
          >
            <div
              className="flex h-full w-full items-center justify-center rounded-full border"
              style={{
                borderColor: 'color-mix(in srgb, var(--studio-primary) 28%, transparent)',
              }}
            >
              <span
                className="font-editorial text-[22px] font-medium tracking-tight"
                style={{ color: 'var(--studio-primary)' }}
              >
                {getMonogram(studio.nome)}
              </span>
            </div>
          </div>
        )}

        <h1
          className="font-editorial mt-3 text-[30px] font-semibold leading-[1.06] tracking-tight"
          style={{ color: 'var(--studio-primary)' }}
        >
          {studio.nome}
        </h1>

        <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[0.06em] text-zinc-600 uppercase">
          <span
            className={`h-1.5 w-1.5 rounded-full ${isOpen ? 'bg-emerald-600' : 'bg-zinc-400'}`}
          />
          {isOpen ? `Aberto hoje · ${expHoje!.inicio}–${expHoje!.fim}` : 'Fechado hoje'}
        </p>

        <div className="my-3 flex w-28 items-center gap-2">
          <span
            className="h-px flex-1 opacity-25"
            style={{ backgroundColor: 'var(--studio-primary)' }}
          />
          <span
            className="h-1.5 w-1.5 rotate-45 opacity-55"
            style={{ backgroundColor: 'var(--studio-primary)' }}
          />
          <span
            className="h-px flex-1 opacity-25"
            style={{ backgroundColor: 'var(--studio-primary)' }}
          />
        </div>

        {onOpenBio && (
          <button
            type="button"
            onClick={onOpenBio}
            className="text-xs font-medium underline underline-offset-4 opacity-80 hover:opacity-100"
            style={{ color: 'var(--studio-primary)' }}
          >
            Voltar ao Link na Bio
          </button>
        )}
      </header>

      {/* Card Convite de Agendamento com integração natural da logo preta & dourada */}
      <section
        className="bio-card-shadow relative overflow-hidden rounded-[28px] border p-6 text-center"
        style={{
          backgroundColor: showLogoInHero && isPrimaryVeryDark ? '#0B0A09' : 'var(--studio-primary)',
          borderColor: 'color-mix(in srgb, var(--studio-secondary) 45%, transparent)',
          color: 'var(--studio-primary-fg)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full opacity-20 blur-2xl"
          style={{ backgroundColor: 'var(--studio-secondary)' }}
        />

        {showLogoInHero ? (
          <div
            className={`mx-auto mb-4 flex justify-center ${
              isPrimaryVeryDark
                ? ''
                : 'w-fit rounded-2xl border bg-[#0B0A09] px-4 py-2 shadow-xs'
            }`}
            style={
              isPrimaryVeryDark
                ? undefined
                : { borderColor: 'color-mix(in srgb, var(--studio-secondary) 60%, transparent)' }
            }
          >
            <img
              src={studio.logoUrl}
              alt={studio.nome}
              onError={() => setLogoError(true)}
              className="h-24 w-auto max-w-[235px] object-contain sm:h-28"
            />
          </div>
        ) : (
          <p className="text-[10px] font-semibold tracking-[0.26em] uppercase opacity-75">
            Agendamento Online
          </p>
        )}

        <h2 className="font-editorial text-[28px] font-medium leading-[1.08]">
          Reserve seu momento
        </h2>
        <p className="mx-auto mt-2 max-w-[30ch] text-xs leading-relaxed opacity-85">
          Escolha seus procedimentos, consulte o calendário em tempo real e garanta seu horário.
        </p>
        <button
          type="button"
          onClick={onStartBooking}
          className="transition-surface mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 text-xs font-semibold tracking-[0.08em] uppercase shadow-xs hover:opacity-95 active:scale-[0.99]"
          style={{
            backgroundColor: 'var(--studio-secondary)',
            color: ctaFg,
          }}
        >
          Escolher data e horário
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* Menu de Procedimentos estilo Atelier */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between px-1">
          <h2
            className="font-editorial text-2xl font-semibold"
            style={{ color: 'var(--studio-primary)' }}
          >
            Menu de Procedimentos
          </h2>
          <button
            type="button"
            onClick={onStartBooking}
            className="text-xs font-medium underline underline-offset-4 opacity-80"
            style={{ color: 'var(--studio-primary)' }}
          >
            Combinar vários
          </button>
        </div>

        <div className="bio-card-shadow divide-y divide-zinc-200/70 rounded-[28px] border border-white/95 bg-white/92 px-4">
          {activeServices.map((srv) => (
            <button
              key={srv.id}
              type="button"
              onClick={() => onSelectServiceAndBook(srv.id)}
              className="group flex w-full items-center justify-between gap-3 py-4 text-left"
            >
              <div className="min-w-0">
                <p className="font-editorial text-[20px] font-semibold leading-tight text-zinc-900 group-hover:opacity-80">
                  {srv.nome}
                </p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
                  <Clock className="h-3 w-3" />
                  {formatDurationPt(srv.duracaoMinutos)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                <span
                  className="tabular-nums text-sm font-semibold"
                  style={{ color: 'var(--studio-primary)' }}
                >
                  {formatCurrencyBRL(srv.preco)}
                </span>
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-black/8 bg-[#FAF8F5] transition-transform group-hover:translate-x-0.5"
                  style={{ color: 'var(--studio-primary)' }}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {(whatsappLink || mapsLink) && (
        <div className="grid grid-cols-2 gap-2.5">
          {whatsappLink && (
            <a
              href={whatsappLink.url}
              target="_blank"
              rel="noopener noreferrer"
              className="bio-card-shadow flex items-center justify-center gap-2 rounded-full border border-white/90 bg-white/90 py-3 text-xs font-semibold text-zinc-800 hover:bg-white"
            >
              <MessageCircle className="h-4 w-4 text-emerald-700" />
              WhatsApp
            </a>
          )}
          {mapsLink && (
            <a
              href={mapsLink.url}
              target="_blank"
              rel="noopener noreferrer"
              className="bio-card-shadow flex items-center justify-center gap-2 rounded-full border border-white/90 bg-white/90 py-3 text-xs font-semibold text-zinc-800 hover:bg-white"
            >
              <MapPin className="h-4 w-4" style={{ color: 'var(--studio-primary)' }} />
              Localização
            </a>
          )}
        </div>
      )}
    </div>
  );
}
