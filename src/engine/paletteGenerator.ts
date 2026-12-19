import { PaletteGeneratorConfig, PaletteHarmony, PaletteSwatch } from '../types/voxel';
import { generateId } from './voxelMath';

// ============================================================
// Exact OKLab / OKLCH <-> sRGB Perceptual Color Space Math
// ============================================================

export interface Oklch {
  l: number; // 0..1
  c: number; // 0..0.37
  h: number; // 0..360 degrees
}

export interface Oklab {
  L: number;
  a: number;
  b: number;
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  if (c <= 0) return 0;
  if (c >= 1) return 1;
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    clamp(r).toString(16).padStart(2, '0') +
    clamp(g).toString(16).padStart(2, '0') +
    clamp(b).toString(16).padStart(2, '0')
  );
}

export function hexToOklab(hex: string): Oklab {
  const [r8, g8, b8] = hexToRgb(hex);
  const r = srgbToLinear(r8 / 255);
  const g = srgbToLinear(g8 / 255);
  const b = srgbToLinear(b8 / 255);

  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return {
    L: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_,
  };
}

export function hexToOklch(hex: string): Oklch {
  const { L, a, b } = hexToOklab(hex);
  const c = Math.sqrt(a * a + b * b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: L, c, h };
}

function oklabToLinearRgb(L: number, a: number, b: number): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

function inSrgbGamut(r: number, g: number, b: number): boolean {
  const eps = 0.0005;
  return r >= -eps && r <= 1 + eps && g >= -eps && g <= 1 + eps && b >= -eps && b <= 1 + eps;
}

/**
 * Converts OKLCH to sRGB Hex with perceptual chroma gamut clipping
 * (preserves exact lightness & hue while clamping chroma cleanly into sRGB)
 */
export function oklchToHex(l: number, c: number, h: number): string {
  const L = Math.max(0.02, Math.min(0.985, l));
  const rad = (((h % 360) + 360) % 360) * (Math.PI / 180);
  const cosH = Math.cos(rad);
  const sinH = Math.sin(rad);

  let [r, g, b] = oklabToLinearRgb(L, c * cosH, c * sinH);

  if (!inSrgbGamut(r, g, b)) {
    let lo = 0;
    let hi = c;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5;
      const [mr, mg, mb] = oklabToLinearRgb(L, mid * cosH, mid * sinH);
      if (inSrgbGamut(mr, mg, mb)) {
        lo = mid;
        r = mr;
        g = mg;
        b = mb;
      } else {
        hi = mid;
      }
    }
  }

  return rgbToHex(linearToSrgb(r) * 255, linearToSrgb(g) * 255, linearToSrgb(b) * 255);
}

// ============================================================
// Painterly Hue-Shifted Ramp Generator
// ============================================================

function wrapHue(h: number): number {
  return ((h % 360) + 360) % 360;
}

function shortestHueDelta(from: number, to: number): number {
  let d = ((to - from + 540) % 360) - 180;
  return d;
}

/**
 * Deterministic PRNG (Mulberry32) so seeds reproduce exact palettes
 */
function createRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds a single artist-grade tonal ramp with:
 * - Even OKLCH perceptual lightness steps
 * - Painterly hue shifting (cool shadows toward indigo/violet, warm highlights toward sunlit gold)
 * - Natural chroma bell curve (rich midtones, tasteful shadows & highlights)
 */
