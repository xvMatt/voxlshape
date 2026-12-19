import * as THREE from 'three';
import {
  CleanupModifierOptions,
  DeformModifierOptions,
  DitherModifierOptions,
  OutlineModifierOptions,
  PatternModifierOptions,
  ShatterModifierOptions,
  SymmetryModifierOptions,
} from '../types/voxel';
import { getShapeBounds, hasAnyVoxel, parseVoxelKey, parseVoxelKeyInto, voxelKey } from './voxelMath';

// ============================================================
// Shared deterministic utilities
// ============================================================

function hash3(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1597334677) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function hash2(x: number, y: number, seed: number): number {
  return hash3(x, y, 0, seed);
}

function makeRng(seed: number): () => number {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function posMod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();

function lerpHex(a: string, b: string, t: number): string {
  _cA.set(a);
  _cB.set(b);
  _cA.lerp(_cB, Math.max(0, Math.min(1, t)));
  return '#' + _cA.getHexString();
}

function shadeHex(hex: string, factor: number): string {
  _cA.set(hex);
  _cA.multiplyScalar(Math.max(0.05, factor));
  return '#' + _cA.getHexString();
}

function hexLuminance(hex: string): number {
  _cA.set(hex);
  return 0.2126 * _cA.r + 0.7152 * _cA.g + 0.0722 * _cA.b;
}

// ============================================================
// Defaults
// ============================================================

export const DEFAULT_DEFORM_OPTIONS: DeformModifierOptions = {
  mode: 'bend',
  axis: 'y',
  strength: 45,
  frequency: 2.0,
  keepColor: true,
};

export const DEFAULT_OUTLINE_OPTIONS: OutlineModifierOptions = {
  mode: 'outline_shell',
  color: '#1b2029',
  secondaryColor: '#5c6678',
  thickness: 1,
  overhang: 1,
  onlySilhouette: true,
};

export const DEFAULT_PATTERN_OPTIONS: PatternModifierOptions = {
  kind: 'circuit',
  scale: 4,
  baseColor: '#1f2937',
  accentColor: '#38bdf8',
  secondaryColor: '#334155',
  relief: false,
  applyWallsOnly: false,
  seed: 707,
};

export const DEFAULT_SHATTER_OPTIONS: ShatterModifierOptions = {
  cellCount: 8,
  gap: 2,
  crackDarken: 0.28,
  verticalDrift: 1,
  deleteFraction: 0,
  seed: 808,
};

export const DEFAULT_DITHER_OPTIONS: DitherModifierOptions = {
  mode: 'bayer_dither',
  axis: 'y',
  colorA: '#3b82f6',
  colorB: '#f472b6',
  colorC: '#4d7c4f',
  colorD: '#e8eef5',
  bandJitter: 0.06,
  mixStrength: 1.0,
  preserveLuminance: false,
  seed: 909,
};

export const DEFAULT_CLEANUP_OPTIONS: CleanupModifierOptions = {
  mode: 'remove_specks',
  minClusterSize: 3,
  passes: 1,
  onlyEmptyInterior: true,
};

export const DEFAULT_SYMMETRY_OPTIONS: SymmetryModifierOptions = {
  mode: 'axis_mirror',
  axis: 'x',
  mirrorPositiveToNegative: true,
  folds: 6,
  gapOffset: 0,
};

// ============================================================
// 1. Deform Modifier (Bend, Twist, Taper, Wave, Shear)
//    Uses inverse-sampling across the target bounding box so
//    curved walls, twisted pillars, and waves stay gap-free!
// ============================================================

export function applyDeformModifier(
  source: Record<string, string>,
  opts: DeformModifierOptions
): Record<string, string> {
  const bounds = getShapeBounds(source);
  if (bounds.count === 0) return {};

  const cx = (bounds.min[0] + bounds.max[0]) * 0.5;
  const cy = (bounds.min[1] + bounds.max[1]) * 0.5;
  const cz = (bounds.min[2] + bounds.max[2]) * 0.5;
  const spanX = Math.max(1, bounds.size[0]);
  const spanY = Math.max(1, bounds.size[1]);
  const spanZ = Math.max(1, bounds.size[2]);
  const maxSpan = Math.max(spanX, spanY, spanZ);

  // Pad destination bounds generously so bent/twisted/waved voxels aren't clipped
  const pad = Math.ceil(Math.max(4, maxSpan * (Math.abs(opts.strength) / 80 + 0.35)));
  const x0 = bounds.min[0] - pad;
  const x1 = bounds.max[0] + pad;
  const y0 = bounds.min[1] - pad;
  const y1 = bounds.max[1] + pad;
  const z0 = bounds.min[2] - pad;
  const z1 = bounds.max[2] + pad;

  const strengthRad = THREE.MathUtils.degToRad(opts.strength);
  const strengthRatio = opts.strength / 100; // -1..1 typical
  const out: Record<string, string> = {};

  const safeCap = 400_000;
  let written = 0;
  const totalCells = (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1);

  // Fast forward-splat fallback when bounding volume is huge so giant spheres never freeze/OOM the tab
  if (totalCells > 6_000_000) {
    const xyz: [number, number, number] = [0, 0, 0];
    for (const k in source) {
      parseVoxelKeyInto(k, xyz);
      const px = xyz[0] - cx;
      const py = xyz[1] - cy;
      const pz = xyz[2] - cz;
      let u = py, v = px, w = pz, spanU = spanY, spanV = spanX;
      if (opts.axis === 'x') { u = px; v = py; w = pz; spanU = spanX; spanV = spanY; }
      else if (opts.axis === 'z') { u = pz; v = px; w = py; spanU = spanZ; spanV = spanX; }
      const t = u / Math.max(1, spanU * 0.5);
      let du = u, dv = v, dw = w;
      if (opts.mode === 'twist') {
        const ang = t * strengthRad;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        dv = v * ca - w * sa;
        dw = v * sa + w * ca;
      } else if (opts.mode === 'taper') {
        const t01 = Math.max(0, Math.min(1, (t + 1) * 0.5));
        const sc = Math.max(0.18, 1 - strengthRatio * t01 * 0.85);
        dv = v * sc;
        dw = w * sc;
      } else if (opts.mode === 'wave') {
        const amp = (opts.strength / 20) * Math.max(1, spanV * 0.14);
        dv = v + Math.sin(t * Math.PI * Math.max(0.5, opts.frequency)) * amp;
      } else if (opts.mode === 'shear') {
        dv = v + t * strengthRatio * Math.max(1, spanU * 0.5);
      } else if (Math.abs(strengthRad) > 0.02) {
        const arcRadius = spanU / strengthRad;
        const ang = u / arcRadius;
        const radial = arcRadius - v;
        du = Math.sin(ang) * radial;
        dv = arcRadius - Math.cos(ang) * radial;
      }
      let dx = dv, dy = du, dz = dw;
      if (opts.axis === 'x') { dx = du; dy = dv; dz = dw; }
      else if (opts.axis === 'z') { dx = dv; dy = dw; dz = du; }
      out[`${Math.round(dx + cx)},${Math.round(dy + cy)},${Math.round(dz + cz)}`] = source[k];
    }
    return hasAnyVoxel(out) ? out : { ...source };
  }

  // Map output voxel -> inverse source coordinate
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        // Express relative to center
        let px = x - cx;
        let py = y - cy;
        let pz = z - cz;

        // Permute so deformation axis is always local U (height-like), others are V & W
        let u = py;
        let v = px;
        let w = pz;
        let spanU = spanY;
        let spanV = spanX;
        if (opts.axis === 'x') {
          u = px;
          v = py;
          w = pz;
          spanU = spanX;
          spanV = spanY;
        } else if (opts.axis === 'z') {
          u = pz;
          v = px;
          w = py;
          spanU = spanZ;
          spanV = spanX;
        }

        const t = u / Math.max(1, spanU * 0.5); // roughly -1..1
        let su = u;
        let sv = v;
        let sw = w;

        if (opts.mode === 'twist') {
          const ang = -t * strengthRad;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          sv = v * ca - w * sa;
          sw = v * sa + w * ca;
        } else if (opts.mode === 'taper') {
          // Taper from base (t=-1) to top (t=1)
          const t01 = Math.max(0, Math.min(1, (t + 1) * 0.5));
          const scale = Math.max(0.18, 1 - strengthRatio * t01 * 0.85);
          sv = v / scale;
          sw = w / scale;
        } else if (opts.mode === 'wave') {
          const amp = (opts.strength / 20) * Math.max(1, spanV * 0.14);
          const shift = Math.sin(t * Math.PI * Math.max(0.5, opts.frequency)) * amp;
          sv = v - shift;
        } else if (opts.mode === 'shear') {
          const shift = t * strengthRatio * Math.max(1, spanU * 0.5);
          sv = v - shift;
        } else {
          // 'bend': curve along the UV plane around a circle arc
          if (Math.abs(strengthRad) > 0.02) {
            const arcRadius = spanU / strengthRad;
            // Bend center at v = arcRadius
            const dv = v - arcRadius;
            const ang = Math.atan2(u, -dv);
            const radialDist = Math.sqrt(u * u + dv * dv);
            su = ang * arcRadius;
            sv = arcRadius - radialDist;
            if (Math.abs(su) > spanU * 0.55) continue;
          }
        }

        // Unpermute back to XYZ
        let sx = sv;
        let sy = su;
        let sz = sw;
        if (opts.axis === 'x') {
          sx = su;
          sy = sv;
          sz = sw;
        } else if (opts.axis === 'z') {
          sx = sv;
          sy = sw;
          sz = su;
        }

        const key = voxelKey(Math.round(sx + cx), Math.round(sy + cy), Math.round(sz + cz));
        const col = source[key];
        if (col) {
          out[voxelKey(x, y, z)] = col;
          written++;
          if (written > safeCap) return out;
        }
      }
    }
  }

  return hasAnyVoxel(out) ? out : { ...source };
}

