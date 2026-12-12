import type { StudioCores } from '../types/domain';

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  return null;
}

/**
 * Calcula cor de texto (#ffffff ou #18181b) com contraste WCAG adequado sobre a cor de fundo.
 */
export function getContrastForeground(hex: string): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return '#ffffff';
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.42 ? '#18181b' : '#ffffff';
}

export function applyStudioTheme(cores: StudioCores): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const primaria = cores.primaria || '#18181b';
  const secundaria = cores.secundaria || '#f4f4f5';
  const fundo = cores.fundo || '#fafafa';

  root.style.setProperty('--studio-primary', primaria);
  root.style.setProperty('--studio-primary-fg', getContrastForeground(primaria));
  root.style.setProperty('--studio-secondary', secundaria);
  root.style.setProperty('--studio-bg', fundo);
}