function buildTonalRamp(opts: {
  baseHue: number;
  peakChroma: number;
  steps: number;
  minL: number;
  maxL: number;
  hueShift: number;
  shadowTargetHue?: number;
  highlightTargetHue?: number;
  rampName: string;
}): Array<{ hex: string; ramp: string }> {
  const {
    baseHue,
    peakChroma,
    steps,
    minL,
    maxL,
    hueShift,
    shadowTargetHue = 268,
    highlightTargetHue = 86,
    rampName,
  } = opts;

  const out: Array<{ hex: string; ramp: string }> = [];

  for (let i = 0; i < steps; i++) {
    const t = steps === 1 ? 0.5 : i / (steps - 1); // 0 = darkest shadow, 1 = brightest highlight
    // Smooth perceptual lightness distribution
    const L = minL + (maxL - minL) * Math.pow(t, 0.94);

    // Bell-shaped chroma curve peaking slightly above midtone
    const bell = Math.sin(Math.pow(t, 0.85) * Math.PI);
    const C = peakChroma * (0.42 + 0.58 * bell);

    // Painterly hue-shift toward cool shadows and warm highlights
    let H = baseHue;
    if (hueShift > 0.01) {
      if (t < 0.5) {
        const shadowAmount = (0.5 - t) * 2; // 0..1
        const delta = shortestHueDelta(baseHue, shadowTargetHue);
        H = wrapHue(baseHue + delta * shadowAmount * hueShift * 0.34);
      } else {
        const lightAmount = (t - 0.5) * 2; // 0..1
        const delta = shortestHueDelta(baseHue, highlightTargetHue);
        H = wrapHue(baseHue + delta * lightAmount * hueShift * 0.28);
      }
    }

    out.push({ hex: oklchToHex(L, C, H), ramp: rampName });
  }

  return out;
}

export interface HarmonyMeta {
  id: PaletteHarmony;
  label: string;
  description: string;
}

export const PALETTE_HARMONIES: HarmonyMeta[] = [
  { id: 'painterly', label: 'Painterly Studio', description: 'Warm-cool split with tinted structural neutrals' },
  { id: 'split_comp', label: 'Split Complementary', description: 'Balanced primary plus dual opposite accents' },
  { id: 'analogous', label: 'Analogous Calm', description: 'Harmonious adjacent hues with rich depth' },
  { id: 'triadic', label: 'Triadic Vibrant', description: 'Energetic three-way color balance for stylized art' },
  { id: 'pastel_arch', label: 'Pastel Architectural', description: 'Soft airy ceramics, plaster, and sunlit tones' },
  { id: 'nordic', label: 'Nordic Minimal', description: 'Muted slate, timber, pine, and focused ember pop' },
  { id: 'sunset_dusk', label: 'Sunset & Dusk', description: 'Golden ochre highlights into deep twilight indigo' },
  { id: 'cyber_industrial', label: 'Industrial Alloy', description: 'Steel grays, hazard amber, and precision cobalt' },
  { id: 'monochrome', label: 'Tinted Ink', description: 'Sophisticated single-hue value study with neutral anchor' },
];

