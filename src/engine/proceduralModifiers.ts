import * as THREE from 'three';
import {
  ArrayModifierOptions,
  AutoShadeModifierOptions,
  BooleanModifierOptions,
  BrickModifierOptions,
  FacadeModifierOptions,
  HollowModifierOptions,
  SculptModifierOptions,
  VoxelRegionSelection,
  VoxelShape,
  WeatheringModifierOptions,
} from '../types/voxel';
import {
  generateId,
  getShapeBounds,
  getVoxelCount,
  hasAnyVoxel,
  integerPivotForBounds,
  parseVoxelKey,
  parseVoxelKeyInto,
  voxelKey,
} from './voxelMath';
import {
  FACE_NX,
  FACE_NY,
  FACE_NZ,
  FACE_PX,
  FACE_PY,
  FACE_PZ,
  VoxelPatch,
  adjustRgbLightnessFast,
  getVoxelSurfaceCache,
  hexToInt,
  intToHexFast,
  lerpRgbInt,
  materializeVoxelPatch,
} from './voxelSurfaceCache';

// ============================================================
// Default Modifier Presets & Options
// ============================================================

export const DEFAULT_BRICK_OPTIONS: BrickModifierOptions = {
  pattern: 'running_bond',
  brickWidth: 4,
  brickHeight: 2,
  mortarThickness: 1,
  reliefMode: 'recessed_mortar',
  applyFaces: 'walls_only',
  brickColor: '#a8533f',
  secondaryColor: '#8c4030',
  mortarColor: '#c9c2b6',
  colorVariation: 0.35,
  missingChance: 0.04,
  seed: 101,
};

export const BRICK_STYLE_PRESETS: Array<{
  label: string;
  patch: Partial<BrickModifierOptions>;
}> = [
  {
    label: 'Red Brick',
    patch: {
      pattern: 'running_bond',
      brickWidth: 4,
      brickHeight: 2,
      mortarThickness: 1,
      brickColor: '#a8533f',
      secondaryColor: '#873d2c',
      mortarColor: '#cbc3b4',
      reliefMode: 'recessed_mortar',
    },
  },
  {
    label: 'Cobblestone',
    patch: {
      pattern: 'cobble',
      brickWidth: 3,
      brickHeight: 2,
      mortarThickness: 1,
      brickColor: '#7f8691',
      secondaryColor: '#5c636e',
      mortarColor: '#3d424a',
      reliefMode: 'extruded_bricks',
    },
  },
  {
    label: 'Wood Planks',
    patch: {
      pattern: 'planks',
      brickWidth: 7,
      brickHeight: 2,
      mortarThickness: 1,
      brickColor: '#9c6e44',
      secondaryColor: '#7a5230',
      mortarColor: '#4d331d',
      reliefMode: 'flat',
    },
  },
  {
    label: 'Stone Tiles',
    patch: {
      pattern: 'tiles',
      brickWidth: 3,
      brickHeight: 3,
      mortarThickness: 1,
      brickColor: '#cfd5de',
      secondaryColor: '#b4bcc9',
      mortarColor: '#747d8c',
      reliefMode: 'flat',
    },
  },
  {
    label: 'Herringbone',
    patch: {
      pattern: 'herringbone',
      brickWidth: 4,
      brickHeight: 2,
      mortarThickness: 1,
      brickColor: '#b58453',
      secondaryColor: '#8f6338',
      mortarColor: '#593d22',
      reliefMode: 'flat',
    },
  },
];

export const DEFAULT_WEATHERING_OPTIONS: WeatheringModifierOptions = {
  snowEnabled: true,
  snowThickness: 2,
  snowCoverage: 0.85,
  snowColor: '#eef5fc',
  icicleChance: 0.28,
  icicleMaxLength: 4,
  mossEnabled: false,
  mossCoverage: 0.55,
  mossColor: '#3f7a38',
  mossHighlightColor: '#6ca84d',
  vineLength: 5,
  rustEnabled: false,
  rustIntensity: 0.5,
  rustColor: '#8f4726',
  erodeChance: 0,
  seed: 202,
};

export const WEATHERING_PRESETS: Array<{
  label: string;
  patch: Partial<WeatheringModifierOptions>;
}> = [
  {
    label: 'Snow & Icicles',
    patch: {
      snowEnabled: true,
      snowThickness: 2,
      snowCoverage: 0.88,
      icicleChance: 0.32,
      icicleMaxLength: 4,
      mossEnabled: false,
      rustEnabled: false,
      erodeChance: 0,
    },
  },
  {
    label: 'Overgrown Moss',
    patch: {
      snowEnabled: false,
      mossEnabled: true,
      mossCoverage: 0.68,
      vineLength: 6,
      rustEnabled: false,
      erodeChance: 0.08,
    },
  },
  {
    label: 'Ancient Ruins',
    patch: {
      snowEnabled: false,
      mossEnabled: true,
      mossCoverage: 0.45,
      vineLength: 4,
      rustEnabled: true,
      rustIntensity: 0.35,
      rustColor: '#4f4a43',
      erodeChance: 0.28,
    },
  },
  {
    label: 'Rust & Grime',
    patch: {
      snowEnabled: false,
      mossEnabled: false,
      rustEnabled: true,
      rustIntensity: 0.72,
      rustColor: '#8c4223',
      erodeChance: 0.06,
    },
  },
];

export const DEFAULT_FACADE_OPTIONS: FacadeModifierOptions = {
  sides: 'front_back',
  windowsEnabled: true,
  windowStyle: 'arched',
  windowWidth: 2,
  windowHeight: 3,
  spacingX: 5,
  spacingY: 5,
  carveDepth: 1,
  fillGlass: true,
  glassColor: '#ffd978',
  frameEnabled: true,
  frameColor: '#5c4b3f',
  doorEnabled: true,
  doorWidth: 2,
  doorHeight: 4,
  battlementsEnabled: false,
  merlonWidth: 2,
  merlonHeight: 2,
  cornerPillars: false,
  pillarColor: '#6b727d',
};

export const DEFAULT_SCULPT_OPTIONS: SculptModifierOptions = {
  mode: 'bevel',
  bevelPasses: 1,
  smoothIterations: 2,
  roughenScale: 1.8,
  roughenStrength: 0.45,
  roughenAdd: true,
  roughenCarve: true,
  seed: 303,
};

export const DEFAULT_AUTOSHADE_OPTIONS: AutoShadeModifierOptions = {
  aoStrength: 0.34,
  edgeHighlight: 0.22,
  sunStrength: 0.26,
  sunAzimuth: 42,
  sunElevation: 55,
  warmTint: 0.45,
  grainStrength: 0.06,
  seed: 404,
};

export const DEFAULT_ARRAY_OPTIONS: ArrayModifierOptions = {
  mode: 'grid',
  mergeIntoSingle: true,
  countX: 3,
  countY: 1,
  countZ: 1,
  spacingX: 2,
  spacingY: 0,
  spacingZ: 2,
  radialCount: 6,
  radialRadius: 12,
  radialArc: 360,
  radialRise: 0,
  radialRotate90: true,
  scatterCount: 6,
  scatterRadius: 18,
  scatterRandomYaw: true,
  scatterSeed: 505,
};

// ============================================================
// Deterministic Noise & Color Utilities
// ============================================================

function hash3(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1597334677) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function hash2(x: number, y: number, seed: number): number {
  return hash3(x, y, 0, seed);
}

