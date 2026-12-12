import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Pipette, X } from 'lucide-react';
import { getContrastForeground } from '../lib/theme';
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

const SLOT_QUICK_SWATCHES: Record<keyof StudioCores, string[]> = {
  primaria: [
    '#856552',
    '#8C3B4A',
    '#9A4D3A',
    '#1F3B2E',
    '#28525C',
    '#1C1917',
    '#5B3E63',
    '#B07D4F',
    '#334155',
    '#9F1239',
  ],
  secundaria: [
    '#F4ECE6',
    '#F4EAEB',
    '#F6EAE5',
    '#E9EFEA',
    '#EBF1F3',
    '#EFECE8',
    '#F3ECF5',
    '#F6EFE4',
    '#ECEFF4',
    '#FCE7F3',
  ],
  fundo: [
    '#F9F4F0',
    '#FCF8F8',
    '#FBF7F5',
    '#F6F7F4',
    '#F7F9FA',
    '#FAF9F6',
    '#FFFFFF',
    '#F4F4F5',
    '#FAF5FF',
    '#FFFBEB',
  ],
};

interface HsvColor {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

function normalizeHex(raw: string): string | null {
  const clean = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean}`.toUpperCase();
  }
  return null;
}

function hexToHsv(hex: string): HsvColor {
  const norm = normalizeHex(hex) || '#856552';
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h, s, v };
}

function hsvToHex(h: number, s: number, v: number): string {
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const vn = Math.max(0, Math.min(100, v)) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = vn - c;

  let rp = 0;
  let gp = 0;
  let bp = 0;

  if (h < 60) {
    rp = c;
    gp = x;
  } else if (h < 120) {
    rp = x;
    gp = c;
  } else if (h < 180) {
    gp = c;
    bp = x;
  } else if (h < 240) {
    gp = x;
    bp = c;
  } else if (h < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();

  return `#${toHex(rp)}${toHex(gp)}${toHex(bp)}`;
}

interface BrandColorPickerProps {
  cores: StudioCores;
  onChange: (nextCores: StudioCores) => void;
  showPresets?: boolean;
}

const COLOR_SLOTS: Array<{
  key: keyof StudioCores;
  label: string;
  sheetTitle: string;
}> = [
  { key: 'primaria', label: 'Principal', sheetTitle: 'Cor Principal' },
  { key: 'secundaria', label: 'Secundária', sheetTitle: 'Cor Secundária' },
  { key: 'fundo', label: 'Fundo', sheetTitle: 'Cor de Fundo' },
];