export function generateGoodPalette(
  config: PaletteGeneratorConfig,
  existingPalette: PaletteSwatch[] = []
): PaletteSwatch[] {
  const rng = createRng(config.seed);
  const { harmony, baseHue, saturation, contrast, hueShift, swatchCount } = config;

  const minL = 0.34 - contrast * 0.16; // ~0.18 at high contrast
  const maxL = 0.78 + contrast * 0.16; // ~0.94 at high contrast
  const baseC = 0.04 + saturation * 0.16; // tasteful OKLCH chroma range (0.04 .. 0.20)

  const ramps: Array<{ hex: string; ramp: string }> = [];

  // Determine steps per ramp based on total swatch count (16, 24, or 32)
  const rampCount = swatchCount === 16 ? 4 : swatchCount === 32 ? 6 : 5;
  const stepsPerRamp = Math.floor(swatchCount / rampCount);
  const remainder = swatchCount - stepsPerRamp * rampCount;

  const getSteps = (idx: number) => stepsPerRamp + (idx < remainder ? 1 : 0);

  if (harmony === 'painterly') {
    const neutralHue = wrapHue(baseHue + 185);
    const secondaryHue = wrapHue(baseHue + 34 + (rng() - 0.5) * 14);
    const accentHue = wrapHue(baseHue + 162 + (rng() - 0.5) * 16);
    const foliageHue = wrapHue(138 + (rng() - 0.5) * 26);

    ramps.push(
      ...buildTonalRamp({ baseHue: neutralHue, peakChroma: 0.022, steps: getSteps(0), minL: minL - 0.02, maxL: maxL + 0.02, hueShift: hueShift * 0.6, rampName: 'Neutral' }),
      ...buildTonalRamp({ baseHue, peakChroma: baseC * 0.95, steps: getSteps(1), minL, maxL, hueShift, rampName: 'Primary' }),
      ...buildTonalRamp({ baseHue: secondaryHue, peakChroma: baseC * 0.8, steps: getSteps(2), minL: minL + 0.03, maxL, hueShift, rampName: 'Secondary' }),
      ...buildTonalRamp({ baseHue: accentHue, peakChroma: baseC * 1.15, steps: getSteps(3), minL: minL + 0.04, maxL: maxL - 0.02, hueShift: hueShift * 0.8, rampName: 'Accent' })
    );
    if (rampCount >= 5) {
      ramps.push(...buildTonalRamp({ baseHue: foliageHue, peakChroma: baseC * 0.82, steps: getSteps(4), minL, maxL: maxL - 0.04, hueShift, rampName: 'Organic' }));
    }
    if (rampCount >= 6) {
      ramps.push(...buildTonalRamp({ baseHue: wrapHue(baseHue + 65), peakChroma: baseC * 0.45, steps: getSteps(5), minL: minL + 0.02, maxL: maxL - 0.01, hueShift: hueShift * 0.5, rampName: 'Earth' }));
    }
  } else if (harmony === 'split_comp') {
    const c1 = wrapHue(baseHue + 150);
    const c2 = wrapHue(baseHue + 210);
    ramps.push(
      ...buildTonalRamp({ baseHue: wrapHue(baseHue + 180), peakChroma: 0.018, steps: getSteps(0), minL: minL - 0.02, maxL: maxL + 0.02, hueShift: hueShift * 0.5, rampName: 'Neutral' }),
      ...buildTonalRamp({ baseHue, peakChroma: baseC * 1.0, steps: getSteps(1), minL, maxL, hueShift, rampName: 'Primary' }),
      ...buildTonalRamp({ baseHue: c1, peakChroma: baseC * 0.95, steps: getSteps(2), minL: minL + 0.02, maxL, hueShift, rampName: 'Split A' }),
      ...buildTonalRamp({ baseHue: c2, peakChroma: baseC * 0.95, steps: getSteps(3), minL: minL + 0.02, maxL, hueShift, rampName: 'Split B' })
    );
    if (rampCount >= 5) {
      ramps.push(...buildTonalRamp({ baseHue: wrapHue(baseHue + 24), peakChroma: baseC * 0.55, steps: getSteps(4), minL: minL + 0.05, maxL, hueShift, rampName: 'Warm Bridge' }));
    }
    if (rampCount >= 6) {
      ramps.push(...buildTonalRamp({ baseHue: wrapHue(c1 + 30), peakChroma: baseC * 0.45, steps: getSteps(5), minL, maxL: maxL - 0.02, hueShift, rampName: 'Soft Mute' }));
    }
  } else if (harmony === 'analogous') {
    ramps.push(
      ...buildTonalRamp({ baseHue: wrapHue(baseHue + 12), peakChroma: 0.02, steps: getSteps(0), minL: minL - 0.02, maxL: maxL + 0.02, hueShift: hueShift * 0.5, rampName: 'Neutral' }),
      ...buildTonalRamp({ baseHue: wrapHue(baseHue - 30), peakChroma: baseC * 0.88, steps: getSteps(1), minL, maxL, hueShift, rampName: 'Cool Side' }),
      ...buildTonalRamp({ baseHue, peakChroma: baseC * 0.96, steps: getSteps(2), minL, maxL, hueShift, rampName: 'Primary' }),
      ...buildTonalRamp({ baseHue: wrapHue(baseHue + 32), peakChroma: baseC * 0.9, steps: getSteps(3), minL: minL + 0.02, maxL, hueShift, rampName: 'Warm Side' })
    );
    if (rampCount >= 5) {
      ramps.push(...buildTonalRamp({ baseHue: wrapHue(baseHue + 175), peakChroma: baseC * 1.1, steps: getSteps(4), minL: minL + 0.06, maxL: maxL - 0.02, hueShift: hueShift * 0.7, rampName: 'Key Accent' }));
    }
    if (rampCount >= 6) {
      ramps.push(...buildTonalRamp({ baseHue: wrapHue(baseHue + 60), peakChroma: baseC * 0.5, steps: getSteps(5), minL, maxL, hueShift, rampName: 'Muted' }));
    }
  } else if (harmony === 'triadic') {
    ramps.push(
      ...buildTonalRamp({ baseHue: wrapHue(baseHue + 200), peakChroma: 0.016, steps: getSteps(0), minL: minL - 0.03, maxL: maxL + 0.02, hueShift: hueShift * 0.4, rampName: 'Neutral' }),
      ...buildTonalRamp({ baseHue, peakChroma: baseC * 1.08, steps: getSteps(1), minL, maxL, hueShift, rampName: 'Triad 1' }),
      ...buildTonalRamp({ baseHue: wrapHue(baseHue + 120), peakChroma: baseC * 1.0, steps: getSteps(2), minL, maxL, hueShift, rampName: 'Triad 2' }),
      ...buildTonalRamp({ baseHue: wrapHue(baseHue + 240), peakChroma: baseC * 1.0, steps: getSteps(3), minL, maxL, hueShift, rampName: 'Triad 3' })
    );
    if (rampCount >= 5) {
      ramps.push(...buildTonalRamp({ baseHue: wrapHue(baseHue + 60), peakChroma: baseC * 0.55, steps: getSteps(4), minL: minL + 0.04, maxL, hueShift, rampName: 'Midtone' }));
    }
    if (rampCount >= 6) {
      ramps.push(...buildTonalRamp({ baseHue: wrapHue(baseHue + 180), peakChroma: baseC * 0.5, steps: getSteps(5), minL, maxL, hueShift, rampName: 'Soft Slate' }));
    }
  } else if (harmony === 'pastel_arch') {
    const pMin = Math.max(0.42, minL + 0.16);
    const pMax = Math.min(0.96, maxL + 0.05);
    const pC = Math.min(0.11, baseC * 0.65);
    ramps.push(
      ...buildTonalRamp({ baseHue: 78, peakChroma: 0.018, steps: getSteps(0), minL: 0.36, maxL: 0.96, hueShift: 0.3, rampName: 'Plaster' }),
      ...buildTonalRamp({ baseHue, peakChroma: pC, steps: getSteps(1), minL: pMin, maxL: pMax, hueShift: hueShift * 0.7, rampName: 'Ceramic' }),
      ...buildTonalRamp({ baseHue: wrapHue(baseHue + 45), peakChroma: pC * 0.9, steps: getSteps(2), minL: pMin, maxL: pMax, hueShift: hueShift * 0.7, rampName: 'Terracotta' }),
      ...buildTonalRamp({ baseHue: wrapHue(baseHue + 170), peakChroma: pC * 1.05, steps: getSteps(3), minL: pMin - 0.05, maxL: pMax - 0.03, hueShift: hueShift * 0.6, rampName: 'Accent' })
    );
    if (rampCount >= 5) {
      ramps.push(...buildTonalRamp({ baseHue: wrapHue(baseHue + 125), peakChroma: pC * 0.85, steps: getSteps(4), minL: pMin - 0.02, maxL: pMax - 0.02, hueShift: 0.5, rampName: 'Sage' }));
    }
    if (rampCount >= 6) {
      ramps.push(...buildTonalRamp({ baseHue: 245, peakChroma: 0.032, steps: getSteps(5), minL: 0.25, maxL: 0.78, hueShift: 0.4, rampName: 'Shadow' }));
    }
  } else if (harmony === 'nordic') {
    const nC = Math.min(0.10, baseC * 0.6);
    ramps.push(
      ...buildTonalRamp({ baseHue: 240, peakChroma: 0.022, steps: getSteps(0), minL: 0.19, maxL: 0.94, hueShift: 0.35, rampName: 'Slate' }),
      ...buildTonalRamp({ baseHue: wrapHue(62 + (rng() - 0.5) * 18), peakChroma: nC * 0.85, steps: getSteps(1), minL: 0.32, maxL: 0.88, hueShift: 0.5, rampName: 'Birch' }),
      ...buildTonalRamp({ baseHue: wrapHue(158 + (rng() - 0.5) * 20), peakChroma: nC * 0.9, steps: getSteps(2), minL: 0.24, maxL: 0.78, hueShift: 0.6, rampName: 'Pine' }),
      ...buildTonalRamp({ baseHue: wrapHue(baseHue), peakChroma: baseC * 1.15, steps: getSteps(3), minL: 0.34, maxL: 0.82, hueShift: 0.6, rampName: 'Ember Pop' })
    );
    if (rampCount >= 5) {
      ramps.push(...buildTonalRamp({ baseHue: 222, peakChroma: nC * 0.95, steps: getSteps(4), minL: 0.28, maxL: 0.84, hueShift: 0.4, rampName: 'Fjord' }));
    }
    if (rampCount >= 6) {
      ramps.push(...buildTonalRamp({ baseHue: 40, peakChroma: 0.035, steps: getSteps(5), minL: 0.25, maxL: 0.86, hueShift: 0.3, rampName: 'Linen' }));
    }
  } else if (harmony === 'sunset_dusk') {
    ramps.push(
      ...buildTonalRamp({ baseHue: 278, peakChroma: 0.065, steps: getSteps(0), minL: 0.17, maxL: 0.72, hueShift: 0.7, shadowTargetHue: 262, highlightTargetHue: 325, rampName: 'Twilight' }),
      ...buildTonalRamp({ baseHue: wrapHue(22 + (baseHue % 35)), peakChroma: baseC * 1.15, steps: getSteps(1), minL: 0.32, maxL: 0.88, hueShift: 0.9, shadowTargetHue: 345, highlightTargetHue: 88, rampName: 'Solar' }),
      ...buildTonalRamp({ baseHue: 348, peakChroma: baseC * 1.05, steps: getSteps(2), minL: 0.28, maxL: 0.82, hueShift: 0.8, shadowTargetHue: 290, highlightTargetHue: 55, rampName: 'Rose' }),
      ...buildTonalRamp({ baseHue: 215, peakChroma: baseC * 0.75, steps: getSteps(3), minL: 0.24, maxL: 0.86, hueShift: 0.5, rampName: 'Horizon' })
    );
    if (rampCount >= 5) {
      ramps.push(...buildTonalRamp({ baseHue: 68, peakChroma: 0.03, steps: getSteps(4), minL: 0.3, maxL: 0.95, hueShift: 0.4, rampName: 'Sand' }));
    }
    if (rampCount >= 6) {
      ramps.push(...buildTonalRamp({ baseHue: 170, peakChroma: baseC * 0.6, steps: getSteps(5), minL: 0.24, maxL: 0.78, hueShift: 0.5, rampName: 'Deep Sea' }));
    }
  } else if (harmony === 'cyber_industrial') {
    ramps.push(
      ...buildTonalRamp({ baseHue: 248, peakChroma: 0.018, steps: getSteps(0), minL: 0.16, maxL: 0.9, hueShift: 0.25, rampName: 'Alloy' }),
      ...buildTonalRamp({ baseHue: 68, peakChroma: 0.025, steps: getSteps(1), minL: 0.28, maxL: 0.92, hueShift: 0.3, rampName: 'Concrete' }),
      ...buildTonalRamp({ baseHue: wrapHue(baseHue), peakChroma: baseC * 1.25, steps: getSteps(2), minL: 0.38, maxL: 0.86, hueShift: 0.5, rampName: 'Signal' }),
      ...buildTonalRamp({ baseHue: wrapHue(baseHue + 185), peakChroma: baseC * 1.15, steps: getSteps(3), minL: 0.36, maxL: 0.86, hueShift: 0.5, rampName: 'Optic' })
    );
    if (rampCount >= 5) {
      ramps.push(...buildTonalRamp({ baseHue: 45, peakChroma: baseC * 0.75, steps: getSteps(4), minL: 0.24, maxL: 0.76, hueShift: 0.5, rampName: 'Rust' }));
    }
    if (rampCount >= 6) {
      ramps.push(...buildTonalRamp({ baseHue: 155, peakChroma: baseC * 0.7, steps: getSteps(5), minL: 0.26, maxL: 0.78, hueShift: 0.4, rampName: 'Patina' }));
    }
  } else {
    // Monochrome Ink
    ramps.push(
      ...buildTonalRamp({ baseHue, peakChroma: 0.014, steps: getSteps(0), minL: 0.15, maxL: 0.95, hueShift: 0.2, rampName: 'Paper & Ink' }),
      ...buildTonalRamp({ baseHue, peakChroma: baseC * 0.6, steps: getSteps(1), minL: 0.22, maxL: 0.88, hueShift: hueShift * 0.7, rampName: 'Mid Tint' }),
      ...buildTonalRamp({ baseHue, peakChroma: baseC * 1.05, steps: getSteps(2), minL: 0.26, maxL: 0.84, hueShift, rampName: 'Rich Tint' }),
      ...buildTonalRamp({ baseHue: wrapHue(baseHue + 180), peakChroma: baseC * 0.95, steps: getSteps(3), minL: 0.35, maxL: 0.82, hueShift: 0.4, rampName: 'Counter Pop' })
    );
    if (rampCount >= 5) {
      ramps.push(...buildTonalRamp({ baseHue: wrapHue(baseHue + 15), peakChroma: baseC * 0.35, steps: getSteps(4), minL: 0.3, maxL: 0.92, hueShift: 0.3, rampName: 'Soft Wash' }));
    }
    if (rampCount >= 6) {
      ramps.push(...buildTonalRamp({ baseHue: wrapHue(baseHue - 15), peakChroma: baseC * 0.45, steps: getSteps(5), minL: 0.2, maxL: 0.78, hueShift: 0.3, rampName: 'Deep Wash' }));
    }
  }

  // Merge with locked swatches from existingPalette
  return ramps.slice(0, swatchCount).map((item, i) => {
    const prev = existingPalette[i];
    if (prev && prev.locked) {
      return prev;
    }
    return {
      id: prev?.id || generateId('sw'),
      hex: item.hex,
      locked: false,
      ramp: item.ramp,
    };
  });
}