function valueNoise3(x: number, y: number, z: number, seed: number): number {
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
  const x00 = lerp(hash3(ix, iy, iz, seed), hash3(ix + 1, iy, iz, seed), ux);
  const x10 = lerp(hash3(ix, iy + 1, iz, seed), hash3(ix + 1, iy + 1, iz, seed), ux);
  const x01 = lerp(hash3(ix, iy, iz + 1, seed), hash3(ix + 1, iy, iz + 1, seed), ux);
  const x11 = lerp(hash3(ix, iy + 1, iz + 1, seed), hash3(ix + 1, iy + 1, iz + 1, seed), ux);
  return lerp(lerp(x00, x10, uy), lerp(x01, x11, uy), uz);
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();

function lerpHex(a: string, b: string, t: number): string {
  _cA.set(a);
  _cB.set(b);
  _cA.lerp(_cB, Math.max(0, Math.min(1, t)));
  return '#' + _cA.getHexString();
}

function adjustHexLightness(hex: string, deltaL: number, hueShift = 0): string {
  _cA.set(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  _cA.getHSL(hsl);
  _cA.setHSL(
    (hsl.h + hueShift + 1) % 1,
    Math.max(0, Math.min(1, hsl.s)),
    Math.max(0.03, Math.min(0.98, hsl.l + deltaL))
  );
  return '#' + _cA.getHexString();
}

function makeRng(seed: number): () => number {
  let s = (seed ^ 0x6d2b79f5) >>> 0;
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

// ============================================================
// 1. Brick, Stone & Plank Patterner
// ============================================================

export function computeBrickPatch(
  source: Record<string, string>,
  opts: BrickModifierOptions
): VoxelPatch {
  const surface = getVoxelSurfaceCache(source);
  const changed = new Map<string, string>();
  const deleted = new Set<string>();
  let deltaCount = 0;

  if (surface.count === 0) {
    return { changed, deleted, deltaCount: 0 };
  }

  const bw = Math.max(1, Math.round(opts.brickWidth));
  const bh = Math.max(1, Math.round(opts.brickHeight));
  const mt = Math.max(0, Math.round(opts.mortarThickness));
  const cellW = bw + mt;
  const cellH = bh + mt;
  const seed = opts.seed || 101;
  const pattern = opts.pattern;
  const applyFaces = opts.applyFaces;
  const reliefMode = opts.reliefMode;
  const missingChance = opts.missingChance;
  const colorVariation = opts.colorVariation;

  const brickRgb = hexToInt(opts.brickColor);
  const secondaryRgb = hexToInt(opts.secondaryColor);
  const mortarRgb = hexToInt(opts.mortarColor);
  const mortarFallbackHex = intToHexFast(mortarRgb);

  // Quantized color caches avoid thousands of redundant hex string allocations
  const brickColorCache = new Map<number, string>();
  const mortarColorCache = new Map<number, string>();

  const xs = surface.xs;
  const ys = surface.ys;
  const zs = surface.zs;
  const keys = surface.keys;
  const masks = surface.openMask;
  const count = surface.count;

  const toAdd: Array<[string, string]> = [];
  const toRecessBack: Array<[string, string]> = [];

  for (let i = 0; i < count; i++) {
    const mask = masks[i];
    const openPX = (mask & FACE_PX) !== 0;
    const openNX = (mask & FACE_NX) !== 0;
    const openPY = (mask & FACE_PY) !== 0;
    const openNY = (mask & FACE_NY) !== 0;
    const openPZ = (mask & FACE_PZ) !== 0;
    const openNZ = (mask & FACE_NZ) !== 0;

    const isWallExposed = openPX || openNX || openPZ || openNZ;
    if (applyFaces === 'walls_only' && !isWallExposed) continue;
    if (applyFaces === 'top_only' && !openPY) continue;

    const x = xs[i];
    const y = ys[i];
    const z = zs[i];
    const k = keys[i];

    let u: number;
    let v: number;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let planeId: number;

    if (applyFaces === 'top_only' || (openPY && !isWallExposed)) {
      u = x;
      v = z;
      ny = 1;
      planeId = 3;
    } else if (openPZ || openNZ) {
      u = x;
      v = y;
      nz = openPZ ? 1 : -1;
      planeId = 1;
    } else if (openPX || openNX) {
      u = z;
      v = y;
      nx = openPX ? 1 : -1;
      planeId = 2;
    } else {
      u = x;
      v = z;
      ny = openPY ? 1 : -1;
      planeId = 4;
    }

    let isMortar: boolean;
    let brickIdX: number;
    let brickIdY: number;

    if (pattern === 'tiles') {
      const lx = posMod(u, cellW);
      const ly = posMod(v, cellH);
      isMortar = mt > 0 && (lx >= bw || ly >= bh);
      brickIdX = Math.floor(u / cellW);
      brickIdY = Math.floor(v / cellH);
    } else if (pattern === 'planks') {
      const row = Math.floor(v / cellH);
      const ly = posMod(v, cellH);
      const stagger = Math.floor(hash2(row, 17, seed) * cellW);
      const su = u + stagger;
      const lx = posMod(su, cellW);
      isMortar = mt > 0 && (ly >= bh || lx === 0);
      brickIdX = Math.floor(su / cellW);
      brickIdY = row;
    } else if (pattern === 'herringbone') {
      const period = Math.max(2, bw + bh);
      const gx = posMod(u + v, period);
      const gy = posMod(u - v, period);
      isMortar = mt > 0 && (gx < mt || gy < mt);
      brickIdX = Math.floor((u + v) / period);
      brickIdY = Math.floor((u - v) / period);
    } else if (pattern === 'cobble') {
      const row = Math.floor(v / cellH);
      const stagger = (row & 1) === 1 ? Math.floor(cellW * 0.5) : 0;
      const rowJitter = Math.round((hash2(row, 5, seed) - 0.5) * 2);
      const su = u + stagger + rowJitter;
      const col = Math.floor(su / cellW);
      const lx = posMod(su, cellW);
      const ly = posMod(v, cellH);
      const stoneVar = hash2(col, row, seed + 31);
      const localBw = Math.max(1, bw - (stoneVar > 0.72 ? 1 : 0));
      const isCornerRound =
        bw >= 3 && bh >= 2 && (lx === 0 || lx === localBw - 1) && (ly === 0 || ly === bh - 1) && stoneVar > 0.35;
      isMortar = (mt > 0 && (lx >= localBw || ly >= bh)) || isCornerRound;
      brickIdX = col;
      brickIdY = row;
    } else {
      const row = Math.floor(v / cellH);
      const stagger = (row & 1) === 1 ? Math.floor(cellW * 0.5) : 0;
      const su = u + stagger;
      const lx = posMod(su, cellW);
      const ly = posMod(v, cellH);
      isMortar = mt > 0 && (lx >= bw || ly >= bh);
      brickIdX = Math.floor(su / cellW);
      brickIdY = row;
    }

    const brickHash = hash3(brickIdX, brickIdY, planeId, seed);
    const microHash = hash3(x, y, z, seed + 77);

    if (!isMortar && missingChance > 0 && brickHash < missingChance) {
      const backKey = `${x - nx},${y - ny},${z - nz}`;
      if (source[backKey] !== undefined) {
        deleted.add(k);
        deltaCount--;
        continue;
      }
      changed.set(k, mortarFallbackHex);
      continue;
    }

    if (isMortar) {
      const qm = Math.round((microHash - 0.5) * 16);
      let mCol = mortarColorCache.get(qm);
      if (mCol === undefined) {
        mCol = adjustRgbLightnessFast(mortarRgb, (qm / 16) * 0.08);
        mortarColorCache.set(qm, mCol);
      }
      if (reliefMode === 'recessed_mortar') {
        const backKey = `${x - nx},${y - ny},${z - nz}`;
        if (source[backKey] !== undefined) {
          deleted.add(k);
          deltaCount--;
          toRecessBack.push([backKey, mCol]);
        } else {
          changed.set(k, mCol);
        }
      } else {
        changed.set(k, mCol);
      }
    } else {
      const blend = hash3(brickIdX * 3 + 7, brickIdY * 5 + 11, planeId, seed + 13);
      const qBlend = (blend * 32) | 0;
      const qVar =
        colorVariation > 0
          ? Math.round(((brickHash - 0.5) * 0.35 + (microHash - 0.5) * 0.1) * colorVariation * 32)
          : 0;
      const cKey = (qBlend << 8) | (qVar + 64);
      let bCol = brickColorCache.get(cKey);
      if (bCol === undefined) {
        const mixed = lerpRgbInt(brickRgb, secondaryRgb, qBlend / 32);
        bCol = qVar === 0 ? intToHexFast(mixed) : adjustRgbLightnessFast(mixed, qVar / 32);
        brickColorCache.set(cKey, bCol);
      }
      changed.set(k, bCol);

      if (reliefMode === 'extruded_bricks') {
        const extK = `${x + nx},${y + ny},${z + nz}`;
        if (source[extK] === undefined) {
          toAdd.push([extK, bCol]);
        }
      }
    }
  }

  // Paint newly exposed backing voxels behind carved mortar without overwriting deletions
  for (let i = 0; i < toRecessBack.length; i++) {
    const [bk, col] = toRecessBack[i];
    if (!deleted.has(bk)) {
      changed.set(bk, col);
    }
  }
  // Apply extruded brick additions
  for (let i = 0; i < toAdd.length; i++) {
    const [ak, col] = toAdd[i];
    if (!changed.has(ak)) {
      changed.set(ak, col);
      deltaCount++;
    }
  }

  return { changed, deleted, deltaCount };
}

export function applyBrickModifier(
  source: Record<string, string>,
  opts: BrickModifierOptions
): Record<string, string> {
  return materializeVoxelPatch(source, computeBrickPatch(source, opts));
}

// ============================================================
// 2. Weathering, Snow, Icicles, Moss, Vines & Ruins Erosion
// ============================================================

export function computeWeatheringPatch(
  source: Record<string, string>,
  opts: WeatheringModifierOptions
): VoxelPatch {
  const surface = getVoxelSurfaceCache(source);
  const changed = new Map<string, string>();
  const deleted = new Set<string>();
  let deltaCount = 0;
  if (surface.count === 0) return { changed, deleted, deltaCount: 0 };

  const seed = opts.seed || 202;
  const xs = surface.xs;
  const ys = surface.ys;
  const zs = surface.zs;
  const keys = surface.keys;
  const masks = surface.openMask;
  const count = surface.count;
  const minY = surface.min[1];
  const maxY = surface.max[1];
  const heightSpan = Math.max(1, maxY - minY);

  const rustRgb = hexToInt(opts.rustColor);
  const mossRgb = hexToInt(opts.mossColor);
  const mossHiRgb = hexToInt(opts.mossHighlightColor);
  const snowRgb = hexToInt(opts.snowColor);
  const iceLowRgb = hexToInt('#b8e6ff');
  const iceHiRgb = hexToInt('#eef9ff');

  // Step 1: Optional Corner & Edge Erosion (Ruins chipping) — surface-only!
  if (opts.erodeChance > 0.005) {
    const threshold = opts.erodeChance * 0.85;
    for (let i = 0; i < count; i++) {
      const m = masks[i];
      const openCount =
        ((m & FACE_PX) !== 0 ? 1 : 0) +
        ((m & FACE_NX) !== 0 ? 1 : 0) +
        ((m & FACE_PY) !== 0 ? 1 : 0) +
        ((m & FACE_NY) !== 0 ? 1 : 0) +
        ((m & FACE_PZ) !== 0 ? 1 : 0) +
        ((m & FACE_NZ) !== 0 ? 1 : 0);
      if (openCount >= 2) {
        const x = xs[i];
        const y = ys[i];
        const z = zs[i];
        const cluster = valueNoise3(x * 0.38, y * 0.38, z * 0.38, seed + 41);
        const cornerBoost = openCount >= 3 ? 0.25 : 0;
        if (cluster - cornerBoost < threshold && deleted.size + 1 < surface.totalCount) {
          deleted.add(keys[i]);
          deltaCount--;
        }
      }
    }
  }

  // Step 2: Rust & Grime Vertical Drip Streaks
  if (opts.rustEnabled && opts.rustIntensity > 0.01) {
    const ri = opts.rustIntensity;
    for (let i = 0; i < count; i++) {
      const k = keys[i];
      if (deleted.has(k)) continue;
      const m = masks[i];
      const openTop = (m & FACE_PY) !== 0;
      const openSide = (m & (FACE_PX | FACE_NX | FACE_PZ | FACE_NZ)) !== 0;
      if (!openTop || !openSide) continue;
      const x = xs[i];
      const y = ys[i];
      const z = zs[i];
      if (hash3(x, 0, z, seed + 901) > ri) continue;

      const dripLen = Math.max(2, Math.round((2 + hash3(x, y, z, seed + 902) * 8) * ri));
      for (let dy = 0; dy <= dripLen; dy++) {
        const dk = `${x},${y - dy},${z}`;
        if (deleted.has(dk)) break;
        const baseHex = changed.get(dk) ?? source[dk];
        if (baseHex === undefined) break;
        const fade = Math.max(0.12, 1 - dy / (dripLen + 1)) * (0.45 + ri * 0.5);
        changed.set(dk, intToHexFast(lerpRgbInt(hexToInt(baseHex), rustRgb, fade)));
      }
    }
  }

  // Step 3: Moss Coat & Hanging Vines
  if (opts.mossEnabled && opts.mossCoverage > 0.01) {
    const cov = opts.mossCoverage;
    const vineLenMax = opts.vineLength;
    const sideDirs: Array<[number, number, number]> = [
      [1, 0, FACE_PX],
      [-1, 0, FACE_NX],
      [0, 1, FACE_PZ],
      [0, -1, FACE_NZ],
    ];
    for (let i = 0; i < count; i++) {
      const k = keys[i];
      if (deleted.has(k)) continue;
      const m = masks[i];
      const openTop = (m & FACE_PY) !== 0;
      const openSide = (m & (FACE_PX | FACE_NX | FACE_PZ | FACE_NZ)) !== 0;
      if (!openTop && !openSide) continue;

      const x = xs[i];
      const y = ys[i];
      const z = zs[i];
      const n = valueNoise3(x * 0.28 + 3, y * 0.28 + 5, z * 0.28 + 7, seed + 313);
      const bias = openTop ? 0.2 : -0.08;
      if (n + bias > 1 - cov) {
        const rnd = hash3(x, y, z, seed + 314);
        changed.set(k, intToHexFast(lerpRgbInt(mossRgb, mossHiRgb, rnd * (openTop ? 1 : 0.55))));

        if (vineLenMax > 0 && openTop && openSide) {
          for (let d = 0; d < 4; d++) {
            const [dx, dz, bit] = sideDirs[d];
            if ((m & bit) === 0) continue;
            if (hash3(x + dx * 3, y, z + dz * 3, seed + 411) < cov * 0.34) {
              const len = Math.max(1, Math.round(1 + hash3(x, y, z + dx, seed + 412) * vineLenMax));
              for (let vy = 0; vy < len; vy++) {
                const vk = `${x + dx},${y - vy},${z + dz}`;
                if (source[vk] !== undefined && !deleted.has(vk)) break;
                if (!changed.has(vk)) {
                  const vCol = intToHexFast(lerpRgbInt(mossRgb, mossHiRgb, Math.max(0, 1 - vy / (len + 1)) * 0.7));
                  changed.set(vk, vCol);
                  if (source[vk] === undefined) deltaCount++;
                }
              }
            }
          }
        }
      }
    }
  }

  // Step 4: Snow Blanket & Hanging Icicles
  if (opts.snowEnabled && opts.snowCoverage > 0.01) {
    const cov = opts.snowCoverage;
    const maxThick = Math.max(1, Math.round(opts.snowThickness));
    const icChance = opts.icicleChance * 0.45;
    const icMax = opts.icicleMaxLength;

    for (let i = 0; i < count; i++) {
      const k = keys[i];
      if (deleted.has(k)) continue;
      const m = masks[i];
      const x = xs[i];
      const y = ys[i];
      const z = zs[i];

      if ((m & FACE_PY) !== 0) {
        const n = valueNoise3(x * 0.22 + 11, y * 0.15, z * 0.22 + 17, seed + 611);
        const heightBoost = maxY > minY ? ((y - minY) / heightSpan) * 0.15 : 0;
        if (n + heightBoost > 1 - cov) {
          const drift = Math.max(1, Math.round((0.45 + n * 0.7) * maxThick));
          for (let sy = 1; sy <= drift; sy++) {
            const sk = `${x},${y + sy},${z}`;
            if (source[sk] !== undefined && !deleted.has(sk)) break;
            if (!changed.has(sk)) {
              const sCol = adjustRgbLightnessFast(
                snowRgb,
                (sy === drift ? 0.04 : -0.05) + (hash3(x, y + sy, z, seed) - 0.5) * 0.04
              );
              changed.set(sk, sCol);
              if (source[sk] === undefined) deltaCount++;
            }
          }
        }
      }

      if (icChance > 0.004 && icMax >= 1 && (m & FACE_NY) !== 0) {
        const isRim = (m & (FACE_PX | FACE_NX | FACE_PZ | FACE_NZ)) !== 0;
        if (isRim && hash3(x, y, z, seed + 777) < icChance) {
          const iLen = Math.max(1, Math.round(1 + hash3(x, y + 5, z, seed + 778) * (icMax - 1)));
          for (let iy = 1; iy <= iLen; iy++) {
            const ik = `${x},${y - iy},${z}`;
            if (source[ik] !== undefined && !deleted.has(ik)) break;
            if (!changed.has(ik)) {
              changed.set(ik, intToHexFast(lerpRgbInt(iceLowRgb, iceHiRgb, 1 - iy / (iLen + 1))));
              if (source[ik] === undefined) deltaCount++;
            }
          }
        }
      }
    }
  }

  return { changed, deleted, deltaCount };
}

export function applyWeatheringModifier(
  source: Record<string, string>,
  opts: WeatheringModifierOptions
): Record<string, string> {
  return materializeVoxelPatch(source, computeWeatheringPatch(source, opts));
}

// ============================================================
// 3. Architectural Facade Detailer (Windows, Door, Battlements, Pillars)
// ============================================================

export function computeFacadePatch(
  source: Record<string, string>,
  opts: FacadeModifierOptions
): VoxelPatch {
  const changed = new Map<string, string>();
  const deleted = new Set<string>();
  let deltaCount = 0;

  const bounds = getShapeBounds(source);
  if (bounds.count === 0) return { changed, deleted, deltaCount: 0 };

  const [minX, minY, minZ] = bounds.min;
  const [maxX, maxY, maxZ] = bounds.max;
  const W = bounds.size[0];
  const H = bounds.size[1];
  const D = bounds.size[2];

  const carveDepth = Math.max(1, Math.round(opts.carveDepth));
  const winW = Math.max(1, Math.round(opts.windowWidth));
  const winH = Math.max(1, Math.round(opts.windowHeight));
  const spX = Math.max(winW + 1, Math.round(opts.spacingX));
  const spY = Math.max(winH + 1, Math.round(opts.spacingY));

  const setVox = (k: string, col: string) => {
    if (deleted.has(k)) {
      deleted.delete(k);
      deltaCount++;
    } else if (source[k] === undefined && !changed.has(k)) {
      deltaCount++;
    }
    changed.set(k, col);
  };

  const delVox = (k: string) => {
    if (source[k] === undefined) return;
    if (changed.has(k)) changed.delete(k);
    if (!deleted.has(k)) {
      deleted.add(k);
      deltaCount--;
    }
  };

  const carveOpening = (
    face: 'pz' | 'nz' | 'px' | 'nx',
    uStart: number,
    vStart: number,
    ow: number,
    oh: number,
    arched: boolean,
    fillCol: string | null,
    addFrame: boolean
  ) => {
    const isZ = face === 'pz' || face === 'nz';
    const wallCoord = face === 'pz' ? maxZ : face === 'nz' ? minZ : face === 'px' ? maxX : minX;
    const inward = face === 'pz' || face === 'px' ? -1 : 1;

    if (addFrame) {
      for (let du = -1; du <= ow; du++) {
        for (let dv = -1; dv <= oh; dv++) {
          if (du >= 0 && du < ow && dv >= 0 && dv < oh) continue;
          const u = uStart + du;
          const v = vStart + dv;
          const k = isZ ? `${u},${v},${wallCoord}` : `${wallCoord},${v},${u}`;
          if (source[k] !== undefined && !deleted.has(k)) {
            setVox(k, opts.frameColor);
          }
        }
      }
    }

    for (let du = 0; du < ow; du++) {
      for (let dv = 0; dv < oh; dv++) {
        if (arched && dv === oh - 1 && ow >= 3 && (du === 0 || du === ow - 1)) continue;
        const u = uStart + du;
        const v = vStart + dv;
        for (let d = 0; d < carveDepth; d++) {
          const c = wallCoord + inward * d;
          const k = isZ ? `${u},${v},${c}` : `${c},${v},${u}`;
          if (source[k] === undefined) continue;
          if (fillCol && d === carveDepth - 1) setVox(k, fillCol);
          else delVox(k);
        }
      }
    }
  };

  const faces: Array<'pz' | 'nz' | 'px' | 'nx'> =
    opts.sides === 'front'
      ? ['pz']
      : opts.sides === 'front_back'
      ? ['pz', 'nz']
      : ['pz', 'nz', 'px', 'nx'];

  const midX = Math.floor((minX + maxX) * 0.5);
  const doorW = Math.max(1, Math.round(opts.doorWidth));
  const doorH = Math.max(2, Math.round(opts.doorHeight));
  const doorU0 = midX - Math.floor(doorW * 0.5);

  if (opts.windowsEnabled) {
    const effW = opts.windowStyle === 'slit' ? 1 : winW;
    const effH = opts.windowStyle === 'slit' ? Math.max(2, winH) : winH;
    const fillCol = opts.fillGlass ? opts.glassColor : null;

    for (const face of faces) {
      const isZ = face === 'pz' || face === 'nz';
      const uMin = (isZ ? minX : minZ) + 2;
      const uMax = (isZ ? maxX : maxZ) - 2 - (effW - 1);
      const spanU = uMax - uMin;
      if (spanU < 0) continue;

      const countU = Math.max(1, Math.floor(spanU / spX) + 1);
      const totalUsedU = (countU - 1) * spX + effW;
      const startU = Math.round(((isZ ? minX + maxX : minZ + maxZ) - totalUsedU + 1) * 0.5);

      for (let v = minY + 2; v <= maxY - effH - 1; v += spY) {
        for (let i = 0; i < countU; i++) {
          const u = startU + i * spX;
          if (
            opts.doorEnabled &&
            face === 'pz' &&
            v <= minY + doorH + 1 &&
            u + effW >= doorU0 - 1 &&
            u <= doorU0 + doorW + 1
          ) {
            continue;
          }
          carveOpening(face, u, v, effW, effH, opts.windowStyle === 'arched', fillCol, opts.frameEnabled);
        }
      }
    }
  }

  if (opts.doorEnabled && W >= doorW + 2 && H >= doorH + 1) {
    carveOpening(
      'pz',
      doorU0,
      minY,
      doorW,
      doorH,
      doorW >= 3,
      opts.fillGlass ? lerpHex(opts.frameColor, '#140f0c', 0.45) : null,
      opts.frameEnabled
    );
  }

  if (opts.cornerPillars && W >= 4 && D >= 4) {
    const corners: Array<[number, number]> = [
      [minX, minZ], [maxX, minZ], [minX, maxZ], [maxX, maxZ],
    ];
    for (const [cx, cz] of corners) {
      for (let y = minY; y <= maxY; y++) {
        setVox(`${cx},${y},${cz}`, opts.pillarColor);
      }
    }
  }

  if (opts.battlementsEnabled) {
    const mw = Math.max(1, Math.round(opts.merlonWidth));
    const mh = Math.max(1, Math.round(opts.merlonHeight));
    const period = mw * 2;
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        if (x !== minX && x !== maxX && z !== minZ && z !== maxZ) continue;
        const baseCol = source[`${x},${maxY},${z}`];
        if (baseCol === undefined) continue;
        const isCorner = (x === minX || x === maxX) && (z === minZ || z === maxZ);
        const pos = x === minX || x === maxX ? z - minZ : x - minX;
        if (isCorner || posMod(pos, period) < mw) {
          const col = isCorner && opts.cornerPillars ? opts.pillarColor : baseCol;
          for (let dy = 1; dy <= mh; dy++) {
            setVox(`${x},${maxY + dy},${z}`, col);
          }
        }
      }
    }
  }

  return { changed, deleted, deltaCount };
}

export function applyFacadeModifier(
  source: Record<string, string>,
  opts: FacadeModifierOptions
): Record<string, string> {
  return materializeVoxelPatch(source, computeFacadePatch(source, opts));
}

// ============================================================
// 4. Sculpt Modifier (Edge Bevel, Smooth, Organic Roughen)
// ============================================================

export function computeSculptPatch(
  source: Record<string, string>,
  opts: SculptModifierOptions
): VoxelPatch | null {
  if (opts.mode === 'bevel' && Math.round(opts.bevelPasses) <= 1) {
    const surface = getVoxelSurfaceCache(source);
    const changed = new Map<string, string>();
    const deleted = new Set<string>();
    const masks = surface.openMask;
    const keys = surface.keys;
    for (let i = 0; i < surface.count; i++) {
      const m = masks[i];
      const openX = ((m & FACE_PX) !== 0 ? 1 : 0) + ((m & FACE_NX) !== 0 ? 1 : 0);
      const openY = ((m & FACE_PY) !== 0 ? 1 : 0) + ((m & FACE_NY) !== 0 ? 1 : 0);
      const openZ = ((m & FACE_PZ) !== 0 ? 1 : 0) + ((m & FACE_NZ) !== 0 ? 1 : 0);
      const exposedAxes = (openX === 1 ? 1 : 0) + (openY === 1 ? 1 : 0) + (openZ === 1 ? 1 : 0);
      const isThin = openX === 2 || openY === 2 || openZ === 2;
      if (!isThin && exposedAxes >= 2) {
        deleted.add(keys[i]);
      }
    }
    return { changed, deleted, deltaCount: -deleted.size };
  }

  if (opts.mode === 'roughen') {
    const surface = getVoxelSurfaceCache(source);
    const changed = new Map<string, string>();
    const deleted = new Set<string>();
    let deltaCount = 0;
    const scale = Math.max(0.25, opts.roughenScale) * 0.28;
    const strength = Math.max(0.05, Math.min(1, opts.roughenStrength));
    const seed = opts.seed || 303;
    const xs = surface.xs;
    const ys = surface.ys;
    const zs = surface.zs;
    const keys = surface.keys;
    const masks = surface.openMask;
    const carveThresh = strength * 0.48;
    const addThresh = 1 - strength * 0.45;

    for (let i = 0; i < surface.count; i++) {
      const m = masks[i];
      const x = xs[i];
      const y = ys[i];
      const z = zs[i];
      const k = keys[i];
      let openCount = 0;
      let firstDx = 0, firstDy = 0, firstDz = 0;
      if ((m & FACE_PX) !== 0) { if (openCount === 0) firstDx = 1; openCount++; }
      if ((m & FACE_NX) !== 0) { if (openCount === 0) firstDx = -1; openCount++; }
      if ((m & FACE_PY) !== 0) { if (openCount === 0) firstDy = 1; openCount++; }
      if ((m & FACE_NY) !== 0) { if (openCount === 0) firstDy = -1; openCount++; }
      if ((m & FACE_PZ) !== 0) { if (openCount === 0) firstDz = 1; openCount++; }
      if ((m & FACE_NZ) !== 0) { if (openCount === 0) firstDz = -1; openCount++; }

      const n = valueNoise3(x * scale + 5.1, y * scale + 7.3, z * scale + 2.9, seed);
      if (opts.roughenCarve && n < carveThresh && openCount < 5 && deleted.size + 1 < surface.totalCount) {
        deleted.add(k);
        deltaCount--;
      } else if (opts.roughenAdd && n > addThresh) {
        const ak = `${x + firstDx},${y + firstDy},${z + firstDz}`;
        if (source[ak] === undefined && !changed.has(ak)) {
          changed.set(ak, adjustRgbLightnessFast(hexToInt(source[k]), (n - 0.5) * 0.12));
          deltaCount++;
        }
      }
    }
    return { changed, deleted, deltaCount };
  }

  return null;
}

export function applySculptModifier(
  source: Record<string, string>,
  opts: SculptModifierOptions
): Record<string, string> {
  const fastPatch = computeSculptPatch(source, opts);
  if (fastPatch) {
    return materializeVoxelPatch(source, fastPatch);
  }
  if (!hasAnyVoxel(source)) return {};
  let curr: Record<string, string> = source;
  const xyz: [number, number, number] = [0, 0, 0];

  if (opts.mode === 'bevel') {
    const passes = Math.max(1, Math.min(6, Math.round(opts.bevelPasses)));
    for (let p = 0; p < passes; p++) {
      const next: Record<string, string> = {};
      let kept = 0;
      for (const k in curr) {
        parseVoxelKeyInto(k, xyz);
        const x = xyz[0];
        const y = xyz[1];
        const z = xyz[2];
        const hasPX = !!curr[`${x + 1},${y},${z}`];
        const hasNX = !!curr[`${x - 1},${y},${z}`];
        const hasPY = !!curr[`${x},${y + 1},${z}`];
        const hasNY = !!curr[`${x},${y - 1},${z}`];
        const hasPZ = !!curr[`${x},${y},${z + 1}`];
        const hasNZ = !!curr[`${x},${y},${z - 1}`];

        const openX = (!hasPX ? 1 : 0) + (!hasNX ? 1 : 0);
        const openY = (!hasPY ? 1 : 0) + (!hasNY ? 1 : 0);
        const openZ = (!hasPZ ? 1 : 0) + (!hasNZ ? 1 : 0);

        const exposedAxes = (openX === 1 ? 1 : 0) + (openY === 1 ? 1 : 0) + (openZ === 1 ? 1 : 0);
        const isThin = openX === 2 || openY === 2 || openZ === 2;
        if (!isThin && exposedAxes >= 2) {
          continue;
        }
        next[k] = curr[k];
        kept++;
      }
      if (kept === 0) break;
      curr = next;
    }
    return curr;
  }

  if (opts.mode === 'smooth') {
    const iters = Math.max(1, Math.min(6, Math.round(opts.smoothIterations)));
    const dirs: Array<[number, number, number]> = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];

    for (let it = 0; it < iters; it++) {
      const next: Record<string, string> = {};
      const emptyCounts = new Map<string, number>();
      let kept = 0;

      for (const k in curr) {
        parseVoxelKeyInto(k, xyz);
        const x = xyz[0];
        const y = xyz[1];
        const z = xyz[2];
        const col = curr[k];
        let solidNeighbors = 0;
        for (let d = 0; d < 6; d++) {
          const dir = dirs[d];
          const nk = `${x + dir[0]},${y + dir[1]},${z + dir[2]}`;
          if (curr[nk]) {
            solidNeighbors++;
          } else {
            const prevCount = emptyCounts.get(nk) || 0;
            const nextCount = prevCount + 1;
            emptyCounts.set(nk, nextCount);
            if (nextCount === 4) {
              // Fill concave pocket directly without storing per-empty-cell wrapper objects
              next[nk] = col;
              kept++;
            }
          }
        }
        if (solidNeighbors >= 3) {
          next[k] = col;
          kept++;
        }
      }

      if (kept === 0) break;
      curr = next;
    }
    return curr;
  }

  // Mode: 'roughen' — organic 3D noise surface carving & bump displacement
  const scale = Math.max(0.25, opts.roughenScale) * 0.28;
  const strength = Math.max(0.05, Math.min(1, opts.roughenStrength));
  const seed = opts.seed || 303;
  const next: Record<string, string> = { ...curr };
  const dirs: Array<[number, number, number]> = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];

  for (const k in curr) {
    parseVoxelKeyInto(k, xyz);
    const x = xyz[0];
    const y = xyz[1];
    const z = xyz[2];
    const col = curr[k];
    let openCount = 0;
    let firstDx = 0;
    let firstDy = 0;
    let firstDz = 0;
    for (let d = 0; d < 6; d++) {
      const dir = dirs[d];
      if (!curr[`${x + dir[0]},${y + dir[1]},${z + dir[2]}`]) {
        if (openCount === 0) {
          firstDx = dir[0];
          firstDy = dir[1];
          firstDz = dir[2];
        }
        openCount++;
      }
    }
    if (openCount === 0) continue;

    const n = valueNoise3(x * scale + 5.1, y * scale + 7.3, z * scale + 2.9, seed);
    if (opts.roughenCarve && n < strength * 0.48 && openCount < 5) {
      delete next[k];
    } else if (opts.roughenAdd && n > 1 - strength * 0.45) {
      const ak = `${x + firstDx},${y + firstDy},${z + firstDz}`;
      if (!next[ak]) {
        next[ak] = adjustHexLightness(col, (n - 0.5) * 0.08);
      }
    }
  }

  return hasAnyVoxel(next) ? next : { ...curr };
}

