import {
  FloraScatterModifierOptions,
  IslandTaperModifierOptions,
  IvyOvergrowModifierOptions,
  TerracesModifierOptions,
} from '../types/voxel';
import { getShapeBounds, parseVoxelKey, voxelKey } from './voxelMath';

function hash3(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1597334677) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function noise2(x: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash3(xi, 0, zi, seed);
  const b = hash3(xi + 1, 0, zi, seed);
  const c = hash3(xi, 0, zi + 1, seed);
  const d = hash3(xi + 1, 0, zi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function parseHex(hex: string): [number, number, number] {
  const s = hex.startsWith('#') ? hex.slice(1) : hex;
  if (s.length !== 6) return [128, 128, 128];
  return [
    parseInt(s.slice(0, 2), 16) || 0,
    parseInt(s.slice(2, 4), 16) || 0,
    parseInt(s.slice(4, 6), 16) || 0,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    c(r).toString(16).padStart(2, '0') +
    c(g).toString(16).padStart(2, '0') +
    c(b).toString(16).padStart(2, '0')
  );
}

function lerpHex(a: string, b: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  return rgbToHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = parseHex(hex);
  return rgbToHex(r * factor, g * factor, b * factor);
}

export const DEFAULT_ISLAND_TAPER_OPTIONS: IslandTaperModifierOptions = {
  depth: 12,
  roughness: 0.6,
  stoneColor: '#6b7280',
  dirtColor: '#755138',
  vineChance: 0.22,
  vineColor: '#3f7838',
  seed: 1201,
};

export const DEFAULT_FLORA_SCATTER_OPTIONS: FloraScatterModifierOptions = {
  density: 0.22,
  grassHeight: 2,
  grassColor: '#5da642',
  flowerChance: 0.24,
  flowerColor: '#f59e0b',
  pebbleChance: 0.08,
  pebbleColor: '#8d949e',
  seed: 1301,
};

export const DEFAULT_TERRACES_OPTIONS: TerracesModifierOptions = {
  stepHeight: 3,
  lipOverhang: true,
  strataStrength: 0.45,
  bandColorA: '#a68262',
  bandColorB: '#6e5c52',
  seed: 1401,
};

export const DEFAULT_IVY_OVERGROW_OPTIONS: IvyOvergrowModifierOptions = {
  coverage: 0.48,
  climbHeight: 8,
  ivyColor: '#3d7c38',
  mossColor: '#628f3d',
  blossomChance: 0.14,
  blossomColor: '#f472b6',
  seed: 1501,
};

/**
 * Turns any shape/terrain into a floating sky island by extruding a tapered,
 * jagged rocky underside with dirt rim strata and hanging vines.
 */
export function applyIslandTaperModifier(
  voxels: Record<string, string>,
  opts: IslandTaperModifierOptions
): Record<string, string> {
  const out: Record<string, string> = { ...voxels };
  const bounds = getShapeBounds(voxels);
  if (bounds.size[0] === 0) return out;

  const cx = (bounds.min[0] + bounds.max[0]) * 0.5;
  const cz = (bounds.min[2] + bounds.max[2]) * 0.5;
  const rx = Math.max(1, bounds.size[0] * 0.5);
  const rz = Math.max(1, bounds.size[2] * 0.5);
  const maxDepth = Math.max(2, Math.round(opts.depth));

  // Find lowest occupied voxel per (x,z) column
  const minYByCol = new Map<string, [number, number, number]>();
  for (const k in voxels) {
    const [x, y, z] = parseVoxelKey(k);
    const ck = `${x},${z}`;
    const prev = minYByCol.get(ck);
    if (!prev || y < prev[1]) {
      minYByCol.set(ck, [x, y, z]);
    }
  }

  minYByCol.forEach(([x, baseY, z]) => {
    const nx = (x - cx) / rx;
    const nz = (z - cz) / rz;
    const radial = Math.min(1, Math.sqrt(nx * nx + nz * nz));
    const n = noise2(x * 0.24, z * 0.24, opts.seed);
    const spike = noise2(x * 0.55 + 7, z * 0.55 + 3, opts.seed + 37);
    const taper = Math.pow(Math.max(0, 1 - radial * 0.94), 1.15);
    const colDepth = Math.max(
      1,
      Math.round(maxDepth * taper * (0.55 + n * opts.roughness + spike * 0.35 * opts.roughness))
    );

    for (let d = 1; d <= colDepth; d++) {
      const py = baseY - d;
      const t = d / Math.max(1, colDepth);
      const col = d <= 2 ? opts.dirtColor : lerpHex(opts.stoneColor, '#3b4048', t * 0.65);
      out[voxelKey(x, py, z)] = shadeHex(col, 0.88 + hash3(x, py, z, opts.seed) * 0.24);
    }

    // Hanging vines near the outer edge
    if (radial > 0.62 && hash3(x, baseY, z, opts.seed + 91) < opts.vineChance) {
      const vLen = 2 + Math.floor(hash3(x, 3, z, opts.seed + 111) * Math.max(3, maxDepth * 0.55));
      for (let v = 1; v <= vLen; v++) {
        out[voxelKey(x, baseY - colDepth - v, z)] = shadeHex(
          opts.vineColor,
          0.85 + hash3(x, v, z, opts.seed) * 0.3
        );
      }
    }
  });

  return out;
}

/**
 * Scatters 3D grass tufts, wildflowers, and pebbles strictly onto exposed upward-facing surfaces.
 */
export function applyFloraScatterModifier(
  voxels: Record<string, string>,
  opts: FloraScatterModifierOptions
): Record<string, string> {
  const out: Record<string, string> = { ...voxels };
  const maxGH = Math.max(1, Math.round(opts.grassHeight));

  for (const k in voxels) {
    const [x, y, z] = parseVoxelKey(k);
    if (voxels[voxelKey(x, y + 1, z)]) continue;

    const r = hash3(x, y, z, opts.seed);
    const patch = noise2(x * 0.22, z * 0.22, opts.seed + 19);
    if (r < opts.density * (0.45 + patch * 1.1)) {
      const h = 1 + Math.floor(hash3(x, y + 5, z, opts.seed + 7) * maxGH);
      for (let i = 1; i <= h; i++) {
        out[voxelKey(x, y + i, z)] = shadeHex(
          opts.grassColor,
          0.86 + (i / Math.max(1, h)) * 0.24
        );
      }
      if (hash3(x, y + 11, z, opts.seed + 29) < opts.flowerChance) {
        out[voxelKey(x, y + h, z)] = shadeHex(
          opts.flowerColor,
          0.92 + hash3(x, y + 13, z, opts.seed) * 0.2
        );
      }
    } else if (r > 1 - opts.pebbleChance * 0.5) {
      out[voxelKey(x, y + 1, z)] = shadeHex(
        opts.pebbleColor,
        0.84 + hash3(x, y + 17, z, opts.seed) * 0.3
      );
    }
  }

  return out;
}

/**
 * Carves stepped geological contour terraces & sedimentary color bands across any shape.
 */
export function applyTerracesModifier(
  voxels: Record<string, string>,
  opts: TerracesModifierOptions
): Record<string, string> {
  const out: Record<string, string> = {};
  const stepH = Math.max(2, Math.round(opts.stepHeight));

  for (const k in voxels) {
    const [x, y, z] = parseVoxelKey(k);
    const isTop = !voxels[voxelKey(x, y + 1, z)];
    const band = Math.floor(y / stepH);
    const inBand = ((y % stepH) + stepH) % stepH;
    const isExposedSide =
      !voxels[voxelKey(x + 1, y, z)] ||
      !voxels[voxelKey(x - 1, y, z)] ||
      !voxels[voxelKey(x, y, z + 1)] ||
      !voxels[voxelKey(x, y, z - 1)];

    // Slightly erode middle layers of each band for crisp terrace ledges
    if (opts.lipOverhang && isExposedSide && !isTop && inBand === stepH - 2) {
      const n = hash3(x, y, z, opts.seed);
      if (n < 0.35) continue;
    }

    let col = voxels[k];
    if (opts.strataStrength > 0.01) {
      const wave = noise2(x * 0.08 + band * 0.5, z * 0.08, opts.seed) * 0.4;
      const t = (Math.sin((band + wave) * 1.4) + 1) * 0.5;
      const bandCol = lerpHex(opts.bandColorA, opts.bandColorB, t);
      col = lerpHex(col, bandCol, opts.strataStrength * (isTop ? 0.4 : 1));
    }
    out[k] = col;
  }

  return out;
}

/**
 * Grows creeping ivy tendrils up vertical walls and pools moss inside concave crevices.
 */
export function applyIvyOvergrowModifier(
  voxels: Record<string, string>,
  opts: IvyOvergrowModifierOptions
): Record<string, string> {
  const out: Record<string, string> = { ...voxels };
  const dirs: Array<[number, number, number]> = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const maxClimb = Math.max(2, Math.round(opts.climbHeight));

  for (const k in voxels) {
    const [x, y, z] = parseVoxelKey(k);
    const hasAbove = Boolean(voxels[voxelKey(x, y + 1, z)]);

    // Crevice moss pooling (top exposed + >=2 adjacent higher walls)
    if (!hasAbove) {
      let wallNeighbors = 0;
      for (let i = 0; i < 4; i++) {
        const [dx, , dz] = dirs[i];
        if (voxels[voxelKey(x + dx, y + 1, z + dz)]) wallNeighbors++;
      }
      if (wallNeighbors >= 1 && hash3(x, y, z, opts.seed + 5) < opts.coverage * (0.4 + wallNeighbors * 0.25)) {
        out[k] = shadeHex(opts.mossColor, 0.88 + hash3(x, y, z, opts.seed + 9) * 0.24);
      }
    }

    // Climbing vertical ivy tendrils
    for (let i = 0; i < 4; i++) {
      const [dx, , dz] = dirs[i];
      const ax = x + dx;
      const az = z + dz;
      if (voxels[voxelKey(ax, y, az)]) continue;
      const vineColNoise = noise2(x * 0.35 + z * 0.35, i * 11, opts.seed + 31);
      if (vineColNoise < 1 - opts.coverage * 0.85) continue;

      // Start tendril only at base / ledge support
      const hasSupportBelow = Boolean(voxels[voxelKey(ax, y - 1, az)] || voxels[voxelKey(x, y - 1, z)]);
      if (!hasSupportBelow) continue;
      if (hash3(x, y, z, opts.seed + 77 + i) > opts.coverage * 0.5) continue;

      const h = 1 + Math.floor(hash3(x, y + 3, z, opts.seed + 111) * maxClimb);
      for (let s = 0; s < h; s++) {
        const vy = y + s;
        if (!voxels[voxelKey(x, vy, z)]) break;
        const airKey = voxelKey(ax, vy, az);
        if (out[airKey]) continue;
        const isBlossom = hash3(ax, vy, az, opts.seed + 213) < opts.blossomChance;
        out[airKey] = isBlossom
          ? opts.blossomColor
          : shadeHex(opts.ivyColor, 0.84 + hash3(ax, vy, az, opts.seed) * 0.32);
      }
    }
  }

  return out;
}