// ============================================================
// Curated Artist Studio Preset Palettes
// ============================================================

export interface CuratedPalettePreset {
  name: string;
  colors: string[];
}

export const CURATED_PALETTES: CuratedPalettePreset[] = [
  {
    name: 'Dieter Industrial',
    colors: [
      '#1e2229', '#343a44', '#5c6472', '#9aa2af', '#d7dce2', '#f1f3f5',
      '#243b5c', '#365c91', '#4f86f7', '#89b4fa', '#c8defc', '#e6f0ff',
      '#6b2d1c', '#a84425', '#df5d2c', '#f08b49', '#f7be7d', '#fae2bd',
      '#223d35', '#346354', '#4e8f77', '#80baa0', '#b7dcc8', '#e0f0e6',
    ],
  },
  {
    name: 'Kyoto Timber',
    colors: [
      '#211f24', '#3d3840', '#69626b', '#a39ba3', '#d6d0d2', '#f2eeeb',
      '#4a211d', '#7d3328', '#b84635', '#dc6a4f', '#ef9c7c', '#f8cfb9',
      '#3a2a1d', '#63462c', '#91673f', '#bd8f5d', '#dab786', '#f0dec0',
      '#1f332c', '#2e5243', '#46785e', '#70a17f', '#a2c7a5', '#d5e6d2',
    ],
  },
  {
    name: 'Alpine Diorama',
    colors: [
      '#222a36', '#3e4c5e', '#6c7c8e', '#a4b2c0', '#d6dfe6', '#f4f7fa',
      '#1d3b32', '#2b5946', '#40805e', '#6ba87b', '#a2cf9d', '#d8ecd0',
      '#4a3225', '#784e36', '#a8704c', '#cf986b', '#e6c097', '#f5e1c6',
      '#26466b', '#386b9e', '#5596cf', '#88bfe6', '#bddff5', '#e4f3fc',
    ],
  },
  {
    name: 'Desert Ruins',
    colors: [
      '#292226', '#4a3e40', '#7a6864', '#b09d94', '#dbcfc5', '#f5eee6',
      '#5e2c21', '#91462e', '#c7693f', '#e3965b', '#f2c185', '#fae3be',
      '#233a42', '#2f5a66', '#43828f', '#6cb0b8', '#a3d4d6', '#d8f0ee',
      '#4f3752', '#7a527a', '#ab76a1', '#d1a3c3', '#e8cce0', '#f7eaf2',
    ],
  },
  {
    name: 'Deep Reef',
    colors: [
      '#141e2b', '#22364d', '#385878', '#6288ab', '#9ec0db', '#d9ebf7',
      '#163b3d', '#1d6161', '#28918a', '#4fc2b1', '#8de3cf', '#ccf7ea',
      '#612030', '#9c3246', '#d64f5e', '#f2807e', '#fab4a5', '#fce0d7',
      '#6e4d18', '#a87924', '#deaa35', '#f5d15b', '#fae796', '#fcf6cc',
    ],
  },
  {
    name: 'Studio Ceramic',
    colors: [
      '#2a2b30', '#484a52', '#757882', '#a8abb5', '#d6d8df', '#f4f5f7',
      '#4a556e', '#697999', '#8ea0c2', '#b5c4de', '#d6e0f0', '#eef3fa',
      '#704846', '#9c6864', '#c48d87', '#dfb4ad', '#f0d4cf', '#faece9',
      '#4e6151', '#6f8772', '#95ad96', '#bacedc', '#d5e3d6', '#edf3ed',
    ],
  },
];

