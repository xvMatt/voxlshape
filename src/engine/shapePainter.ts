import * as THREE from 'three';
import { BrushSettings, WholeShapePaintConfig } from '../types/voxel';
import { getShapeBounds } from './voxelMath';
import { jitterColorPerceptual, shadeColorPainterly } from './paletteGenerator';

// ============================================================
// Fast Deterministic Hashing & 3D Value Noise for Voxel Painting
// ============================================================
function hash3(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1597334677) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function smoothNoise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return lerp(
    lerp(
      lerp(hash3(ix, iy, iz, seed), hash3(ix + 1, iy, iz, seed), ux),
      lerp(hash3(ix, iy + 1, iz, seed), hash3(ix + 1, iy + 1, iz, seed), ux),
      uy
    ),
    lerp(
      lerp(hash3(ix, iy, iz + 1, seed), hash3(ix + 1, iy, iz + 1, seed), ux),
      lerp(hash3(ix, iy + 1, iz + 1, seed), hash3(ix + 1, iy + 1, iz + 1, seed), ux),
      uy
    ),
    uz
  );
}

// ============================================================
// Fast Cached Brush LUTs (Zero Per-Voxel OKLCH Re-Computation!)
// ============================================================
const _autoJitterCache = new Map<string, string[]>();

/**
 * Generates (and caches) a 24-swatch perceptual variation ramp around `baseHex`
 * so live Noise/Spray painting AND whole-shape noise run at O(1) speed!
 */
export function getAutoNoiseSwatches(
  baseHex: string,
  variance: number,
  paletteHexes?: string[]
): string[] {
  const vKey = Math.round(variance * 50);
  const pKey = paletteHexes ? paletteHexes.slice(0, 6).join('') : '';
  const cacheKey = `${baseHex}|${vKey}|${pKey}`;
  let list = _autoJitterCache.get(cacheKey);
  if (list) return list;

  list = [];
  for (let i = 0; i < 24; i++) {
    list.push(jitterColorPerceptual(baseHex, variance, paletteHexes));
  }
  if (_autoJitterCache.size > 64) _autoJitterCache.clear();
  _autoJitterCache.set(cacheKey, list);
  return list;
}

/**
 * Returns the exact pool of colors a multi-color brush (Noise / Spray) will paint with.
 * - Custom mode: strictly uses the user's selected `brush.brushColors`!
 * - Auto mode: uses Active Color + smooth perceptual variations around it.
 */
export function resolveBrushColorPool(
  activeColor: string,
  brush: BrushSettings,
  paletteHexes?: string[]
): string[] {
  if (brush.colorMode === 'custom' && brush.brushColors.length > 0) {
    return brush.brushColors;
  }
  return getAutoNoiseSwatches(activeColor, brush.noiseVariance, paletteHexes);
}

/**
 * Returns a human-friendly short description of which colors the current tool uses
 */