// ============================================================
// 5. Auto-Shader (Baked Cavity AO, Edge Highlights & Sun Shading)
// ============================================================

export function computeAutoShadePatch(
  source: Record<string, string>,
  opts: AutoShadeModifierOptions
): VoxelPatch {
  const surface = getVoxelSurfaceCache(source);
  const changed = new Map<string, string>();
  const deleted = new Set<string>();
  if (surface.count === 0) return { changed, deleted, deltaCount: 0 };

  const az = THREE.MathUtils.degToRad(opts.sunAzimuth);
  const el = THREE.MathUtils.degToRad(opts.sunElevation);
  const sunX = Math.cos(el) * Math.cos(az);
  const sunY = Math.sin(el);
  const sunZ = Math.cos(el) * Math.sin(az);
  const seed = opts.seed || 404;

  const warmRgb = 0xfff1d6;
  const coolRgb = 0x233859;
  const xs = surface.xs;
  const ys = surface.ys;
  const zs = surface.zs;
  const keys = surface.keys;
  const masks = surface.openMask;
  const aoStrength = opts.aoStrength;
  const edgeHighlight = opts.edgeHighlight;
  const sunStrength = opts.sunStrength;
  const warmTint = opts.warmTint;
  const grainStrength = opts.grainStrength;

  for (let i = 0; i < surface.count; i++) {
    const m = masks[i];
    const hasPX = (m & FACE_PX) === 0;
    const hasNX = (m & FACE_NX) === 0;
    const hasPY = (m & FACE_PY) === 0;
    const hasNY = (m & FACE_NY) === 0;
    const hasPZ = (m & FACE_PZ) === 0;
    const hasNZ = (m & FACE_NZ) === 0;

    const x = xs[i];
    const y = ys[i];
    const z = zs[i];
    const k = keys[i];

    let nx = (hasNX ? 1 : 0) - (hasPX ? 1 : 0);
    let ny = (hasNY ? 1 : 0) - (hasPY ? 1 : 0);
    let nz = (hasNZ ? 1 : 0) - (hasPZ ? 1 : 0);
    const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;

    // 26-neighbor cavity AO (only count diagonal/edge neighbors; 6 orthogonal already known from openMask!)
    let occ26 =
      (hasPX ? 1 : 0) + (hasNX ? 1 : 0) +
      (hasPY ? 1 : 0) + (hasNY ? 1 : 0) +
      (hasPZ ? 1 : 0) + (hasNZ ? 1 : 0);
    if (aoStrength > 0.01) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            const manhattan = (dx !== 0 ? 1 : 0) + (dy !== 0 ? 1 : 0) + (dz !== 0 ? 1 : 0);
            if (manhattan < 2) continue;
            if (source[`${x + dx},${y + dy},${z + dz}`] !== undefined) occ26++;
          }
        }
      }
    }
    const occRatio = occ26 / 26;
    const openFaces =
      (!hasPX ? 1 : 0) + (!hasNX ? 1 : 0) +
      (!hasPY ? 1 : 0) + (!hasNY ? 1 : 0) +
      (!hasPZ ? 1 : 0) + (!hasNZ ? 1 : 0);

    const cavityFactor = occRatio > 0.36 ? (occRatio - 0.36) / 0.64 : 0;
    const aoDelta = -cavityFactor * aoStrength * 0.48;
    const edgeFactor = openFaces >= 3 ? 1.0 : openFaces === 2 ? 0.55 : 0;
    const edgeDelta = edgeFactor * edgeHighlight * 0.28;
    const ndotl = nx * sunX + ny * sunY + nz * sunZ;
    const sunDelta = ndotl * sunStrength * 0.34;
    const grainDelta = grainStrength > 0.001 ? (hash3(x, y, z, seed) - 0.5) * grainStrength * 0.36 : 0;

    let rgb = hexToInt(source[k]);
    if (warmTint > 0.01 && sunStrength > 0.01) {
      if (ndotl > 0.1) rgb = lerpRgbInt(rgb, warmRgb, ndotl * warmTint * sunStrength * 0.28);
      else if (ndotl < -0.1) rgb = lerpRgbInt(rgb, coolRgb, -ndotl * warmTint * sunStrength * 0.32);
    }

    changed.set(k, adjustRgbLightnessFast(rgb, aoDelta + edgeDelta + sunDelta + grainDelta));
  }

  return { changed, deleted, deltaCount: 0 };
}

