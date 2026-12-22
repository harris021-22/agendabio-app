import { CalendarDays, Clock3, LayoutGrid } from 'lucide-react';
import type { BookingUiStyle } from '../../lib/bookingTimeline';
import type { StudioCores } from '../../types/domain';

interface BookingStyleSwitcherProps {
  activeStyle: BookingUiStyle;
  onChange: (style: BookingUiStyle) => void;
  currentCores?: StudioCores;
  onSelectPalette?: (cores: StudioCores) => void;
}

const OPTIONS: Array<{ id: BookingUiStyle; label: string; icon: typeof LayoutGrid }> = [
  { id: 'atual', label: 'Atual', icon: LayoutGrid },
  { id: 'editorial', label: 'Opção 1 · Editorial', icon: CalendarDays },
  { id: 'timeline', label: 'Opção 2 · Linha do Tempo', icon: Clock3 },
];

export const DEMO_BRAND_PALETTES: Array<{ id: string; label: string; cores: StudioCores }> = [
  {
    id: 'onix-ouro',
    label: 'Ônix & Ouro',
    cores: { primaria: '#141210', secundaria: '#E8D5AE', fundo: '#FAF7F1' },
  },
  {
    id: 'ouro-bronze',
    label: 'Ouro Bronze',
    cores: { primaria: '#8A682F', secundaria: '#F3E7CC', fundo: '#FCF9F4' },
  },
  {
    id: 'carbono-areia',
    label: 'Carbono & Areia',
    cores: { primaria: '#1B1815', secundaria: '#DFC286', fundo: '#F4EDE3' },
  },
];

export function BookingStyleSwitcher({
  activeStyle,
  onChange,
  currentCores,
  onSelectPalette,
}: BookingStyleSwitcherProps) {
  return (
    <div className="mb-4 space-y-2 rounded-2xl border border-zinc-200/90 bg-white/90 p-1.5 shadow-2xs backdrop-blur-xs">
      <div className="grid grid-cols-3 gap-1">
        {OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = activeStyle === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className="transition-surface flex items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11px] font-semibold leading-tight"
              style={{
                backgroundColor: active ? 'var(--studio-primary)' : 'transparent',
                color: active ? 'var(--studio-primary-fg)' : '#52525b',
              }}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{opt.label}</span>
            </button>
          );
        })}
      </div>

      {activeStyle === 'editorial' && onSelectPalette && (
        <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-zinc-100 pt-2 pb-0.5">
          <span className="mr-0.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
            Paleta:
          </span>
          {DEMO_BRAND_PALETTES.map((pal) => {
            const isSelected =
              currentCores?.primaria.toLowerCase() === pal.cores.primaria.toLowerCase() &&
              currentCores?.secundaria.toLowerCase() === pal.cores.secundaria.toLowerCase();
            return (
              <button
                key={pal.id}
                type="button"
                onClick={() => onSelectPalette(pal.cores)}
                className={`transition-surface inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                  isSelected
                    ? 'border-zinc-900 bg-zinc-900 text-white'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                <span className="inline-flex -space-x-1">
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-white/80"
                    style={{ backgroundColor: pal.cores.primaria }}
                  />
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-white/80"
                    style={{ backgroundColor: pal.cores.secundaria }}
                  />
                </span>
                {pal.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