// ============================================================
// Brush & Recolor Color Helpers
// ============================================================

/**
 * Painterly lighten / darken with subtle hue-shifting (cool shadows, warm highlights)
 */
export function shadeColorPainterly(
  hex: string,
  mode: 'lighten' | 'darken',
  strength = 0.1
): string {
  const { l, c, h } = hexToOklch(hex);
  const deltaL = mode === 'lighten' ? strength : -strength;
  const nextL = Math.max(0.08, Math.min(0.96, l + deltaL));
  const targetH = mode === 'lighten' ? 86 : 268;
  const hueStep = shortestHueDelta(h, targetH) * strength * 0.45;
  const nextC = mode === 'lighten' ? c * (1 - strength * 0.35) : c * (1 + strength * 0.15);
  return oklchToHex(nextL, Math.min(0.24, nextC), wrapHue(h + hueStep));
}

/**
 * Organic perceptual noise jitter for the Noise Paint brush.
 * If nearby palette swatches exist in the same ramp, optionally samples them;
 * otherwise applies subtle OKLCH L/C/H variation.
 */
export function jitterColorPerceptual(
  baseHex: string,
  variance: number,
  paletteHexes?: string[]
): string {
  if (paletteHexes && paletteHexes.length >= 4 && Math.random() < 0.45) {
    // Find swatches perceptually close to baseHex
    const baseLab = hexToOklab(baseHex);
    const nearby = paletteHexes
      .map((hex) => {
        const lab = hexToOklab(hex);
        const d = Math.hypot(lab.L - baseLab.L, (lab.a - baseLab.a) * 1.4, (lab.b - baseLab.b) * 1.4);
        return { hex, d };
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, Math.max(2, Math.round(2 + variance * 6)));

    if (nearby.length > 0 && nearby[nearby.length - 1].d < 0.25 + variance * 0.4) {
      return nearby[Math.floor(Math.random() * nearby.length)].hex;
    }
  }

  const { l, c, h } = hexToOklch(baseHex);
  const dL = (Math.random() - 0.5) * variance * 0.35;
  const dC = (Math.random() - 0.5) * variance * 0.08;
  const dH = (Math.random() - 0.5) * variance * 28;
  return oklchToHex(
    Math.max(0.08, Math.min(0.95, l + dL)),
    Math.max(0, c + dC),
    wrapHue(h + dH)
  );
}

/**
 * Remaps all voxels in a dictionary onto a target palette using perceptual OKLab distance
 * (slightly weighting lightness so architectural shading stays preserved).
 */
export function remapVoxelsToPalette(
  voxels: Record<string, string>,
  palette: PaletteSwatch[]
): Record<string, string> {
  if (palette.length === 0) return voxels;
  const targetLabs = palette.map((sw) => ({ hex: sw.hex, lab: hexToOklab(sw.hex) }));
  const cache = new Map<string, string>();
  const next: Record<string, string> = {};

  for (const [k, origHex] of Object.entries(voxels)) {
    let mapped = cache.get(origHex);
    if (!mapped) {
      const oLab = hexToOklab(origHex);
      let bestHex = targetLabs[0].hex;
      let bestDist = Infinity;
      for (const t of targetLabs) {
        const dL = (oLab.L - t.lab.L) * 1.35;
        const da = oLab.a - t.lab.a;
        const db = oLab.b - t.lab.b;
        const dist = dL * dL + da * da + db * db;
        if (dist < bestDist) {
          bestDist = dist;
          bestHex = t.hex;
        }
      }
      mapped = bestHex;
      cache.set(origHex, mapped);
    }
    next[k] = mapped;
  }
  return next;
}

/**
 * Extracts up to 32 distinct colors from a set of shapes and sorts them perceptually
 */
export function extractPaletteFromShapes(
  shapes: Array<{ voxels: Record<string, string> }>
): PaletteSwatch[] {
  const counts = new Map<string, number>();
  for (const s of shapes) {
    for (const hex of Object.values(s.voxels)) {
      const norm = hex.toLowerCase();
      counts.set(norm, (counts.get(norm) || 0) + 1);
    }
  }

  const topHexes = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 32)
    .map(([hex]) => hex);

  // Sort by chroma bucket (neutrals first) then hue, then lightness
  topHexes.sort((a, b) => {
    const oa = hexToOklch(a);
    const ob = hexToOklch(b);
    const aNeut = oa.c < 0.03 ? 0 : 1;
    const bNeut = ob.c < 0.03 ? 0 : 1;
    if (aNeut !== bNeut) return aNeut - bNeut;
    if (aNeut === 0) return oa.l - ob.l;
    const hBucketA = Math.floor(oa.h / 36);
    const hBucketB = Math.floor(ob.h / 36);
    if (hBucketA !== hBucketB) return hBucketA - hBucketB;
    return oa.l - ob.l;
  });

  return topHexes.map((hex) => ({
    id: generateId('sw'),
    hex,
    locked: false,
  }));
}