// ============================================================
// 2. Outline, Edge Trim & Auto-Cap (Roof Eaves / Cornice)
// ============================================================

export function applyOutlineModifier(
  source: Record<string, string>,
  opts: OutlineModifierOptions
): Record<string, string> {
  const bounds = getShapeBounds(source);
  if (bounds.count === 0) return {};

  const out: Record<string, string> = { ...source };
  const [minX, minY, minZ] = bounds.min;
  const [maxX, maxY, maxZ] = bounds.max;
  const thick = Math.max(1, Math.min(4, Math.round(opts.thickness)));

  if (opts.mode === 'outline_shell') {
    const xyz: [number, number, number] = [0, 0, 0];
    // Start frontier with only exposed surface voxels (avoids cloning source twice & rescanning interior)
    let frontier: string[] = [];
    for (const k in source) {
      parseVoxelKeyInto(k, xyz);
      const x = xyz[0], y = xyz[1], z = xyz[2];
      if (
        !source[`${x + 1},${y},${z}`] ||
        !source[`${x - 1},${y},${z}`] ||
        !source[`${x},${y + 1},${z}`] ||
        !source[`${x},${y - 1},${z}`] ||
        !source[`${x},${y},${z + 1}`] ||
        !source[`${x},${y},${z - 1}`]
      ) {
        frontier.push(k);
      }
    }
    for (let pass = 0; pass < thick && frontier.length > 0; pass++) {
      const nextFrontier: string[] = [];
      for (let i = 0; i < frontier.length; i++) {
        parseVoxelKeyInto(frontier[i], xyz);
        const x = xyz[0], y = xyz[1], z = xyz[2];
        let nk = `${x + 1},${y},${z}`;
        if (out[nk] === undefined) { out[nk] = opts.color; nextFrontier.push(nk); }
        nk = `${x - 1},${y},${z}`;
        if (out[nk] === undefined) { out[nk] = opts.color; nextFrontier.push(nk); }
        nk = `${x},${y + 1},${z}`;
        if (out[nk] === undefined) { out[nk] = opts.color; nextFrontier.push(nk); }
        nk = `${x},${y - 1},${z}`;
        if (out[nk] === undefined) { out[nk] = opts.color; nextFrontier.push(nk); }
        nk = `${x},${y},${z + 1}`;
        if (out[nk] === undefined) { out[nk] = opts.color; nextFrontier.push(nk); }
        nk = `${x},${y},${z - 1}`;
        if (out[nk] === undefined) { out[nk] = opts.color; nextFrontier.push(nk); }
      }
      frontier = nextFrontier;
    }
    return out;
  }

  if (opts.mode === 'edge_trim') {
    for (const k in source) {
      const [x, y, z] = parseVoxelKey(k);
      const openX = (!source[voxelKey(x + 1, y, z)] ? 1 : 0) + (!source[voxelKey(x - 1, y, z)] ? 1 : 0);
      const openY = (!source[voxelKey(x, y + 1, z)] ? 1 : 0) + (!source[voxelKey(x, y - 1, z)] ? 1 : 0);
      const openZ = (!source[voxelKey(x, y, z + 1)] ? 1 : 0) + (!source[voxelKey(x, y, z - 1)] ? 1 : 0);
      const axes = (openX >= 1 ? 1 : 0) + (openY >= 1 ? 1 : 0) + (openZ >= 1 ? 1 : 0);
      if (axes >= 2) {
        out[k] = axes === 3 ? opts.secondaryColor : opts.color;
      }
    }
    return out;
  }

  if (opts.mode === 'cornice') {
    const ov = Math.max(0, Math.min(4, Math.round(opts.overhang)));
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        // Find top-most voxel at (x, z)
        let topY = -99999;
        for (let y = maxY; y >= minY; y--) {
          if (source[voxelKey(x, y, z)]) {
            topY = y;
            break;
          }
        }
        if (topY === -99999) continue;
        for (let dy = 1; dy <= thick; dy++) {
          const expand = Math.min(ov, dy);
          for (let dx = -expand; dx <= expand; dx++) {
            for (let dz = -expand; dz <= expand; dz++) {
              const col = dy === thick ? opts.color : opts.secondaryColor;
              out[voxelKey(x + dx, topY + dy, z + dz)] = col;
            }
          }
        }
      }
    }
    return out;
  }

  // 'roof_cap': Automatic gabled / hipped pitched roof cap above shape top
  const ov = Math.max(0, Math.min(4, Math.round(opts.overhang)));
  const rMinX = minX - ov;
  const rMaxX = maxX + ov;
  const rMinZ = minZ - ov;
  const rMaxZ = maxZ + ov;
  const halfX = (rMaxX - rMinX) * 0.5;
  const halfZ = (rMaxZ - rMinZ) * 0.5;
  const maxStep = Math.max(1, Math.ceil(Math.min(halfX, halfZ)));

  for (let x = rMinX; x <= rMaxX; x++) {
    for (let z = rMinZ; z <= rMaxZ; z++) {
      const distEdgeX = Math.min(x - rMinX, rMaxX - x);
      const distEdgeZ = Math.min(z - rMinZ, rMaxZ - z);
      const dist = Math.min(distEdgeX, distEdgeZ);
      const h = Math.min(maxStep, Math.round(dist * (0.55 + thick * 0.2)));
      const col = (x + z) % 2 === 0 ? opts.color : opts.secondaryColor;
      out[voxelKey(x, maxY + 1 + h, z)] = col;
      // Fill skirt underneath slope so no gaps appear diagonally
      if (h > 0) {
        out[voxelKey(x, maxY + h, z)] = opts.secondaryColor;
      }
    }
  }
  return out;
}

