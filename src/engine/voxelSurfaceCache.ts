import { VoxelRegionSelection } from '../types/voxel';
import { parseVoxelKeyInto, seedVoxelBoundsCache } from './voxelMath';

// Bitmask flags for exposed faces on a surface voxel
export const FACE_PX = 1;
export const FACE_NX = 2;
export const FACE_PY = 4;
export const FACE_NY = 8;
export const FACE_PZ = 16;
export const FACE_NZ = 32;

export interface VoxelSurfaceCache {
  xs: Int32Array;
  ys: Int32Array;
  zs: Int32Array;
  keys: string[];
  openMask: Uint8Array;
  count: number;
  totalCount: number;
  min: [number, number, number];
  max: [number, number, number];
}

export interface VoxelPatch {
  changed: Map<string, string>;
  deleted: Set<string>;
  deltaCount: number;
}

const _surfaceCache = new WeakMap<Record<string, string>, VoxelSurfaceCache>();
const _xyz: [number, number, number] = [0, 0, 0];

/**
 * Extracts and WeakMap-caches ONLY the exposed surface voxels of a shape in tight typed arrays.
 * Also seeds boundsCache for free in the same pass.
 * Subsequent modifier option changes iterate only ~5%–10% of voxels with zero key parsing!
 */
export function getVoxelSurfaceCache(source: Record<string, string>): VoxelSurfaceCache {
  const cached = _surfaceCache.get(source);
  if (cached) return cached;

  const xsArr: number[] = [];
  const ysArr: number[] = [];
  const zsArr: number[] = [];
  const keys: string[] = [];
  const maskArr: number[] = [];

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let totalCount = 0;

  for (const key in source) {
    parseVoxelKeyInto(key, _xyz);
    const x = _xyz[0];
    const y = _xyz[1];
    const z = _xyz[2];
    totalCount++;

    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;

    let mask = 0;
    if (source[`${x + 1},${y},${z}`] === undefined) mask |= FACE_PX;
    if (source[`${x - 1},${y},${z}`] === undefined) mask |= FACE_NX;
    if (source[`${x},${y + 1},${z}`] === undefined) mask |= FACE_PY;
    if (source[`${x},${y - 1},${z}`] === undefined) mask |= FACE_NY;
    if (source[`${x},${y},${z + 1}`] === undefined) mask |= FACE_PZ;
    if (source[`${x},${y},${z - 1}`] === undefined) mask |= FACE_NZ;

    if (mask !== 0) {
      xsArr.push(x);
      ysArr.push(y);
      zsArr.push(z);
      keys.push(key);
      maskArr.push(mask);
    }
  }

  const hasAny = totalCount > 0;
  const min: [number, number, number] = hasAny ? [minX, minY, minZ] : [0, 0, 0];
  const max: [number, number, number] = hasAny ? [maxX, maxY, maxZ] : [0, 0, 0];

  seedVoxelBoundsCache(source, {
    min,
    max,
    size: hasAny ? [maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1] : [0, 0, 0],
    center: hasAny ? [(minX + maxX + 1) / 2, (minY + maxY + 1) / 2, (minZ + maxZ + 1) / 2] : [0, 0, 0],
    count: totalCount,
  });

  const entry: VoxelSurfaceCache = {
    xs: Int32Array.from(xsArr),
    ys: Int32Array.from(ysArr),
    zs: Int32Array.from(zsArr),
    keys,
    openMask: Uint8Array.from(maskArr),
    count: keys.length,
    totalCount,
    min,
    max,
  };
  _surfaceCache.set(source, entry);
  return entry;
}

export function createEmptyPatch(): VoxelPatch {
  return {
    changed: new Map(),
    deleted: new Set(),
    deltaCount: 0,
  };
}

/**
 * Filter a surface/sparse VoxelPatch against an optional 3D region box mask in O(patch size).
 */
