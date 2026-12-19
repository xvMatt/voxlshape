import { StudioTheme } from '../types/theme';

export const THEME_STORAGE_KEY = 'voxlshape_theme_v1';

export const UI_FONT_OPTIONS: Array<{ name: string; category: string }> = [
  { name: 'Plus Jakarta Sans', category: 'Geometric Sans' },
  { name: 'DM Sans', category: 'Clean Sans' },
  { name: 'Outfit', category: 'Modern Geometric' },
  { name: 'Manrope', category: 'Neo-Grotesque' },
  { name: 'Bricolage Grotesque', category: 'Expressive Sans' },
  { name: 'Public Sans', category: 'Neutral Sans' },
  { name: 'Sora', category: 'Technical Sans' },
  { name: 'Chakra Petch', category: 'Angular Tech' },
  { name: 'Archivo', category: 'Industrial Sans' },
  { name: 'Lora', category: 'Editorial Serif' },
  { name: 'Fraunces', category: 'Soft Display Serif' },
  { name: 'System UI', category: 'Native OS' },
];

export const MONO_FONT_OPTIONS: Array<{ name: string; category: string }> = [
  { name: 'JetBrains Mono', category: 'Studio Mono' },
  { name: 'Fira Code', category: 'Developer Mono' },
  { name: 'IBM Plex Mono', category: 'Technical Mono' },
  { name: 'Space Mono', category: 'Retro Mono' },
  { name: 'Source Code Pro', category: 'Clean Mono' },
  { name: 'System Monospace', category: 'Native OS' },
];