// ============================================================
// 3. Surface Patterns (Circuit, Rivets, Honeycomb, Checker, Wood Grain)
// ============================================================

export function applyPatternModifier(
  source: Record<string, string>,
  opts: PatternModifierOptions
): Record<string, string> {
  const out: Record<string, string> = { ...source };
  const sc = Math.max(2, Math.round(opts.scale));
  const seed = opts.seed || 707;
  const adds: Array<[string, string]> = [];

  for (const k in source) {
    const [x, y, z] = parseVoxelKey(k);
    const openPX = !source[voxelKey(x + 1, y, z)];
    const openNX = !source[voxelKey(x - 1, y, z)];
    const openPY = !source[voxelKey(x, y + 1, z)];
    const openNY = !source[voxelKey(x, y - 1, z)];
    const openPZ = !source[voxelKey(x, y, z + 1)];
    const openNZ = !source[voxelKey(x, y, z - 1)];

    const isWall = openPX || openNX || openPZ || openNZ;
    const isAny = isWall || openPY || openNY;
    if (!isAny) continue;
    if (opts.applyWallsOnly && !isWall) continue;

    let u = x;
    let v = y;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    if (openPZ || openNZ) {
      u = x;
      v = y;
      nz = openPZ ? 1 : -1;
    } else if (openPX || openNX) {
      u = z;
      v = y;
      nx = openPX ? 1 : -1;
    } else {
      u = x;
      v = z;
      ny = openPY ? 1 : -1;
    }

    let isAccent = false;
    let col = opts.baseColor;

    if (opts.kind === 'checker') {
      const cu = Math.floor(u / sc);
      const cv = Math.floor(v / sc);
      isAccent = (cu + cv) % 2 === 0;
      col = isAccent ? opts.accentColor : opts.baseColor;
    } else if (opts.kind === 'rivets') {
      const lu = posMod(u, sc);
      const lv = posMod(v, sc);
      const seam = lu === 0 || lv === 0;
      const rivet =
        sc >= 4 &&
        (lu === 1 || lu === sc - 1) &&
        (lv === 1 || lv === sc - 1);
      if (seam) {
        col = opts.secondaryColor;
      } else if (rivet) {
        col = opts.accentColor;
        isAccent = true;
      } else {
        col = shadeHex(opts.baseColor, 0.94 + hash2(Math.floor(u / sc), Math.floor(v / sc), seed) * 0.12);
      }
    } else if (opts.kind === 'honeycomb') {
      const row = Math.floor(v / sc);
      const shift = (row & 1) === 1 ? Math.floor(sc * 0.5) : 0;
      const lu = posMod(u + shift, sc);
      const lv = posMod(v, sc);
      const border = lu === 0 || lv === 0 || (lv === sc - 1 && (lu === 1 || lu === sc - 1));
      if (border) {
        col = opts.accentColor;
        isAccent = true;
      } else {
        col = lerpHex(opts.baseColor, opts.secondaryColor, hash2(Math.floor((u + shift) / sc), row, seed));
      }
    } else if (opts.kind === 'wood_grain') {
      const plankRow = Math.floor(v / Math.max(2, sc));
      const warp = Math.sin(u * 0.35 + plankRow * 2.1 + seed) * 1.4;
      const ring = Math.abs(Math.sin((v + warp) * (Math.PI / Math.max(2, sc * 0.7))));
      col = lerpHex(opts.baseColor, opts.secondaryColor, ring);
      if (posMod(v, Math.max(2, sc)) === 0) {
        col = shadeHex(opts.secondaryColor, 0.7);
      }
      isAccent = ring > 0.85;
    } else {
      // 'circuit': sci-fi PCB glowing traces and via pads
      const cellU = Math.floor(u / sc);
      const cellV = Math.floor(v / sc);
      const lu = posMod(u, sc);
      const lv = posMod(v, sc);
      const r = hash2(cellU, cellV, seed);
      const mid = Math.floor(sc * 0.5);
      const isPad = lu === mid && lv === mid && r > 0.45;
      const isTraceH = lv === mid && r > 0.25 && r < 0.78;
      const isTraceV = lu === mid && r > 0.52;
      if (isPad || isTraceH || isTraceV) {
        col = isPad ? opts.accentColor : lerpHex(opts.accentColor, opts.secondaryColor, 0.25);
        isAccent = true;
      } else {
        col = (lu === 0 || lv === 0) ? opts.secondaryColor : opts.baseColor;
      }
    }

    out[k] = col;
    if (opts.relief && isAccent) {
      const ak = voxelKey(x + nx, y + ny, z + nz);
      if (!source[ak]) adds.push([ak, col]);
    }
  }

  for (const [ak, c] of adds) out[ak] = c;
  return out;
}