export function applyAutoShadeModifier(
  source: Record<string, string>,
  opts: AutoShadeModifierOptions
): Record<string, string> {
  return materializeVoxelPatch(source, computeAutoShadePatch(source, opts));
}

// ============================================================
// 6. Array, Radial Clone & Organic Scatter Modifier
// ============================================================

function rotateVoxelsYaw90(
  voxels: Record<string, string>,
  quarterTurns: number,
  cx: number,
  cz: number
): Record<string, string> {
  const turns = posMod(quarterTurns, 4);
  if (turns === 0) return { ...voxels };
  const res: Record<string, string> = {};
  for (const k in voxels) {
    const [x, y, z] = parseVoxelKey(k);
    const dx = x - cx;
    const dz = z - cz;
    let rx = dx;
    let rz = dz;
    if (turns === 1) {
      rx = -dz;
      rz = dx;
    } else if (turns === 2) {
      rx = -dx;
      rz = -dz;
    } else if (turns === 3) {
      rx = dz;
      rz = -dx;
    }
    res[voxelKey(Math.round(cx + rx), y, Math.round(cz + rz))] = voxels[k];
  }
  return res;
}

export interface ArrayModifierResult {
  mergedVoxels: Record<string, string>;
  placements: Array<{
    dx: number;
    dy: number;
    dz: number;
    yawTurns: number;
  }>;
}