export const THEME_PRESETS: StudioTheme[] = [
  {
    id: 'obsidian-slate',
    name: 'Obsidian Slate',
    isLight: false,
    bgBase: '#111317',
    bgSurface: '#14171d',
    bgElevated: '#181b22',
    bgControl: '#1c2028',
    bgHover: '#232833',
    bgActive: '#2a3140',
    textPrimary: '#eef0f4',
    textSecondary: '#cbd2dc',
    textMuted: '#8b93a1',
    textOnAccent: '#ffffff',
    accent: '#4f86f7',
    accentHover: '#3d75eb',
    accentSoft: '#7fa9fa',
    borderColor: '#ffffff',
    borderOpacity: 0.1,
    danger: '#ef4444',
    overrideViewport: false,
    viewportBg: '#15181e',
    gridMajor: '#353c4a',
    gridMinor: '#232833',
    fontSans: 'Plus Jakarta Sans',
    fontMono: 'JetBrains Mono',
    fontScale: 1,
    letterSpacing: 0,
    radius: 6,
  },
  {
    id: 'pure-studio-light',
    name: 'Pure Studio Light',
    isLight: true,
    bgBase: '#eef1f6',
    bgSurface: '#ffffff',
    bgElevated: '#ffffff',
    bgControl: '#f4f6fa',
    bgHover: '#e6ebf3',
    bgActive: '#dbe3f0',
    textPrimary: '#111827',
    textSecondary: '#334155',
    textMuted: '#64748b',
    textOnAccent: '#ffffff',
    accent: '#2563eb',
    accentHover: '#1d4ed8',
    accentSoft: '#2563eb',
    borderColor: '#0f172a',
    borderOpacity: 0.12,
    danger: '#dc2626',
    overrideViewport: true,
    viewportBg: '#e4eaf2',
    gridMajor: '#94a3b8',
    gridMinor: '#cbd5e1',
    fontSans: 'DM Sans',
    fontMono: 'IBM Plex Mono',
    fontScale: 1,
    letterSpacing: 0,
    radius: 6,
  },
  {
    id: 'nordic-frost',
    name: 'Nordic Frost',
    isLight: false,
    bgBase: '#1b202b',
    bgSurface: '#222836',
    bgElevated: '#272e3e',
    bgControl: '#2e3648',
    bgHover: '#374157',
    bgActive: '#424e68',
    textPrimary: '#eceff4',
    textSecondary: '#d8dee9',
    textMuted: '#9aa5b8',
    textOnAccent: '#0f172a',
    accent: '#88c0d0',
    accentHover: '#74b2c4',
    accentSoft: '#8fbcbb',
    borderColor: '#e5e9f0',
    borderOpacity: 0.11,
    danger: '#bf616a',
    overrideViewport: true,
    viewportBg: '#1e2430',
    gridMajor: '#434c5e',
    gridMinor: '#2e3440',
    fontSans: 'Manrope',
    fontMono: 'JetBrains Mono',
    fontScale: 1,
    letterSpacing: 0,
    radius: 8,
  },
  {
    id: 'warm-espresso',
    name: 'Warm Espresso',
    isLight: false,
    bgBase: '#161210',
    bgSurface: '#1d1815',
    bgElevated: '#241e1a',
    bgControl: '#2c2520',
    bgHover: '#362d27',
    bgActive: '#42372f',
    textPrimary: '#f5efe9',
    textSecondary: '#d7ccc2',
    textMuted: '#9e8f82',
    textOnAccent: '#1c140e',
    accent: '#e09f3e',
    accentHover: '#cc8c2e',
    accentSoft: '#f2ba63',
    borderColor: '#f5e6d8',
    borderOpacity: 0.1,
    danger: '#e05a47',
    overrideViewport: true,
    viewportBg: '#1b1613',
    gridMajor: '#4a3d33',
    gridMinor: '#2e2620',
    fontSans: 'Outfit',
    fontMono: 'IBM Plex Mono',
    fontScale: 1,
    letterSpacing: 0,
    radius: 6,
  },
  {
    id: 'cyber-terminal',
    name: 'Phosphor Carbon',
    isLight: false,
    bgBase: '#0a0e0c',
    bgSurface: '#0f1512',
    bgElevated: '#131c17',
    bgControl: '#18241d',
    bgHover: '#1f3026',
    bgActive: '#263d30',
    textPrimary: '#e6f7ed',
    textSecondary: '#b7dec7',
    textMuted: '#6f9c82',
    textOnAccent: '#07170e',
    accent: '#22c55e',
    accentHover: '#16a34a',
    accentSoft: '#4ade80',
    borderColor: '#4ade80',
    borderOpacity: 0.16,
    danger: '#f87171',
    overrideViewport: true,
    viewportBg: '#0b100d',
    gridMajor: '#1e422e',
    gridMinor: '#13281c',
    fontSans: 'Chakra Petch',
    fontMono: 'Fira Code',
    fontScale: 1,
    letterSpacing: 0.01,
    radius: 2,
  },
  {
    id: 'sakura-paper',
    name: 'Alabaster Rose',
    isLight: true,
    bgBase: '#f7f2f4',
    bgSurface: '#fffcfd',
    bgElevated: '#ffffff',
    bgControl: '#f6edf0',
    bgHover: '#ede0e5',
    bgActive: '#e6d2da',
    textPrimary: '#24181e',
    textSecondary: '#4d3741',
    textMuted: '#826773',
    textOnAccent: '#ffffff',
    accent: '#d9467a',
    accentHover: '#be3667',
    accentSoft: '#d9467a',
    borderColor: '#3b1c2a',
    borderOpacity: 0.12,
    danger: '#dc2626',
    overrideViewport: true,
    viewportBg: '#f2e8ec',
    gridMajor: '#c2a6b2',
    gridMinor: '#dfd0d6',
    fontSans: 'Bricolage Grotesque',
    fontMono: 'Space Mono',
    fontScale: 1,
    letterSpacing: 0,
    radius: 10,
  },
  {
    id: 'blueprint-cad',
    name: 'Blueprint CAD',
    isLight: false,
    bgBase: '#0b1628',
    bgSurface: '#0f1e36',
    bgElevated: '#132645',
    bgControl: '#183057',
    bgHover: '#1f3d6e',
    bgActive: '#274b85',
    textPrimary: '#e8f3ff',
    textSecondary: '#bed7f5',
    textMuted: '#7da3d1',
    textOnAccent: '#071526',
    accent: '#38bdf8',
    accentHover: '#0ea5e9',
    accentSoft: '#7dd3fc',
    borderColor: '#7dd3fc',
    borderOpacity: 0.18,
    danger: '#fb7185',
    overrideViewport: true,
    viewportBg: '#0d1d35',
    gridMajor: '#29578c',
    gridMinor: '#173459',
    fontSans: 'Public Sans',
    fontMono: 'Source Code Pro',
    fontScale: 1,
    letterSpacing: 0.01,
    radius: 3,
  },
  {
    id: 'midnight-violet',
    name: 'Midnight Plum',
    isLight: false,
    bgBase: '#12101a',
    bgSurface: '#181524',
    bgElevated: '#1e1a2e',
    bgControl: '#252038',
    bgHover: '#2e2845',
    bgActive: '#3a3257',
    textPrimary: '#f2efff',
    textSecondary: '#cec6e6',
    textMuted: '#8f85ad',
    textOnAccent: '#ffffff',
    accent: '#9b72f2',
    accentHover: '#8558e6',
    accentSoft: '#b99af7',
    borderColor: '#d8ccff',
    borderOpacity: 0.11,
    danger: '#f43f5e',
    overrideViewport: true,
    viewportBg: '#151221',
    gridMajor: '#3e355e',
    gridMinor: '#26203b',
    fontSans: 'Sora',
    fontMono: 'JetBrains Mono',
    fontScale: 1,
    letterSpacing: 0,
    radius: 8,
  },
  {
    id: 'cupertino-light',
    name: 'Cupertino Light',
    isLight: true,
    bgBase: '#f1f2f6',
    bgSurface: '#ffffff',
    bgElevated: '#fbfbfd',
    bgControl: '#eceef3',
    bgHover: '#e3e6ee',
    bgActive: '#d8dde8',
    textPrimary: '#1d1d1f',
    textSecondary: '#3a3a3c',
    textMuted: '#6e6e73',
    textOnAccent: '#ffffff',
    accent: '#0071e3',
    accentHover: '#0062c4',
    accentSoft: '#0071e3',
    borderColor: '#1d1d1f',
    borderOpacity: 0.09,
    danger: '#ff3b30',
    overrideViewport: true,
    viewportBg: '#e8ebf0',
    gridMajor: '#9aa3b2',
    gridMinor: '#ccd2dc',
    fontSans: 'DM Sans',
    fontMono: 'IBM Plex Mono',
    fontScale: 1,
    letterSpacing: -0.01,
    radius: 10,
  },
  {
    id: 'space-graphite',
    name: 'Space Graphite',
    isLight: false,
    bgBase: '#131417',
    bgSurface: '#1c1e22',
    bgElevated: '#22242a',
    bgControl: '#282b32',
    bgHover: '#31353e',
    bgActive: '#3b404b',
    textPrimary: '#f5f5f7',
    textSecondary: '#c7c7cc',
    textMuted: '#8e8e93',
    textOnAccent: '#ffffff',
    accent: '#0a84ff',
    accentHover: '#2994ff',
    accentSoft: '#5aa9ff',
    borderColor: '#ffffff',
    borderOpacity: 0.11,
    danger: '#ff453a',
    overrideViewport: true,
    viewportBg: '#16181c',
    gridMajor: '#3a3e48',
    gridMinor: '#262930',
    fontSans: 'DM Sans',
    fontMono: 'IBM Plex Mono',
    fontScale: 1,
    letterSpacing: -0.008,
    radius: 10,
  },
];