export function filterPatchByRegionMask(
  patch: VoxelPatch,
  source: Record<string, string>,
  mask: VoxelRegionSelection
): VoxelPatch {
  if (!mask.enabled) return patch;
  const minX = Math.min(mask.minX, mask.maxX);
  const maxX = Math.max(mask.minX, mask.maxX);
  const minY = Math.min(mask.minY, mask.maxY);
  const maxY = Math.max(mask.minY, mask.maxY);
  const minZ = Math.min(mask.minZ, mask.maxZ);
  const maxZ = Math.max(mask.minZ, mask.maxZ);

  const outChanged = new Map<string, string>();
  const outDeleted = new Set<string>();
  let deltaCount = 0;

  for (const [k, hex] of patch.changed) {
    parseVoxelKeyInto(k, _xyz);
    if (
      _xyz[0] >= minX && _xyz[0] <= maxX &&
      _xyz[1] >= minY && _xyz[1] <= maxY &&
      _xyz[2] >= minZ && _xyz[2] <= maxZ
    ) {
      outChanged.set(k, hex);
      if (source[k] === undefined) deltaCount++;
    }
  }
  for (const k of patch.deleted) {
    parseVoxelKeyInto(k, _xyz);
    if (
      _xyz[0] >= minX && _xyz[0] <= maxX &&
      _xyz[1] >= minY && _xyz[1] <= maxY &&
      _xyz[2] >= minZ && _xyz[2] <= maxZ
    ) {
      outDeleted.add(k);
      if (source[k] !== undefined) deltaCount--;
    }
  }
  return { changed: outChanged, deleted: outDeleted, deltaCount };
}

/**
 * Materialize a VoxelPatch into a fresh full-resolution dictionary (called ONLY on Apply).
 */
export function materializeVoxelPatch(
  source: Record<string, string>,
  patch: VoxelPatch
): Record<string, string> {
  if (patch.changed.size === 0 && patch.deleted.size === 0) {
    return { ...source };
  }
  const out: Record<string, string> = { ...source };
  for (const dk of patch.deleted) {
    delete out[dk];
  }
  for (const [k, hex] of patch.changed) {
    out[k] = hex;
  }
  return out;
}

// ============================================================
// Zero-Allocation Fast Integer Hex Color Utilities
// ============================================================

const _hexIntCache = new Map<string, number>();

export function hexToInt(hex: string): number {
  let v = _hexIntCache.get(hex);
  if (v !== undefined) return v;
  const s = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
  if (s.length === 3) {
    const r = parseInt(s[0], 16);
    const g = parseInt(s[1], 16);
    const b = parseInt(s[2], 16);
    v = (((r << 4) | r) << 16) | (((g << 4) | g) << 8) | ((b << 4) | b);
  } else {
    v = parseInt(s, 16);
    if (Number.isNaN(v)) v = 0x808080;
  }
  if (_hexIntCache.size > 4096) _hexIntCache.clear();
  _hexIntCache.set(hex, v);
  return v;
}

const HEX_DIGITS = '0123456789abcdef';

export function rgbToHexFast(r: number, g: number, b: number): string {
  const ri = r <= 0 ? 0 : r >= 255 ? 255 : r | 0;
  const gi = g <= 0 ? 0 : g >= 255 ? 255 : g | 0;
  const bi = b <= 0 ? 0 : b >= 255 ? 255 : b | 0;
  return (
    '#' +
    HEX_DIGITS[ri >> 4] +
    HEX_DIGITS[ri & 15] +
    HEX_DIGITS[gi >> 4] +
    HEX_DIGITS[gi & 15] +
    HEX_DIGITS[bi >> 4] +
    HEX_DIGITS[bi & 15]
  );
}

export function lerpRgbInt(a: number, b: number, t: number): number {
  const ct = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = (ar + (br - ar) * ct + 0.5) | 0;
  const g = (ag + (bg - ag) * ct + 0.5) | 0;
  const bl = (ab + (bb - ab) * ct + 0.5) | 0;
  return (r << 16) | (g << 8) | bl;
}

export function adjustRgbLightnessFast(rgb: number, delta: number): string {
  let r = (rgb >> 16) & 255;
  let g = (rgb >> 8) & 255;
  let b = rgb & 255;
  if (delta >= 0) {
    const f = delta > 1 ? 1 : delta;
    r = (r + (255 - r) * f + 0.5) | 0;
    g = (g + (255 - g) * f + 0.5) | 0;
    b = (b + (255 - b) * f + 0.5) | 0;
  } else {
    const f = 1 + (delta < -0.95 ? -0.95 : delta);
    r = (r * f + 0.5) | 0;
    g = (g * f + 0.5) | 0;
    b = (b * f + 0.5) | 0;
  }
  return rgbToHexFast(r, g, b);
}

export function intToHexFast(rgb: number): string {
  return rgbToHexFast((rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255);
}
