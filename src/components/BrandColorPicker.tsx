import { Check, Pipette } from 'lucide-react';
import type { StudioCores } from '../types/domain';

export interface PalettePreset {
  id: string;
  nome: string;
  cores: StudioCores;
}

export const PALETTE_PRESETS: PalettePreset[] = [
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
    id: 'terracota-quente',
    nome: 'Terracota',
    cores: { primaria: '#9A4D3A', secundaria: '#F6EAE5', fundo: '#FBF7F5' },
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

interface BrandColorPickerProps {
  cores: StudioCores;
  onChange: (nextCores: StudioCores) => void;
  showPresets?: boolean;
}

const COLOR_SLOTS: Array<{
  key: keyof StudioCores;
  label: string;
}> = [
  { key: 'primaria', label: 'Principal' },
  { key: 'secundaria', label: 'Secundária' },
  { key: 'fundo', label: 'Fundo' },
];

export function BrandColorPicker({
  cores,
  onChange,
  showPresets = true,
}: BrandColorPickerProps) {
  return (
    <div className="space-y-3.5">
      {showPresets && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PALETTE_PRESETS.map((preset) => {
            const selected =
              cores.primaria.toLowerCase() === preset.cores.primaria.toLowerCase() &&
              cores.secundaria.toLowerCase() === preset.cores.secundaria.toLowerCase() &&
              cores.fundo.toLowerCase() === preset.cores.fundo.toLowerCase();

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange({ ...preset.cores })}
                className={`transition-surface flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left ${
                  selected
                    ? 'border-zinc-900 bg-zinc-900 text-white shadow-xs'
                    : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-300'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex shrink-0 -space-x-1.5" aria-hidden="true">
                    <span
                      className="h-4 w-4 rounded-full ring-2 ring-white"
                      style={{ backgroundColor: preset.cores.primaria }}
                    />
                    <span
                      className="h-4 w-4 rounded-full ring-2 ring-white"
                      style={{ backgroundColor: preset.cores.secundaria }}
                    />
                    <span
                      className="h-4 w-4 rounded-full ring-2 ring-white"
                      style={{ backgroundColor: preset.cores.fundo }}
                    />
                  </div>
                  <span className="truncate text-xs font-semibold">{preset.nome}</span>
                </div>
                {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2.5">
        {COLOR_SLOTS.map(({ key, label }) => {
          const hex = cores[key];
          return (
            <label
              key={key}
              className="transition-surface group relative flex cursor-pointer flex-col items-center rounded-2xl border border-zinc-200 bg-white px-2.5 py-3 text-center shadow-2xs hover:border-zinc-300 active:scale-[0.98]"
            >
              <div className="relative">
                <span
                  className="block h-11 w-11 rounded-full shadow-xs ring-1 ring-inset ring-black/15"
                  style={{ backgroundColor: hex }}
                />
                <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-xs">
                  <Pipette className="h-2.5 w-2.5" />
                </span>
              </div>

              <span className="mt-2 text-xs font-semibold text-zinc-800">{label}</span>
              <span className="tabular-nums mt-0.5 text-[11px] font-medium uppercase text-zinc-400">
                {hex}
              </span>

              {/* Input nativo invisível cobrindo todo o card para abrir o seletor do celular */}
              <input
                type="color"
                aria-label={`Escolher cor ${label}`}
                value={hex}
                onChange={(e) =>
                  onChange({
                    ...cores,
                    [key]: e.target.value,
                  })
                }
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}