export const DEFAULT_THEME: StudioTheme = THEME_PRESETS[0];

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = (hex || '#ffffff').trim().replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
    ];
  }
  return [255, 255, 255];
}

function rgbaFromHex(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgbTuple(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

const loadedGoogleFonts = new Set<string>(['Plus Jakarta Sans', 'JetBrains Mono']);

export function ensureFontLoaded(fontName: string) {
  if (typeof document === 'undefined') return;
  const trimmed = fontName.trim();
  if (
    !trimmed ||
    trimmed.toLowerCase() === 'system ui' ||
    trimmed.toLowerCase() === 'system monospace' ||
    loadedGoogleFonts.has(trimmed)
  ) {
    return;
  }
  loadedGoogleFonts.add(trimmed);
  const encoded = encodeURIComponent(trimmed).replace(/%20/g, '+');
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${encoded}:wght@400;500;600;700&display=swap`;
  document.head.appendChild(link);
}

function resolveFontStack(name: string, kind: 'sans' | 'mono'): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed.toLowerCase() === 'system ui') {
    return `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  }
  if (trimmed.toLowerCase() === 'system monospace') {
    return `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
  }
  const safe = trimmed.replace(/["']/g, '');
  return kind === 'mono'
    ? `"${safe}", ui-monospace, SFMono-Regular, monospace`
    : `"${safe}", -apple-system, BlinkMacSystemFont, sans-serif`;
}

export function applyThemeToDocument(theme: StudioTheme) {
  if (typeof document === 'undefined') return;
  ensureFontLoaded(theme.fontSans);
  ensureFontLoaded(theme.fontMono);

  const root = document.documentElement;
  const s = root.style;

  // Toggle dark/light class cleanly
  if (theme.isLight) {
    root.classList.remove('dark');
    root.classList.add('light');
  } else {
    root.classList.add('dark');
    root.classList.remove('light');
  }

  // Surface tokens
  s.setProperty('--vxl-bg-base', theme.bgBase);
  s.setProperty('--vxl-bg-surface', theme.bgSurface);
  s.setProperty('--vxl-bg-elevated', theme.bgElevated);
  s.setProperty('--vxl-bg-control', theme.bgControl);
  s.setProperty('--vxl-bg-hover', theme.bgHover);
  s.setProperty('--vxl-bg-active', theme.bgActive);

  // Text tokens
  s.setProperty('--vxl-text-primary', theme.textPrimary);
  s.setProperty('--vxl-text-secondary', theme.textSecondary);
  s.setProperty('--vxl-text-muted', theme.textMuted);
  s.setProperty('--vxl-text-on-accent', theme.textOnAccent);

  // Accent & semantic tokens
  s.setProperty('--vxl-accent', theme.accent);
  s.setProperty('--vxl-accent-hover', theme.accentHover);
  s.setProperty('--vxl-accent-soft', theme.accentSoft);
  s.setProperty('--vxl-accent-tint', rgbaFromHex(theme.accent, 0.17));
  s.setProperty('--vxl-accent-border', rgbaFromHex(theme.accent, 0.55));
  s.setProperty('--vxl-danger', theme.danger);
  s.setProperty('--vxl-danger-bg', rgbaFromHex(theme.danger, 0.22));

  // Borders & subtle hover overlays
  const bo = Math.max(0, Math.min(1, theme.borderOpacity));
  s.setProperty('--vxl-border-subtle', rgbaFromHex(theme.borderColor, bo * 0.78));
  s.setProperty('--vxl-border', rgbaFromHex(theme.borderColor, bo));
  s.setProperty('--vxl-border-strong', rgbaFromHex(theme.borderColor, Math.min(1, bo * 1.7)));
  s.setProperty('--vxl-hover-overlay', rgbaFromHex(theme.borderColor, 0.06));
  s.setProperty('--vxl-hover-overlay-strong', rgbaFromHex(theme.borderColor, 0.12));
  s.setProperty(
    '--vxl-track-bg',
    rgbaFromHex(theme.borderColor, theme.isLight ? Math.max(0.2, bo * 2.1) : Math.max(0.24, bo * 2.2))
  );
  s.setProperty('--vxl-scroll-thumb', rgbaFromHex(theme.borderColor, Math.max(0.12, bo * 1.4)));
  s.setProperty('--vxl-scroll-thumb-hover', rgbaFromHex(theme.borderColor, Math.max(0.24, bo * 2.4)));

  // Viewport backdrop
  s.setProperty('--vxl-viewport-bg', theme.viewportBg);

  // Typography
  s.setProperty('--font-sans', resolveFontStack(theme.fontSans, 'sans'));
  s.setProperty('--font-mono', resolveFontStack(theme.fontMono, 'mono'));
  s.setProperty('--vxl-letter-spacing', `${theme.letterSpacing}em`);
  const clampedScale = Math.max(0.75, Math.min(1.5, theme.fontScale || 1));
  root.style.fontSize = `${(16 * clampedScale).toFixed(2)}px`;

  // Dynamic Corner Radius scale across all Tailwind rounded-* utilities
  const r = Math.max(0, Math.min(20, theme.radius));
  s.setProperty('--radius-xs', `${Math.max(0, r * 0.35).toFixed(1)}px`);
  s.setProperty('--radius-sm', `${Math.max(0, r * 0.6).toFixed(1)}px`);
  s.setProperty('--radius-md', `${r.toFixed(1)}px`);
  s.setProperty('--radius-lg', `${(r * 1.35).toFixed(1)}px`);
  s.setProperty('--radius-xl', `${(r * 1.85).toFixed(1)}px`);

  // Semantic frosted-glass tokens for Canvas (floating modern) UI style
  s.setProperty(
    '--vxl-glass-bg',
    theme.isLight ? rgbaFromHex(theme.bgSurface, 0.78) : rgbaFromHex(theme.bgSurface, 0.68)
  );
  s.setProperty(
    '--vxl-glass-elevated',
    theme.isLight ? rgbaFromHex(theme.bgElevated, 0.88) : rgbaFromHex(theme.bgElevated, 0.8)
  );
  s.setProperty(
    '--vxl-glass-control',
    theme.isLight ? 'rgba(15, 23, 42, 0.055)' : 'rgba(255, 255, 255, 0.08)'
  );
  s.setProperty(
    '--vxl-glass-border',
    theme.isLight ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.13)'
  );
  s.setProperty(
    '--vxl-glass-rim',
    theme.isLight
      ? 'inset 0 1px 0 rgba(255, 255, 255, 0.85)'
      : 'inset 0 1px 0 rgba(255, 255, 255, 0.09)'
  );
  s.setProperty(
    '--vxl-glass-shadow',
    theme.isLight
      ? '0 14px 40px rgba(15, 23, 42, 0.10), 0 2px 8px rgba(15, 23, 42, 0.05)'
      : '0 18px 48px rgba(0, 0, 0, 0.48), 0 4px 12px rgba(0, 0, 0, 0.28)'
  );
  s.setProperty(
    '--vxl-glass-thumb',
    theme.isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(255, 255, 255, 0.16)'
  );
  s.setProperty(
    '--vxl-glass-thumb-shadow',
    theme.isLight
      ? '0 1px 4px rgba(15, 23, 42, 0.14), 0 0 0 0.5px rgba(15, 23, 42, 0.06)'
      : '0 1px 4px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.12)'
  );
}

export function loadSavedTheme(): StudioTheme {
  if (typeof window === 'undefined') return DEFAULT_THEME;
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_THEME;
    return { ...DEFAULT_THEME, ...parsed };
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveThemeToStorage(theme: StudioTheme) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // ignore storage errors
  }
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Generates a cohesive, high-contrast random StudioTheme (dark or light). */
export function generateRandomTheme(lightMode = false): StudioTheme {
  const baseHue = Math.floor(Math.random() * 360);
  const accentHue = (baseHue + (Math.random() > 0.5 ? 160 : 35) + Math.floor(Math.random() * 50)) % 360;
  const fontChoice = UI_FONT_OPTIONS[Math.floor(Math.random() * (UI_FONT_OPTIONS.length - 1))].name;
  const monoChoice = MONO_FONT_OPTIONS[Math.floor(Math.random() * (MONO_FONT_OPTIONS.length - 1))].name;

  if (lightMode) {
    return {
      id: `custom-${Date.now()}`,
      name: 'Custom Light',
      isLight: true,
      bgBase: hslToHex(baseHue, 0.14, 0.94),
      bgSurface: hslToHex(baseHue, 0.1, 0.99),
      bgElevated: '#ffffff',
      bgControl: hslToHex(baseHue, 0.16, 0.95),
      bgHover: hslToHex(baseHue, 0.18, 0.9),
      bgActive: hslToHex(baseHue, 0.22, 0.85),
      textPrimary: hslToHex(baseHue, 0.28, 0.12),
      textSecondary: hslToHex(baseHue, 0.18, 0.28),
      textMuted: hslToHex(baseHue, 0.12, 0.46),
      textOnAccent: '#ffffff',
      accent: hslToHex(accentHue, 0.72, 0.46),
      accentHover: hslToHex(accentHue, 0.74, 0.39),
      accentSoft: hslToHex(accentHue, 0.72, 0.42),
      borderColor: hslToHex(baseHue, 0.3, 0.15),
      borderOpacity: 0.13,
      danger: '#dc2626',
      overrideViewport: true,
      viewportBg: hslToHex(baseHue, 0.16, 0.9),
      gridMajor: hslToHex(baseHue, 0.16, 0.64),
      gridMinor: hslToHex(baseHue, 0.16, 0.8),
      fontSans: fontChoice,
      fontMono: monoChoice,
      fontScale: 1,
      letterSpacing: 0,
      radius: [3, 6, 8, 10][Math.floor(Math.random() * 4)],
    };
  }

  return {
    id: `custom-${Date.now()}`,
    name: 'Custom Dark',
    isLight: false,
    bgBase: hslToHex(baseHue, 0.22, 0.07),
    bgSurface: hslToHex(baseHue, 0.22, 0.1),
    bgElevated: hslToHex(baseHue, 0.22, 0.13),
    bgControl: hslToHex(baseHue, 0.22, 0.16),
    bgHover: hslToHex(baseHue, 0.22, 0.2),
    bgActive: hslToHex(baseHue, 0.24, 0.25),
    textPrimary: hslToHex(baseHue, 0.14, 0.95),
    textSecondary: hslToHex(baseHue, 0.14, 0.82),
    textMuted: hslToHex(baseHue, 0.12, 0.58),
    textOnAccent: '#ffffff',
    accent: hslToHex(accentHue, 0.78, 0.6),
    accentHover: hslToHex(accentHue, 0.78, 0.52),
    accentSoft: hslToHex(accentHue, 0.82, 0.72),
    borderColor: hslToHex(baseHue, 0.3, 0.92),
    borderOpacity: 0.11,
    danger: '#ef4444',
    overrideViewport: true,
    viewportBg: hslToHex(baseHue, 0.24, 0.09),
    gridMajor: hslToHex(baseHue, 0.22, 0.28),
    gridMinor: hslToHex(baseHue, 0.22, 0.16),
    fontSans: fontChoice,
    fontMono: monoChoice,
    fontScale: 1,
    letterSpacing: 0,
    radius: [2, 6, 8, 10][Math.floor(Math.random() * 4)],
  };
}