// ============================================================
// 4. Shatter / Fracture / Explode (Voronoi 3D cells)
// ============================================================

function computeShatterCore(
  source: Record<string, string>,
  opts: ShatterModifierOptions,
  splitPieces: boolean
): { merged: Record<string, string>; pieces: Record<string, string>[] } {
  const bounds = getShapeBounds(source);
  if (bounds.count === 0) return { merged: {}, pieces: [] };

  const cellCount = Math.max(2, Math.min(32, Math.round(opts.cellCount)));
  const rng = makeRng(opts.seed || 808);
  const cx = (bounds.min[0] + bounds.max[0]) * 0.5;
  const cy = (bounds.min[1] + bounds.max[1]) * 0.5;
  const cz = (bounds.min[2] + bounds.max[2]) * 0.5;

  const seeds: Array<{
    x: number;
    y: number;
    z: number;
    dx: number;
    dy: number;
    dz: number;
    keep: boolean;
  }> = [];

  for (let i = 0; i < cellCount; i++) {
    const sx = bounds.min[0] + rng() * bounds.size[0];
    const sy = bounds.min[1] + rng() * bounds.size[1];
    const sz = bounds.min[2] + rng() * bounds.size[2];
    const vx = sx - cx;
    const vy = sy - cy;
    const vz = sz - cz;
    const vLen = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
    const drift = opts.verticalDrift * (rng() * 1.4 - 0.3);
    seeds.push({
      x: sx,
      y: sy,
      z: sz,
      dx: Math.round((vx / vLen) * opts.gap),
      dy: Math.round((vy / vLen) * opts.gap + drift),
      dz: Math.round((vz / vLen) * opts.gap),
      keep: rng() >= opts.deleteFraction,
    });
  }

  const nSeeds = seeds.length;
  const seedDistMatrix = new Float32Array(nSeeds * nSeeds);
  for (let i = 0; i < nSeeds; i++) {
    for (let j = i + 1; j < nSeeds; j++) {
      const d = Math.hypot(
        seeds[i].x - seeds[j].x,
        seeds[i].y - seeds[j].y,
        seeds[i].z - seeds[j].z
      );
      seedDistMatrix[i * nSeeds + j] = d;
      seedDistMatrix[j * nSeeds + i] = d;
    }
  }

  const out: Record<string, string> = {};
  const pieceMaps: Array<Record<string, string>> = splitPieces
    ? Array.from({ length: nSeeds }, () => ({}))
    : [];
  const pieceCounts: number[] = splitPieces ? new Array(nSeeds).fill(0) : [];
  const xyz: [number, number, number] = [0, 0, 0];
  const edgeBand = 1.8;

  for (const k in source) {
    parseVoxelKeyInto(k, xyz);
    const x = xyz[0];
    const y = xyz[1];
    const z = xyz[2];
    let best = 0;
    let second = 0;
    let bestD = Infinity;
    let secondD = Infinity;
    for (let i = 0; i < nSeeds; i++) {
      const s = seeds[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const dz = z - s.z;
      const dd = dx * dx + dy * dy + dz * dz;
      if (dd < bestD) {
        second = best;
        secondD = bestD;
        best = i;
        bestD = dd;
      } else if (dd < secondD) {
        second = i;
        secondD = dd;
      }
    }

    const cell = seeds[best];
    if (!cell.keep) continue;

    // Exact Euclidean distance to the Voronoi bisector plane between closest and 2nd-closest seeds
    let col = source[k];
    if (opts.crackDarken > 0 && nSeeds > 1) {
      const sd = seedDistMatrix[best * nSeeds + second];
      const distToPlane = sd > 1e-5 ? (secondD - bestD) / (2 * sd) : 0;
      if (distToPlane < edgeBand) {
        const t = 1 - distToPlane / edgeBand;
        const factor = Math.max(0.05, 1 - opts.crackDarken * t);
        col = shadeHex(col, factor);
      }
    }

    const nk = `${x + cell.dx},${y + cell.dy},${z + cell.dz}`;
    if (splitPieces) {
      pieceMaps[best][nk] = col;
      pieceCounts[best]++;
    } else {
      out[nk] = col;
    }
  }

  if (splitPieces) {
    const pieces: Record<string, string>[] = [];
    for (let i = 0; i < pieceMaps.length; i++) {
      if (pieceCounts[i] > 0) {
        pieces.push(pieceMaps[i]);
      }
    }
    if (pieces.length === 0) {
      return { merged: { ...source }, pieces: [{ ...source }] };
    }
    return { merged: out, pieces };
  }

  return { merged: hasAnyVoxel(out) ? out : { ...source }, pieces: [] };
}

export function applyShatterModifier(
  source: Record<string, string>,
  opts: ShatterModifierOptions
): Record<string, string> {
  return computeShatterCore(source, opts, false).merged;
}

/**
 * Shatter a voxel map directly into separate Voronoi shard dictionaries so every shard
 * remains its own editable shape even when gap is 0 or displaced shards touch.
 */
export function applyShatterModifierPieces(
  source: Record<string, string>,
  opts: ShatterModifierOptions
): Record<string, string>[] {
  return computeShatterCore(source, opts, true).pieces;
}

// ============================================================
// 5. Dither, Biome Bands & Directional Wash
// ============================================================

const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

export function applyDitherModifier(
  source: Record<string, string>,
  opts: DitherModifierOptions
): Record<string, string> {
  const bounds = getShapeBounds(source);
  if (bounds.count === 0) return {};

  const axisIdx = opts.axis === 'x' ? 0 : opts.axis === 'y' ? 1 : 2;
  const minC = bounds.min[axisIdx];
  const maxC = bounds.max[axisIdx];
  const span = Math.max(1, maxC - minC);
  const out: Record<string, string> = {};

  for (const k in source) {
    const coords = parseVoxelKey(k);
    const [x, y, z] = coords;
    const orig = source[k];
    const origLum = hexLuminance(orig);
    const jitter = (hash3(x, y, z, opts.seed || 909) - 0.5) * opts.bandJitter * 2;
    const t = Math.max(0, Math.min(1, (coords[axisIdx] - minC) / span + jitter));

    let targetCol = orig;
    if (opts.mode === 'bayer_dither') {
      const bx = posMod(x + z, 4);
      const by = posMod(y, 4);
      const threshold = (BAYER_4X4[by * 4 + bx] + 0.5) / 16;
      targetCol = t >= threshold ? opts.colorB : opts.colorA;
    } else if (opts.mode === 'biome_bands') {
      if (t < 0.24) targetCol = opts.colorA;
      else if (t < 0.56) targetCol = opts.colorB;
      else if (t < 0.8) targetCol = opts.colorC;
      else targetCol = opts.colorD;
    } else {
      // 'directional_wash': smooth gradient A -> B -> C
      if (t < 0.5) targetCol = lerpHex(opts.colorA, opts.colorB, t * 2);
      else targetCol = lerpHex(opts.colorB, opts.colorC, (t - 0.5) * 2);
    }

    if (opts.preserveLuminance) {
      const tLum = Math.max(0.08, hexLuminance(targetCol));
      targetCol = shadeHex(targetCol, Math.max(0.45, Math.min(1.6, origLum / tLum)));
    }

    out[k] = lerpHex(orig, targetCol, opts.mixStrength);
  }

  return out;
}

// ============================================================
// 6. Cleanup (Remove Dust Specks, Fill Pinholes, Thicken Stems)
// ============================================================

export function applyCleanupModifier(
  source: Record<string, string>,
  opts: CleanupModifierOptions
): Record<string, string> {
  const dirs: Array<[number, number, number]> = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];

  if (opts.mode === 'remove_specks') {
    const visited = new Set<string>();
    const keep: Record<string, string> = {};
    const minSize = Math.max(1, Math.round(opts.minClusterSize));

    for (const startKey in source) {
      if (visited.has(startKey)) continue;
      const queue: string[] = [startKey];
      const cluster: string[] = [];
      visited.add(startKey);

      while (queue.length > 0) {
        const cur = queue.pop()!;
        cluster.push(cur);
        const [x, y, z] = parseVoxelKey(cur);
        for (const [dx, dy, dz] of dirs) {
          const nk = voxelKey(x + dx, y + dy, z + dz);
          if (source[nk] && !visited.has(nk)) {
            visited.add(nk);
            queue.push(nk);
          }
        }
      }

      if (cluster.length >= minSize) {
        for (const ck of cluster) keep[ck] = source[ck];
      }
    }
    return hasAnyVoxel(keep) ? keep : { ...source };
  }

  let curr: Record<string, string> = { ...source };
  const passes = Math.max(1, Math.min(3, Math.round(opts.passes)));

  if (opts.mode === 'fill_pinholes') {
    for (let p = 0; p < passes; p++) {
      const additions: Array<[string, string]> = [];
      const seen = new Set<string>();
      const minNeighbors = opts.onlyEmptyInterior ? 5 : 4;

      for (const k in curr) {
        const [x, y, z] = parseVoxelKey(k);
        for (const [dx, dy, dz] of dirs) {
          const nk = voxelKey(x + dx, y + dy, z + dz);
          if (curr[nk] || seen.has(nk)) continue;
          seen.add(nk);
          const [nx, ny, nz] = [x + dx, y + dy, z + dz];
          let count = 0;
          let sampleCol = curr[k];
          for (const [ex, ey, ez] of dirs) {
            const c = curr[voxelKey(nx + ex, ny + ey, nz + ez)];
            if (c) {
              count++;
              sampleCol = c;
            }
          }
          if (count >= minNeighbors) {
            additions.push([nk, sampleCol]);
          }
        }
      }
      for (const [ak, col] of additions) curr[ak] = col;
    }
    return curr;
  }

  // 'thicken': frontier-based 1-voxel dilation pass for 3D printing reinforcement
  const xyz: [number, number, number] = [0, 0, 0];
  let frontier: string[] = [];
  for (const k in curr) {
    parseVoxelKeyInto(k, xyz);
    const x = xyz[0], y = xyz[1], z = xyz[2];
    if (
      !curr[`${x + 1},${y},${z}`] ||
      !curr[`${x - 1},${y},${z}`] ||
      !curr[`${x},${y + 1},${z}`] ||
      !curr[`${x},${y - 1},${z}`] ||
      !curr[`${x},${y},${z + 1}`] ||
      !curr[`${x},${y},${z - 1}`]
    ) {
      frontier.push(k);
    }
  }
  for (let p = 0; p < passes && frontier.length > 0; p++) {
    const nextFrontier: string[] = [];
    for (let i = 0; i < frontier.length; i++) {
      const k = frontier[i];
      const col = curr[k];
      parseVoxelKeyInto(k, xyz);
      const x = xyz[0], y = xyz[1], z = xyz[2];
      let nk = `${x + 1},${y},${z}`;
      if (curr[nk] === undefined) { curr[nk] = col; nextFrontier.push(nk); }
      nk = `${x - 1},${y},${z}`;
      if (curr[nk] === undefined) { curr[nk] = col; nextFrontier.push(nk); }
      nk = `${x},${y + 1},${z}`;
      if (curr[nk] === undefined) { curr[nk] = col; nextFrontier.push(nk); }
      nk = `${x},${y - 1},${z}`;
      if (curr[nk] === undefined) { curr[nk] = col; nextFrontier.push(nk); }
      nk = `${x},${y},${z + 1}`;
      if (curr[nk] === undefined) { curr[nk] = col; nextFrontier.push(nk); }
      nk = `${x},${y},${z - 1}`;
      if (curr[nk] === undefined) { curr[nk] = col; nextFrontier.push(nk); }
    }
    frontier = nextFrontier;
  }
  return curr;
}

