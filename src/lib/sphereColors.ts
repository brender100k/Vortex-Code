export const DEFAULT_SPHERE_COLOR = '#E53935';
export const SPHERE_COLOR_STORAGE_KEY = 'vortex_sphere_color';

export interface SphereColorPreset {
  id: string;
  label: string;
  hex: string;
}

export const SPHERE_COLOR_PRESETS: SphereColorPreset[] = [
  { id: 'vortex_crimson', label: 'Carmesim', hex: '#E53935' },
  { id: 'orbital_blue', label: 'Azul Orbital', hex: '#3B82F6' },
  { id: 'neural_cyan', label: 'Ciano', hex: '#06B6D4' },
  { id: 'emerald', label: 'Esmeralda', hex: '#10B981' },
  { id: 'amber', label: 'Âmbar Solar', hex: '#F59E0B' },
  { id: 'violet', label: 'Violeta', hex: '#8B5CF6' },
  { id: 'magenta', label: 'Rosa Plasma', hex: '#EC4899' },
  { id: 'silver', label: 'Prata Estelar', hex: '#E2E8F0' },
];

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface SpherePalette {
  hex: string;
  base: RgbColor;
  deep: RgbColor;
  mid: RgbColor;
  bright: RgbColor;
  coreHot: RgbColor;
  auraOuter: RgbColor;
}

export function normalizeHexColor(raw?: string | null, fallback = DEFAULT_SPHERE_COLOR): string {
  const s = String(raw || '').trim();
  const fullMatch = /^#?([0-9a-fA-F]{6})$/.exec(s);
  if (fullMatch) return `#${fullMatch[1].toUpperCase()}`;
  const shortMatch = /^#?([0-9a-fA-F]{3})$/.exec(s);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function hexToRgb(hex: string): RgbColor {
  const norm = normalizeHexColor(hex);
  const intVal = parseInt(norm.slice(1), 16);
  return {
    r: (intVal >> 16) & 255,
    g: (intVal >> 8) & 255,
    b: intVal & 255,
  };
}

function clampChannel(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function mixRgb(a: RgbColor, b: RgbColor, t: number): RgbColor {
  return {
    r: clampChannel(a.r + (b.r - a.r) * t),
    g: clampChannel(a.g + (b.g - a.g) * t),
    b: clampChannel(a.b + (b.b - a.b) * t),
  };
}

export function rgba(c: RgbColor, alpha: number): string {
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

export function deriveSpherePalette(rawHex?: string | null): SpherePalette {
  const hex = normalizeHexColor(rawHex);
  const base = hexToRgb(hex);
  const black: RgbColor = { r: 8, g: 8, b: 12 };
  const white: RgbColor = { r: 255, g: 255, b: 255 };

  // Keep deep/aura rich even for very dark or very bright user picks
  const luminance = (0.2126 * base.r + 0.7152 * base.g + 0.0722 * base.b) / 255;
  const liftedBase = luminance < 0.14 ? mixRgb(base, white, 0.24) : base;

  return {
    hex,
    base: liftedBase,
    deep: mixRgb(liftedBase, black, 0.56),
    mid: mixRgb(liftedBase, black, 0.16),
    bright: mixRgb(liftedBase, white, 0.36),
    coreHot: mixRgb(liftedBase, white, 0.76),
    auraOuter: mixRgb(liftedBase, black, 0.72),
  };
}

export function loadSavedSphereColor(): string {
  if (typeof window === 'undefined') return DEFAULT_SPHERE_COLOR;
  try {
    return normalizeHexColor(window.localStorage.getItem(SPHERE_COLOR_STORAGE_KEY));
  } catch {
    return DEFAULT_SPHERE_COLOR;
  }
}

export function saveSphereColorLocally(hex: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SPHERE_COLOR_STORAGE_KEY, normalizeHexColor(hex));
  } catch {
    // ignore
  }
}