export function computeArrayModifier(
  source: Record<string, string>,
  opts: ArrayModifierOptions
): ArrayModifierResult {
  const bounds = getShapeBounds(source);
  const [sw, sh, sd] = bounds.size;
  const cx = (bounds.min[0] + bounds.max[0]) * 0.5;
  const cz = (bounds.min[2] + bounds.max[2]) * 0.5;
  const placements: Array<{ dx: number; dy: number; dz: number; yawTurns: number }> = [];

  if (opts.mode === 'grid') {
    const nx = Math.max(1, Math.round(opts.countX));
    const ny = Math.max(1, Math.round(opts.countY));
    const nz = Math.max(1, Math.round(opts.countZ));
    const stepX = sw + Math.round(opts.spacingX);
    const stepY = sh + Math.round(opts.spacingY);
    const stepZ = sd + Math.round(opts.spacingZ);

    for (let ix = 0; ix < nx; ix++) {
      for (let iy = 0; iy < ny; iy++) {
        for (let iz = 0; iz < nz; iz++) {
          placements.push({
            dx: ix * stepX,
            dy: iy * stepY,
            dz: iz * stepZ,
            yawTurns: 0,
          });
        }
      }
    }
  } else if (opts.mode === 'radial') {
    const count = Math.max(1, Math.round(opts.radialCount));
    const radius = Math.max(0, opts.radialRadius);
    const arcRad = THREE.MathUtils.degToRad(Math.max(1, opts.radialArc));
    const denom = opts.radialArc >= 359 ? count : Math.max(1, count - 1);

    for (let i = 0; i < count; i++) {
      const a = (i / denom) * arcRad;
      const dx = Math.round(Math.cos(a) * radius);
      const dz = Math.round(Math.sin(a) * radius);
      const dy = Math.round(i * opts.radialRise);
      const yawTurns = opts.radialRotate90 ? Math.round((a / (Math.PI * 0.5))) : 0;
      placements.push({ dx, dy, dz, yawTurns });
    }
  } else {
    // Organic scatter around origin
    const count = Math.max(1, Math.round(opts.scatterCount));
    const rad = Math.max(2, opts.scatterRadius);
    const rng = makeRng(opts.scatterSeed || 505);
    placements.push({ dx: 0, dy: 0, dz: 0, yawTurns: 0 });
    for (let i = 1; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * rad;
      placements.push({
        dx: Math.round(Math.cos(a) * r),
        dy: 0,
        dz: Math.round(Math.sin(a) * r),
        yawTurns: opts.scatterRandomYaw ? Math.floor(rng() * 4) : 0,
      });
    }
  }

  // Cap merged preview safety only if extreme (> 400 instances in one call)
  const mergedVoxels: Record<string, string> = {};
  const rotCache = new Map<number, Record<string, string>>();
  const getRotated = (turns: number) => {
    const t = posMod(turns, 4);
    let cached = rotCache.get(t);
    if (!cached) {
      cached = rotateVoxelsYaw90(source, t, cx, cz);
      rotCache.set(t, cached);
    }
    return cached;
  };

  for (const p of placements) {
    const vox = getRotated(p.yawTurns);
    for (const k in vox) {
      const [x, y, z] = parseVoxelKey(k);
      mergedVoxels[voxelKey(x + p.dx, y + p.dy, z + p.dz)] = vox[k];
    }
  }

  return { mergedVoxels, placements };
}