// ============================================================
// 7. Mirror & Radial Kaleidoscope Symmetry
// ============================================================

export function applySymmetryModifier(
  source: Record<string, string>,
  opts: SymmetryModifierOptions
): Record<string, string> {
  const bounds = getShapeBounds(source);
  if (bounds.count === 0) return {};

  const out: Record<string, string> = {};
  const cx = (bounds.min[0] + bounds.max[0]) * 0.5;
  const cy = (bounds.min[1] + bounds.max[1]) * 0.5;
  const cz = (bounds.min[2] + bounds.max[2]) * 0.5;

  if (opts.mode === 'axis_mirror') {
    const axisIdx = opts.axis === 'x' ? 0 : opts.axis === 'y' ? 1 : 2;
    const plane = Math.round(axisIdx === 0 ? cx : axisIdx === 1 ? cy : cz);
    const gap = Math.round(opts.gapOffset);

    for (const k in source) {
      const coords = parseVoxelKey(k);
      const val = coords[axisIdx];
      const keep = opts.mirrorPositiveToNegative ? val >= plane : val <= plane;
      if (!keep) continue;

      const keptCoords: [number, number, number] = [...coords];
      if (gap !== 0) {
        keptCoords[axisIdx] += opts.mirrorPositiveToNegative ? gap : -gap;
      }
      out[voxelKey(keptCoords[0], keptCoords[1], keptCoords[2])] = source[k];

      const mirroredCoords: [number, number, number] = [...coords];
      const dist = val - plane;
      mirroredCoords[axisIdx] = plane - dist + (opts.mirrorPositiveToNegative ? -gap : gap);
      out[voxelKey(mirroredCoords[0], mirroredCoords[1], mirroredCoords[2])] = source[k];
    }
    return hasAnyVoxel(out) ? out : { ...source };
  }

  // 'kaleidoscope': N-way radial fold around center Y axis (inverse-mapped for solid output)
  const folds = Math.max(2, Math.min(16, Math.round(opts.folds)));
  const sector = (Math.PI * 2) / folds;
  const rad = Math.ceil(Math.max(bounds.size[0], bounds.size[2]) * 0.72) + 2;

  for (let y = bounds.min[1]; y <= bounds.max[1]; y++) {
    for (let dx = -rad; dx <= rad; dx++) {
      for (let dz = -rad; dz <= rad; dz++) {
        const r = Math.sqrt(dx * dx + dz * dz);
        if (r > rad) continue;
        let ang = Math.atan2(dz, dx);
        if (ang < 0) ang += Math.PI * 2;
        let folded = ang % sector;
        if (folded > sector * 0.5) folded = sector - folded;
        const sx = Math.round(cx + Math.cos(folded) * r);
        const sz = Math.round(cz + Math.sin(folded) * r);
        const col = source[voxelKey(sx, y, sz)];
        if (col) {
          out[voxelKey(Math.round(cx + dx), y, Math.round(cz + dz))] = col;
        }
      }
    }
  }
  return hasAnyVoxel(out) ? out : { ...source };
}