export function BrandColorPicker({
  cores,
  onChange,
  showPresets = true,
}: BrandColorPickerProps) {
  const [activeSlot, setActiveSlot] = useState<keyof StudioCores | null>(null);
  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(cores.primaria));
  const [hexDraft, setHexDraft] = useState<string>(cores.primaria.toUpperCase());

  const svAreaRef = useRef<HTMLDivElement | null>(null);
  const hueBarRef = useRef<HTMLDivElement | null>(null);

  const openSlotSheet = (slot: keyof StudioCores) => {
    const initial = normalizeHex(cores[slot]) || cores[slot].toUpperCase();
    setActiveSlot(slot);
    setHsv(hexToHsv(initial));
    setHexDraft(initial);
  };

  const applyHsvChange = useCallback(
    (next: HsvColor) => {
      setHsv(next);
      const nextHex = hsvToHex(next.h, next.s, next.v);
      setHexDraft(nextHex);
      if (activeSlot) {
        onChange({
          ...cores,
          [activeSlot]: nextHex,
        });
      }
    },
    [activeSlot, cores, onChange]
  );

  const applyHexDirect = (hex: string) => {
    const norm = normalizeHex(hex);
    if (!norm) return;
    setHsv(hexToHsv(norm));
    setHexDraft(norm);
    if (activeSlot) {
      onChange({
        ...cores,
        [activeSlot]: norm,
      });
    }
  };

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const el = svAreaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * 100;
    const v = (1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))) * 100;
    applyHsvChange({ h: hsv.h, s, v });
  };

  const updateHueFromPointer = (clientX: number) => {
    const el = hueBarRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    applyHsvChange({ h: Math.round(ratio * 360) % 360, s: hsv.s, v: hsv.v });
  };

  useEffect(() => {
    if (!activeSlot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveSlot(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSlot]);

  const activeSlotMeta = COLOR_SLOTS.find((s) => s.key === activeSlot);
  const currentHex = activeSlot ? cores[activeSlot].toUpperCase() : '#856552';
  const huePureHex = hsvToHex(hsv.h, 100, 100);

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
            <button
              key={key}
              type="button"
              onClick={() => openSlotSheet(key)}
              className="transition-surface flex flex-col items-center rounded-2xl border border-zinc-200 bg-white px-2.5 py-3 text-center shadow-2xs hover:border-zinc-300 active:scale-[0.98]"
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
            </button>
          );
        })}
      </div>

      {/* Bottom Sheet customizado para seleção de cor no celular e desktop */}
      {activeSlot && activeSlotMeta && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setActiveSlot(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Selecionar ${activeSlotMeta.sheetTitle}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="h-9 w-9 shrink-0 rounded-full ring-1 ring-inset ring-black/15 shadow-xs"
                  style={{ backgroundColor: currentHex }}
                />
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    {activeSlotMeta.sheetTitle}
                  </h3>
                  <p className="tabular-nums text-xs uppercase text-zinc-500">
                    {currentHex}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveSlot(null)}
                aria-label="Fechar seletor de cor"
                className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Área 2D Saturação / Brilho */}
            <div
              ref={svAreaRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                updateSvFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (e.buttons > 0 || e.pointerType === 'touch') {
                  updateSvFromPointer(e.clientX, e.clientY);
                }
              }}
              className="relative mt-4 h-44 w-full cursor-crosshair touch-none select-none overflow-hidden rounded-2xl ring-1 ring-inset ring-black/10"
              style={{
                backgroundColor: huePureHex,
                backgroundImage:
                  'linear-gradient(to top, #000000, rgba(0,0,0,0)), linear-gradient(to right, #ffffff, rgba(255,255,255,0))',
              }}
            >
              <span
                className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md ring-1 ring-black/25"
                style={{
                  left: `${hsv.s}%`,
                  top: `${100 - hsv.v}%`,
                  backgroundColor: currentHex,
                }}
              />
            </div>

            {/* Barra de Matiz (Hue) */}
            <div
              ref={hueBarRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                updateHueFromPointer(e.clientX);
              }}
              onPointerMove={(e) => {
                if (e.buttons > 0 || e.pointerType === 'touch') {
                  updateHueFromPointer(e.clientX);
                }
              }}
              className="relative mt-3.5 h-5 w-full cursor-pointer touch-none select-none rounded-full ring-1 ring-inset ring-black/10"
              style={{
                background:
                  'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
              }}
            >
              <span
                className="pointer-events-none absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md ring-1 ring-black/25"
                style={{
                  left: `${(hsv.h / 360) * 100}%`,
                  backgroundColor: huePureHex,
                }}
              />
            </div>

            {/* Tons sugeridos para este papel */}
            <div className="mt-4">
              <p className="mb-2 text-[11px] font-semibold text-zinc-500">
                Tons recomendados
              </p>
              <div className="grid grid-cols-5 gap-2">
                {SLOT_QUICK_SWATCHES[activeSlot].map((swatch) => {
                  const isCurrent = currentHex.toLowerCase() === swatch.toLowerCase();
                  return (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => applyHexDirect(swatch)}
                      aria-label={`Selecionar ${swatch}`}
                      className={`transition-surface flex h-9 items-center justify-center rounded-xl ring-1 ring-inset ${
                        isCurrent
                          ? 'ring-2 ring-zinc-900 scale-95'
                          : 'ring-black/12 hover:scale-95'
                      }`}
                      style={{ backgroundColor: swatch }}
                    >
                      {isCurrent && (
                        <Check
                          className="h-3.5 w-3.5"
                          style={{ color: getContrastForeground(swatch) }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Código HEX + Botão Confirmar */}
            <div className="mt-4 flex items-center gap-2.5">
              <div className="flex w-32 shrink-0 items-center rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5">
                <input
                  type="text"
                  aria-label="Código hexadecimal"
                  value={hexDraft}
                  maxLength={7}
                  onChange={(e) => {
                    const nextVal = e.target.value.toUpperCase();
                    setHexDraft(nextVal);
                    const valid = normalizeHex(nextVal);
                    if (valid) {
                      setHsv(hexToHsv(valid));
                      onChange({
                        ...cores,
                        [activeSlot]: valid,
                      });
                    }
                  }}
                  className="tabular-nums w-full bg-transparent text-xs font-semibold uppercase text-zinc-900 outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setActiveSlot(null)}
                className="flex-1 rounded-xl py-2.5 text-sm font-semibold shadow-xs"
                style={{
                  backgroundColor: cores.primaria,
                  color: getContrastForeground(cores.primaria),
                }}
              >
                Confirmar cor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