export function buildClonedArrayShapes(
  baseShape: VoxelShape,
  opts: ArrayModifierOptions
): VoxelShape[] {
  const { placements } = computeArrayModifier(baseShape.voxels, opts);
  const bounds = getShapeBounds(baseShape.voxels);
  const cx = (bounds.min[0] + bounds.max[0]) * 0.5;
  const cz = (bounds.min[2] + bounds.max[2]) * 0.5;

  return placements.map((p, idx) => {
    const rotated = rotateVoxelsYaw90(baseShape.voxels, p.yawTurns, cx, cz);
    const rb = getShapeBounds(rotated);
    return {
      ...baseShape,
      id: idx === 0 ? baseShape.id : generateId('shape'),
      name: idx === 0 ? baseShape.name : `${baseShape.name} ${idx + 1}`,
      position: [
        baseShape.position[0] + p.dx,
        baseShape.position[1] + p.dy,
        baseShape.position[2] + p.dz,
      ],
      pivot: integerPivotForBounds(rb, 'bottom'),
      voxels: rotated,
      generator: undefined,
      generatorPainted: false,
    };
  });
}

// ============================================================
// 7. Boolean CSG Modifier (Subtract, Union, Intersect)
// ============================================================

export const DEFAULT_BOOLEAN_OPTIONS: BooleanModifierOptions = {
  targetShapeId: '',
  operation: 'subtract',
  offsetX: 0,
  offsetY: 0,
  offsetZ: 0,
  keepTargetColor: true,
};