export function describeToolColorSource(
  tool: string,
  brush: BrushSettings
): string {
  if (tool === 'add' || tool === 'paint' || tool === 'bucket' || tool === 'box_drag') {
    return 'Uses Active Color';
  }
  if (tool === 'noise_paint' || tool === 'spray') {
    if (brush.colorMode === 'custom' && brush.brushColors.length > 0) {
      return `Picks from ${brush.brushColors.length} selected color${brush.brushColors.length === 1 ? '' : 's'}`;
    }
    return 'Active Color + subtle tonal noise';
  }
  if (tool === 'shade') {
    return brush.shadeMode === 'lighten'
      ? 'Brightens existing voxel colors'
      : 'Darkens existing voxel colors';
  }
  if (tool === 'extrude') return 'Copies clicked face color';
  if (tool === 'erase') return 'Removes voxels';
  if (tool === 'eyedropper') return 'Samples color into Active Color';
  return '';
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _cOut = new THREE.Color();

function sampleMultiStopGradient(stops: string[], t: number): string {
  if (stops.length === 0) return '#808080';
  if (stops.length === 1) return stops[0];
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  _cA.set(stops[idx]);
  _cB.set(stops[idx + 1]);
  _cOut.copy(_cA).lerp(_cB, frac);
  return '#' + _cOut.getHexString();
}

function isExposedVoxel(voxels: Record<string, string>, x: number, y: number, z: number): boolean {
  return !(
    voxels[`${x + 1},${y},${z}`] &&
    voxels[`${x - 1},${y},${z}`] &&
    voxels[`${x},${y + 1},${z}`] &&
    voxels[`${x},${y - 1},${z}`] &&
    voxels[`${x},${y},${z + 1}`] &&
    voxels[`${x},${y},${z - 1}`]
  );
}

/**
 * High-speed whole-shape painter supporting Solid, Noise, Spray, Shade,
 * Multi-Stop Gradient, Sunlit/Cavity AO Tint, and Palette Scatter.
 * Uses pre-computed color LUTs and optional Surface-Only filtering so even
 * 1M–3M voxel shapes paint in milliseconds!
 */
export function paintEntireShapeVoxels(
  voxels: Record<string, string>,
  activeColor: string,
  brush: BrushSettings,
  paletteHexes: string[],
  config: WholeShapePaintConfig
): Record<string, string> {
  const bounds = getShapeBounds(voxels);
  if (bounds.count === 0) return voxels;

  const { mode, surfaceOnly, noiseKeepExisting, gradientAxis, gradientEndColor, scatterScale, seed } =
    config;

  const [minX, minY, minZ] = bounds.min;
  const [W, H, D] = bounds.size;
  const cx = (bounds.min[0] + bounds.max[0]) * 0.5;
  const cy = (bounds.min[1] + bounds.max[1]) * 0.5;
  const cz = (bounds.min[2] + bounds.max[2]) * 0.5;
  const maxRad = Math.max(0.5, Math.hypot(W * 0.5, H * 0.5, D * 0.5));

  // Pre-build color LUTs ONCE outside the voxel loop
  const customOrAutoNoisePool = resolveBrushColorPool(activeColor, brush, paletteHexes);
  const scatterPool =
    brush.colorMode === 'custom' && brush.brushColors.length > 0
      ? brush.brushColors
      : paletteHexes.length > 0
      ? paletteHexes
      : [activeColor];

  const gradientStops =
    brush.colorMode === 'custom' && brush.brushColors.length >= 2
      ? brush.brushColors
      : [activeColor, gradientEndColor];

  // Pre-bake 64 gradient steps so gradient mode is pure O(1) array lookup!
  const gradientLut: string[] = [];
  if (mode === 'gradient') {
    for (let i = 0; i < 64; i++) {
      gradientLut.push(sampleMultiStopGradient(gradientStops, i / 63));
    }
  }

  // Caches per unique source hex for Shade / Existing-Color Noise / Sunlit AO
  const shadeCache = new Map<string, string>();
  const existingNoiseCache = new Map<string, string[]>();
  const sunlitCache = new Map<string, string[]>(); // 7 levels: -3..+3

  const getShaded = (hex: string): string => {
    let out = shadeCache.get(hex);
    if (!out) {
      out = shadeColorPainterly(hex, brush.shadeMode, brush.shadeStrength);
      shadeCache.set(hex, out);
    }
    return out;
  };

  const getExistingNoisePool = (hex: string): string[] => {
    let pool = existingNoiseCache.get(hex);
    if (!pool) {
      pool = [];
      for (let i = 0; i < 12; i++) {
        pool.push(jitterColorPerceptual(hex, brush.noiseVariance));
      }
      existingNoiseCache.set(hex, pool);
    }
    return pool;
  };

  const getSunlitLevel = (hex: string, levelIdx: number): string => {
    let levels = sunlitCache.get(hex);
    if (!levels) {
      const s = Math.max(0.08, brush.shadeStrength);
      levels = [
        shadeColorPainterly(hex, 'darken', Math.min(0.45, s * 2.1)),
        shadeColorPainterly(hex, 'darken', Math.min(0.35, s * 1.35)),
        shadeColorPainterly(hex, 'darken', Math.min(0.25, s * 0.65)),
        hex,
        shadeColorPainterly(hex, 'lighten', Math.min(0.22, s * 0.6)),
        shadeColorPainterly(hex, 'lighten', Math.min(0.32, s * 1.2)),
        shadeColorPainterly(hex, 'lighten', Math.min(0.42, s * 1.8)),
      ];
      sunlitCache.set(hex, levels);
    }
    return levels[Math.max(0, Math.min(6, levelIdx))];
  };

  const next: Record<string, string> = {};
  const needCoords =
    surfaceOnly ||
    mode === 'noise' ||
    mode === 'spray' ||
    mode === 'gradient' ||
    mode === 'sunlit_ao' ||
    mode === 'palette_scatter';

  for (const key in voxels) {
    const oldHex = voxels[key];

    if (!needCoords) {
      if (mode === 'solid') {
        next[key] = activeColor;
      } else if (mode === 'shade') {
        next[key] = getShaded(oldHex);
      } else {
        next[key] = oldHex;
      }
      continue;
    }

    const c1 = key.indexOf(',');
    const c2 = key.indexOf(',', c1 + 1);
    const x = Number(key.slice(0, c1));
    const y = Number(key.slice(c1 + 1, c2));
    const z = Number(key.slice(c2 + 1));

    if (surfaceOnly && !isExposedVoxel(voxels, x, y, z)) {
      next[key] = oldHex;
      continue;
    }

    if (mode === 'solid') {
      next[key] = activeColor;
    } else if (mode === 'shade') {
      next[key] = getShaded(oldHex);
    } else if (mode === 'noise') {
      const h = hash3(x, y, z, seed);
      if (noiseKeepExisting && brush.colorMode !== 'custom') {
        const pool = getExistingNoisePool(oldHex);
        next[key] = pool[Math.floor(h * pool.length) % pool.length];
      } else {
        next[key] =
          customOrAutoNoisePool[Math.floor(h * customOrAutoNoisePool.length) % customOrAutoNoisePool.length];
      }
    } else if (mode === 'spray') {
      const h = hash3(x, y, z, seed);
      if (h <= brush.sprayDensity) {
        const h2 = hash3(x, y, z, seed + 97);
        if (brush.colorMode === 'custom' && brush.brushColors.length > 0) {
          next[key] =
            brush.brushColors[Math.floor(h2 * brush.brushColors.length) % brush.brushColors.length];
        } else {
          next[key] =
            h2 < 0.35
              ? customOrAutoNoisePool[Math.floor(h2 * 3 * customOrAutoNoisePool.length) % customOrAutoNoisePool.length]
              : activeColor;
        }
      } else {
        next[key] = oldHex;
      }
    } else if (mode === 'gradient') {
      let t = 0;
      if (gradientAxis === 'y') t = H > 1 ? (y - minY) / (H - 1) : 0.5;
      else if (gradientAxis === 'x') t = W > 1 ? (x - minX) / (W - 1) : 0.5;
      else if (gradientAxis === 'z') t = D > 1 ? (z - minZ) / (D - 1) : 0.5;
      else t = Math.min(1, Math.hypot(x - cx, y - cy, z - cz) / maxRad);
      next[key] = gradientLut[Math.min(63, Math.max(0, Math.round(t * 63)))];
    } else if (mode === 'sunlit_ao') {
      const openTop = !voxels[`${x},${y + 1},${z}`] ? 1 : 0;
      const openBottom = !voxels[`${x},${y - 1},${z}`] ? 1 : 0;
      const sideNeighbors =
        (voxels[`${x + 1},${y},${z}`] ? 1 : 0) +
        (voxels[`${x - 1},${y},${z}`] ? 1 : 0) +
        (voxels[`${x},${y},${z + 1}`] ? 1 : 0) +
        (voxels[`${x},${y},${z - 1}`] ? 1 : 0);
      const yRatio = H > 1 ? (y - minY) / (H - 1) : 0.5;
      let score = 3; // neutral
      if (openTop) score += 1.4;
      if (openBottom && !openTop) score -= 1.6;
      if (sideNeighbors >= 4 && !openTop) score -= 1.0;
      score += (yRatio - 0.5) * 1.8;
      next[key] = getSunlitLevel(oldHex, Math.round(score));
    } else if (mode === 'palette_scatter') {
      const scale = Math.max(1, scatterScale);
      const n =
        scale <= 1.05
          ? hash3(x, y, z, seed)
          : smoothNoise3(x / scale, y / scale, z / scale, seed);
      const idx = Math.min(scatterPool.length - 1, Math.floor(n * scatterPool.length));
      next[key] = scatterPool[idx];
    } else {
      next[key] = oldHex;
    }
  }

  return next;
}