export function applyBooleanModifier(
  baseShape: VoxelShape,
  targetShape: VoxelShape | null,
  opts: BooleanModifierOptions
): Record<string, string> {
  if (!targetShape) return { ...baseShape.voxels };

  // Compute shift that maps targetShape local coords into baseShape local coords
  const shiftX = Math.round(
    targetShape.position[0] - targetShape.pivot[0] - (baseShape.position[0] - baseShape.pivot[0]) + opts.offsetX
  );
  const shiftY = Math.round(
    targetShape.position[1] - targetShape.pivot[1] - (baseShape.position[1] - baseShape.pivot[1]) + opts.offsetY
  );
  const shiftZ = Math.round(
    targetShape.position[2] - targetShape.pivot[2] - (baseShape.position[2] - baseShape.pivot[2]) + opts.offsetZ
  );

  const targetLocal: Record<string, string> = {};
  for (const k in targetShape.voxels) {
    const [x, y, z] = parseVoxelKey(k);
    targetLocal[voxelKey(x + shiftX, y + shiftY, z + shiftZ)] = targetShape.voxels[k];
  }

  const out: Record<string, string> = {};

  if (opts.operation === 'subtract') {
    for (const k in baseShape.voxels) {
      if (!targetLocal[k]) {
        out[k] = baseShape.voxels[k];
      }
    }
    return Object.keys(out).length > 0 ? out : { ...baseShape.voxels };
  }

  if (opts.operation === 'intersect') {
    for (const k in baseShape.voxels) {
      if (targetLocal[k]) {
        out[k] = opts.keepTargetColor ? targetLocal[k] : baseShape.voxels[k];
      }
    }
    return out;
  }

  // Union
  for (const k in baseShape.voxels) {
    out[k] = baseShape.voxels[k];
  }
  const fallbackColor = Object.values(baseShape.voxels)[0] || '#94a3b8';
  for (const k in targetLocal) {
    out[k] = opts.keepTargetColor ? targetLocal[k] : out[k] || fallbackColor;
  }
  return out;
}

// ============================================================
// 8. Hollow Out, Auto-Trim Buried Interior & Planar Cut Modifier
// ============================================================

export const DEFAULT_HOLLOW_OPTIONS: HollowModifierOptions = {
  mode: 'trim_interior',
  thickness: 2,
  cutAxis: 'y',
  cutRatio: 0.5,
  cutKeepSide: 'below',
};

export function applyHollowModifier(
  source: Record<string, string>,
  opts: HollowModifierOptions
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!hasAnyVoxel(source)) return out;
  const xyz: [number, number, number] = [0, 0, 0];

  if (opts.mode === 'slice_cut') {
    const bounds = getShapeBounds(source);
    const axisIdx = opts.cutAxis === 'x' ? 0 : opts.cutAxis === 'y' ? 1 : 2;
    const minC = bounds.min[axisIdx];
    const maxC = bounds.max[axisIdx];
    const cutVal = Math.round(minC + (maxC - minC) * opts.cutRatio);

    for (const k in source) {
      parseVoxelKeyInto(k, xyz);
      const val = xyz[axisIdx];
      const keep = opts.cutKeepSide === 'below' ? val <= cutVal : val >= cutVal;
      if (keep) out[k] = source[k];
    }
    return hasAnyVoxel(out) ? out : { ...source };
  }

  if (opts.mode === 'trim_interior') {
    for (const k in source) {
      parseVoxelKeyInto(k, xyz);
      const x = xyz[0];
      const y = xyz[1];
      const z = xyz[2];
      const buried =
        !!source[`${x + 1},${y},${z}`] &&
        !!source[`${x - 1},${y},${z}`] &&
        !!source[`${x},${y + 1},${z}`] &&
        !!source[`${x},${y - 1},${z}`] &&
        !!source[`${x},${y},${z + 1}`] &&
        !!source[`${x},${y},${z - 1}`];
      if (!buried) {
        out[k] = source[k];
      }
    }
    return out;
  }

  // Shell mode: fast BFS wave expanding inward from exposed surface (O(surface * thickness) instead of O(N * thick^3))
  const thick = Math.max(1, Math.min(8, Math.round(opts.thickness)));
  let frontier: string[] = [];

  for (const k in source) {
    parseVoxelKeyInto(k, xyz);
    const x = xyz[0];
    const y = xyz[1];
    const z = xyz[2];
    const exposed =
      !source[`${x + 1},${y},${z}`] ||
      !source[`${x - 1},${y},${z}`] ||
      !source[`${x},${y + 1},${z}`] ||
      !source[`${x},${y - 1},${z}`] ||
      !source[`${x},${y},${z + 1}`] ||
      !source[`${x},${y},${z - 1}`];
    if (exposed) {
      out[k] = source[k];
      frontier.push(k);
    }
  }

  for (let layer = 1; layer < thick && frontier.length > 0; layer++) {
    const nextFrontier: string[] = [];
    for (let i = 0; i < frontier.length; i++) {
      parseVoxelKeyInto(frontier[i], xyz);
      const x = xyz[0];
      const y = xyz[1];
      const z = xyz[2];
      let nk = `${x + 1},${y},${z}`;
      if (source[nk] && out[nk] === undefined) { out[nk] = source[nk]; nextFrontier.push(nk); }
      nk = `${x - 1},${y},${z}`;
      if (source[nk] && out[nk] === undefined) { out[nk] = source[nk]; nextFrontier.push(nk); }
      nk = `${x},${y + 1},${z}`;
      if (source[nk] && out[nk] === undefined) { out[nk] = source[nk]; nextFrontier.push(nk); }
      nk = `${x},${y - 1},${z}`;
      if (source[nk] && out[nk] === undefined) { out[nk] = source[nk]; nextFrontier.push(nk); }
      nk = `${x},${y},${z + 1}`;
      if (source[nk] && out[nk] === undefined) { out[nk] = source[nk]; nextFrontier.push(nk); }
      nk = `${x},${y},${z - 1}`;
      if (source[nk] && out[nk] === undefined) { out[nk] = source[nk]; nextFrontier.push(nk); }
    }
    frontier = nextFrontier;
  }

  return out;
}

// ============================================================
// Region-Box Masking Helper (apply modifiers to just a sub-box!)
// ============================================================

export function blendWithRegionMask(
  original: Record<string, string>,
  modified: Record<string, string>,
  region: VoxelRegionSelection | undefined
): Record<string, string> {
  if (!region || !region.enabled) return modified;
  const x0 = Math.min(region.minX, region.maxX);
  const x1 = Math.max(region.minX, region.maxX);
  const y0 = Math.min(region.minY, region.maxY);
  const y1 = Math.max(region.minY, region.maxY);
  const z0 = Math.min(region.minZ, region.maxZ);
  const z1 = Math.max(region.minZ, region.maxZ);

  const xyz: [number, number, number] = [0, 0, 0];
  const inBox = (k: string) => {
    parseVoxelKeyInto(k, xyz);
    return (
      xyz[0] >= x0 && xyz[0] <= x1 &&
      xyz[1] >= y0 && xyz[1] <= y1 &&
      xyz[2] >= z0 && xyz[2] <= z1
    );
  };

  const out: Record<string, string> = {};
  for (const k in original) {
    if (!inBox(k)) out[k] = original[k];
  }
  for (const k in modified) {
    if (inBox(k)) out[k] = modified[k];
  }
  return out;
}

