import * as THREE from 'three';
import {
  BridgeGeneratorOptions,
  BridgeStyle,
  BuildingGeneratorOptions,
  BuildingStyle,
  ConduitGeneratorOptions,
  ConduitKind,
  NatureGeneratorOptions,
  NatureKind,
  ShapeGeneratorParams,
  SpiralStairsGeneratorOptions,
  TerrainGeneratorOptions,
  TerrainMode,
} from '../types/voxel';

// ============================================================
// Shared Deterministic Noise & Color Helpers
// ============================================================

function hash3(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1597334677) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function hash2(x: number, z: number, seed: number): number {
  return hash3(x, 0, z, seed);
}

function valueNoise2(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const n00 = hash2(ix, iz, seed);
  const n10 = hash2(ix + 1, iz, seed);
  const n01 = hash2(ix, iz + 1, seed);
  const n11 = hash2(ix + 1, iz + 1, seed);
  const a = n00 + (n10 - n00) * ux;
  const b = n01 + (n11 - n01) * ux;
  return a + (b - a) * uz;
}

function fbm2(x: number, z: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2(x * freq, z * freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return sum / norm;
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

const _cA = new THREE.Color();
const _cB = new THREE.Color();

function lerpHex(hexA: string, hexB: string, t: number): string {
  _cA.set(hexA);
  _cB.set(hexB);
  _cA.lerp(_cB, Math.max(0, Math.min(1, t)));
  return '#' + _cA.getHexString();
}

function jitterHex(hex: string, amount: number, rnd: number): string {
  if (amount <= 0.001) return hex;
  _cA.set(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  _cA.getHSL(hsl);
  const delta = (rnd - 0.5) * 2 * amount * 0.16;
  _cA.setHSL(
    (hsl.h + delta * 0.12 + 1) % 1,
    Math.max(0, Math.min(1, hsl.s + delta * 0.25)),
    Math.max(0.04, Math.min(0.97, hsl.l + delta))
  );
  return '#' + _cA.getHexString();
}

function stampSphere(
  voxels: Record<string, string>,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  color: string,
  overwrite = true
) {
  const r = Math.max(0.45, radius);
  const r2 = r * r;
  const x0 = Math.floor(cx - r);
  const x1 = Math.ceil(cx + r);
  const y0 = Math.floor(cy - r);
  const y1 = Math.ceil(cy + r);
  const z0 = Math.floor(cz - r);
  const z1 = Math.ceil(cz + r);
  for (let x = x0; x <= x1; x++) {
    const dx = x - cx;
    const dx2 = dx * dx;
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const dxy2 = dx2 + dy * dy;
      if (dxy2 > r2) continue;
      for (let z = z0; z <= z1; z++) {
        const dz = z - cz;
        if (dxy2 + dz * dz <= r2) {
          const k = `${x},${y},${z}`;
          if (overwrite || !voxels[k]) {
            voxels[k] = color;
          }
        }
      }
    }
  }
}

function stampSegment(
  voxels: Record<string, string>,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  rStart: number,
  rEnd: number,
  colorStart: string,
  colorEnd: string = colorStart
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const steps = Math.max(1, Math.ceil(len * 1.6));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = x0 + dx * t;
    const py = y0 + dy * t;
    const pz = z0 + dz * t;
    const r = rStart + (rEnd - rStart) * t;
    const col = colorStart === colorEnd ? colorStart : lerpHex(colorStart, colorEnd, t);
    if (r <= 0.65) {
      voxels[`${Math.round(px)},${Math.round(py)},${Math.round(pz)}`] = col;
    } else {
      stampSphere(voxels, px, py, pz, r, col, true);
    }
  }
}

// ============================================================
// 1. Terrain & Floating Island Generator
// ============================================================

export const TERRAIN_PRESETS: Record<
  TerrainMode,
  { label: string; defaultSize: [number, number, number]; options: TerrainGeneratorOptions }
> = {
  island: {
    label: 'Floating Island',
    defaultSize: [24, 18, 24],
    options: {
      mode: 'island',
      noiseScale: 1.7,
      steepness: 0.75,
      terracing: 0,
      undersideTaper: 0.95,
      waterLevel: 0,
      topColor: '#569c46',
      subsoilColor: '#7a573d',
      stoneColor: '#697280',
      waterColor: '#3b9be0',
      colorVariation: 0.3,
    },
  },
  hills: {
    label: 'Rolling Hills',
    defaultSize: [26, 14, 26],
    options: {
      mode: 'hills',
      noiseScale: 1.5,
      steepness: 0.9,
      terracing: 0,
      undersideTaper: 0.8,
      waterLevel: 0.22,
      topColor: '#5ca34b',
      subsoilColor: '#7d5b42',
      stoneColor: '#6e7682',
      waterColor: '#3693d9',
      colorVariation: 0.28,
    },
  },
  mesa: {
    label: 'Mesa Canyon',
    defaultSize: [26, 16, 26],
    options: {
      mode: 'mesa',
      noiseScale: 1.6,
      steepness: 1.15,
      terracing: 5,
      undersideTaper: 0.8,
      waterLevel: 0.14,
      topColor: '#c96f40',
      subsoilColor: '#a84f34',
      stoneColor: '#874838',
      waterColor: '#3689b8',
      colorVariation: 0.25,
    },
  },
  crater: {
    label: 'Volcanic Crater',
    defaultSize: [24, 14, 24],
    options: {
      mode: 'crater',
      noiseScale: 1.8,
      steepness: 1.1,
      terracing: 0,
      undersideTaper: 0.9,
      waterLevel: 0.32,
      topColor: '#5b5861',
      subsoilColor: '#45424a',
      stoneColor: '#333138',
      waterColor: '#f26422',
      colorVariation: 0.26,
    },
  },
  peaks: {
    label: 'Alpine Peaks',
    defaultSize: [26, 20, 26],
    options: {
      mode: 'peaks',
      noiseScale: 2.1,
      steepness: 1.35,
      terracing: 0,
      undersideTaper: 0.9,
      waterLevel: 0.12,
      topColor: '#ebf2fa',
      subsoilColor: '#6f7987',
      stoneColor: '#4f5763',
      waterColor: '#347ec2',
      colorVariation: 0.22,
    },
  },
};

export function generateTerrainVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const opts: TerrainGeneratorOptions = params.terrain || TERRAIN_PRESETS.island.options;
  const W = Math.max(2, Math.round(params.width));
  const H = Math.max(2, Math.round(params.height));
  const D = Math.max(2, Math.round(params.depth));
  const seed = params.seed || 42;
  const voxels: Record<string, string> = {};

  const cx = (W - 1) * 0.5;
  const cz = (D - 1) * 0.5;
  const rx = Math.max(1, W * 0.5);
  const rz = Math.max(1, D * 0.5);
  const scale = Math.max(0.25, opts.noiseScale);
  const steep = Math.max(0.1, opts.steepness);
  const waterY = opts.waterLevel > 0.01 ? Math.floor(opts.waterLevel * (H - 1)) : -1;

  for (let x = 0; x < W; x++) {
    const nx = (x - cx) / rx; // -1..1
    for (let z = 0; z < D; z++) {
      const nz = (z - cz) / rz;
      const radial = Math.sqrt(nx * nx + nz * nz);
      const n = fbm2((x / Math.max(4, W)) * scale * 2.2 + 3.1, (z / Math.max(4, D)) * scale * 2.2 + 7.4, seed, 3);
      const detail = valueNoise2(x * 0.28 + 11, z * 0.28 + 19, seed + 303);

      let yMin = 0;
      let yMax = 0;

      if (opts.mode === 'island') {
        const edgeJitter = (detail - 0.5) * 0.26 + (n - 0.5) * 0.22;
        const rEff = radial + edgeJitter;
        if (rEff > 0.98) continue;

        const deckBase = Math.floor(H * 0.58);
        const topRelief = Math.round((n - 0.35) * H * 0.36 * steep * Math.max(0, 1 - rEff * 0.65));
        yMax = Math.min(H - 1, Math.max(deckBase, deckBase + topRelief));

        // Tapered rocky underside cone with stalactite noise
        const coneFalloff = Math.pow(Math.max(0, 1 - rEff), 0.72 * Math.max(0.3, opts.undersideTaper));
        const underNoise = 0.65 + 0.55 * valueNoise2(x * 0.25 + 5, z * 0.25 + 9, seed + 701);
        const depthBelow = Math.max(1, Math.round(deckBase * coneFalloff * underNoise));
        yMin = Math.max(0, deckBase - depthBelow);
      } else {
        let hNorm = n;
        if (opts.mode === 'crater') {
          // Ring peak around radial ~0.62, dipped bowl inside
          const rim = Math.exp(-Math.pow((radial - 0.6) / 0.22, 2)) * 0.72;
          const bowl = Math.max(0, 1 - radial / 0.52) * -0.42;
          const outer = Math.max(0, radial - 0.65) * -0.45;
          hNorm = 0.42 + rim + bowl + outer + (n - 0.5) * 0.32 * steep;
        } else if (opts.mode === 'peaks') {
          const ridge = 1 - Math.abs(n * 2 - 1);
          const falloff = Math.max(0.15, 1 - radial * 0.55);
          hNorm = Math.pow(ridge, 1.45) * steep * falloff + detail * 0.14;
        } else if (opts.mode === 'mesa') {
          hNorm = 0.18 + n * 0.82 * steep;
        } else {
          // hills
          hNorm = 0.15 + n * 0.78 * steep;
        }

        hNorm = Math.max(0.05, Math.min(1, hNorm));
        if (opts.terracing >= 2) {
          const steps = Math.round(opts.terracing);
          hNorm = Math.round(hNorm * steps) / steps;
        }
        yMax = Math.max(0, Math.min(H - 1, Math.round(hNorm * (H - 1))));
      }

      const subsoilDepth = Math.max(1, Math.round(H * 0.16));

      for (let y = yMin; y <= yMax; y++) {
        const rnd = hash3(x, y, z, seed + 99);
        const fromTop = yMax - y;
        let baseCol: string;

        if (opts.mode === 'peaks') {
          const elevRatio = H > 1 ? y / (H - 1) : 1;
          if (elevRatio > 0.72 - (detail - 0.5) * 0.12 && fromTop <= 1) {
            baseCol = opts.topColor;
          } else if (elevRatio > 0.42) {
            baseCol = opts.subsoilColor;
          } else {
            baseCol = opts.stoneColor;
          }
        } else if (opts.mode === 'mesa') {
          const band = Math.floor((y + detail * 1.4) / Math.max(1, Math.round(H / 6))) % 3;
          baseCol = band === 0 ? opts.topColor : band === 1 ? opts.subsoilColor : opts.stoneColor;
        } else {
          if (fromTop === 0 && (waterY < 0 || y >= waterY)) {
            baseCol = opts.topColor;
          } else if (fromTop <= subsoilDepth) {
            baseCol = opts.subsoilColor;
          } else {
            baseCol = opts.stoneColor;
          }
        }

        voxels[`${x},${y},${z}`] = jitterHex(baseCol, opts.colorVariation, rnd);
      }

      // Optional water/lava plane filling open basins
      if (waterY >= 0 && opts.mode !== 'island' && yMax < waterY) {
        for (let y = yMax + 1; y <= waterY; y++) {
          const depthTint = y === waterY ? 0.15 : 0;
          const col = jitterHex(opts.waterColor, opts.colorVariation * 0.45, hash3(x, y, z, seed + 511));
          voxels[`${x},${y},${z}`] = depthTint > 0 ? lerpHex(col, '#ffffff', 0.12) : col;
        }
      }
    }
  }

  return voxels;
}

// ============================================================
// 2. Building / Cottage / Tower Generator
// ============================================================

export const BUILDING_PRESETS: Record<
  BuildingStyle,
  { label: string; defaultSize: [number, number, number]; options: BuildingGeneratorOptions }
> = {
  cottage: {
    label: 'Cottage',
    defaultSize: [14, 16, 12],
    options: {
      style: 'cottage',
      floors: 2,
      roofHeightRatio: 0.36,
      roofOverhang: 1,
      windowMode: 'lit',
      windowSpacing: 4,
      addDoor: true,
      addChimney: true,
      wallColor: '#ded5c5',
      roofColor: '#9c4338',
      trimColor: '#5c4132',
      windowColor: '#ffd978',
    },
  },
  manor: {
    label: 'Manor',
    defaultSize: [18, 18, 14],
    options: {
      style: 'manor',
      floors: 2,
      roofHeightRatio: 0.32,
      roofOverhang: 1,
      windowMode: 'lit',
      windowSpacing: 4,
      addDoor: true,
      addChimney: true,
      wallColor: '#cfd3d8',
      roofColor: '#3f5169',
      trimColor: '#4e5561',
      windowColor: '#ffe08a',
    },
  },
  pagoda: {
    label: 'Pagoda',
    defaultSize: [16, 24, 16],
    options: {
      style: 'pagoda',
      floors: 3,
      roofHeightRatio: 0.26,
      roofOverhang: 2,
      windowMode: 'lit',
      windowSpacing: 4,
      addDoor: true,
      addChimney: false,
      wallColor: '#e8dfd1',
      roofColor: '#2d4f52',
      trimColor: '#a6332e',
      windowColor: '#ffcb6b',
    },
  },
  tower: {
    label: 'Castle Tower',
    defaultSize: [12, 24, 12],
    options: {
      style: 'tower',
      floors: 3,
      roofHeightRatio: 0.16,
      roofOverhang: 1,
      windowMode: 'dark',
      windowSpacing: 5,
      addDoor: true,
      addChimney: false,
      wallColor: '#8d949e',
      roofColor: '#5e6673',
      trimColor: '#525963',
      windowColor: '#252a33',
    },
  },
  modern: {
    label: 'Modern Villa',
    defaultSize: [18, 14, 14],
    options: {
      style: 'modern',
      floors: 2,
      roofHeightRatio: 0.12,
      roofOverhang: 2,
      windowMode: 'lit',
      windowSpacing: 3,
      addDoor: true,
      addChimney: false,
      wallColor: '#e9ecf0',
      roofColor: '#343a45',
      trimColor: '#485261',
      windowColor: '#8cd3ff',
    },
  },
};

export function generateBuildingVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const opts: BuildingGeneratorOptions = params.building || BUILDING_PRESETS.cottage.options;
  const W = Math.max(6, Math.round(params.width));
  const H = Math.max(6, Math.round(params.height));
  const D = Math.max(6, Math.round(params.depth));
  const seed = params.seed || 42;
  const voxels: Record<string, string> = {};

  const overhang = Math.max(0, Math.min(4, Math.round(opts.roofOverhang)));
  const insetX = Math.min(Math.floor((W - 4) / 2), overhang);
  const insetZ = Math.min(Math.floor((D - 4) / 2), overhang);

  const bx0 = insetX;
  const bx1 = W - 1 - insetX;
  const bz0 = insetZ;
  const bz1 = D - 1 - insetZ;
  const bw = bx1 - bx0 + 1;
  const bd = bz1 - bz0 + 1;

  const roofH = Math.max(2, Math.min(H - 4, Math.round(H * opts.roofHeightRatio)));
  const wallH = Math.max(4, H - roofH);
  const floors = Math.max(1, Math.round(opts.floors));
  const floorH = Math.max(3, Math.floor(wallH / floors));

  const setV = (x: number, y: number, z: number, col: string) => {
    voxels[`${Math.round(x)},${Math.round(y)},${Math.round(z)}`] = col;
  };

  if (opts.style === 'pagoda') {
    const tierH = Math.max(4, Math.floor((H - 2) / floors));
    for (let f = 0; f < floors; f++) {
      const shrink = f;
      const tx0 = Math.min(Math.floor(W / 2) - 2, bx0 + shrink);
      const tx1 = Math.max(Math.floor(W / 2) + 1, bx1 - shrink);
      const tz0 = Math.min(Math.floor(D / 2) - 2, bz0 + shrink);
      const tz1 = Math.max(Math.floor(D / 2) + 1, bz1 - shrink);
      const yBase = f * tierH;
      const yTop = f === floors - 1 ? H - 3 : yBase + tierH - 1;
      const wallTop = Math.max(yBase + 2, yTop - 2);

      // Walls & corner red trim pillars
      for (let y = yBase; y <= wallTop; y++) {
        for (let x = tx0; x <= tx1; x++) {
          for (let z = tz0; z <= tz1; z++) {
            const onWall = x === tx0 || x === tx1 || z === tz0 || z === tz1;
            const onFloor = y === yBase;
            if (!onWall && !onFloor) continue;
            const isCorner = (x === tx0 || x === tx1) && (z === tz0 || z === tz1);
            setV(x, y, z, isCorner || y === yBase ? opts.trimColor : opts.wallColor);
          }
        }
      }

      // Windows on each pagoda tier
      const wy = yBase + Math.max(1, Math.floor((wallTop - yBase) * 0.5));
      const midX = Math.floor((tx0 + tx1) / 2);
      const midZ = Math.floor((tz0 + tz1) / 2);
      if (opts.windowMode !== 'open') {
        const wCol = opts.windowMode === 'lit' ? opts.windowColor : '#252a33';
        setV(midX, wy, tz1, wCol);
        setV(midX, wy, tz0, wCol);
        setV(tx0, wy, midZ, wCol);
        setV(tx1, wy, midZ, wCol);
      } else {
        delete voxels[`${midX},${wy},${tz1}`];
        delete voxels[`${midX},${wy},${tz0}`];
        delete voxels[`${tx0},${wy},${midZ}`];
        delete voxels[`${tx1},${wy},${midZ}`];
      }

      // Upturned sweeping eaves for this tier
      const eaveLayers = f === floors - 1 ? 3 : 2;
      for (let el = 0; el < eaveLayers; el++) {
        const ey = wallTop + 1 + el;
        const pad = Math.max(0, overhang - el);
        const rx0 = Math.max(0, tx0 - pad);
        const rx1 = Math.min(W - 1, tx1 + pad);
        const rz0 = Math.max(0, tz0 - pad);
        const rz1 = Math.min(D - 1, tz1 + pad);
        for (let x = rx0; x <= rx1; x++) {
          for (let z = rz0; z <= rz1; z++) {
            const isOuterCorner = (x === rx0 || x === rx1) && (z === rz0 || z === rz1);
            const yLift = el === 0 && isOuterCorner ? 1 : 0;
            setV(x, ey + yLift, z, isOuterCorner ? opts.trimColor : opts.roofColor);
          }
        }
      }
    }
    // Spire finial on top
    const spireX = Math.floor(W / 2);
    const spireZ = Math.floor(D / 2);
    for (let sy = H - 3; sy < H; sy++) {
      setV(spireX, sy, spireZ, opts.trimColor);
    }
  } else {
    // Standard foundation + walls for Cottage, Manor, Tower, Modern
    for (let y = 0; y < wallH; y++) {
      const isFoundation = y === 0;
      const isBand = y > 0 && y % floorH === 0;
      for (let x = bx0; x <= bx1; x++) {
        for (let z = bz0; z <= bz1; z++) {
          const onWall = x === bx0 || x === bx1 || z === bz0 || z === bz1;
          const isFloor = y === 0 || y === wallH - 1;
          if (!onWall && !isFloor) continue;
          const isCorner = (x === bx0 || x === bx1) && (z === bz0 || z === bz1);
          const col =
            isFoundation || isCorner || isBand
              ? opts.trimColor
              : jitterHex(opts.wallColor, 0.14, hash3(x, y, z, seed));
          setV(x, y, z, col);
        }
      }
    }

    // Windows across walls & floors
    const step = Math.max(2, Math.round(opts.windowSpacing));
    const winW = opts.style === 'modern' ? Math.max(2, step - 1) : 2;
    const winH = Math.min(2, Math.max(1, floorH - 2));
    const winCol = opts.windowMode === 'lit' ? opts.windowColor : '#242933';

    for (let f = 0; f < floors; f++) {
      const wy0 = f * floorH + 2;
      if (wy0 + winH > wallH - 1) continue;

      // Front (+Z) and Back (-Z)
      for (let x = bx0 + 2; x <= bx1 - 2 - (winW - 1); x += step) {
        for (const zWall of [bz0, bz1]) {
          // Leave room for centered doorway on front ground floor
          if (opts.addDoor && f === 0 && zWall === bz1 && Math.abs(x + winW * 0.5 - (bx0 + bw * 0.5)) < 2.5) {
            continue;
          }
          for (let dx = 0; dx < winW; dx++) {
            for (let dy = 0; dy < winH; dy++) {
              if (opts.windowMode === 'open') {
                delete voxels[`${x + dx},${wy0 + dy},${zWall}`];
              } else {
                setV(x + dx, wy0 + dy, zWall, winCol);
              }
            }
          }
          // Window sill
          if (opts.style !== 'modern') {
            for (let dx = 0; dx < winW; dx++) {
              setV(x + dx, wy0 - 1, zWall, opts.trimColor);
            }
          }
        }
      }

      // Left (-X) and Right (+X)
      for (let z = bz0 + 2; z <= bz1 - 2 - (winW - 1); z += step) {
        for (const xWall of [bx0, bx1]) {
          for (let dz = 0; dz < winW; dz++) {
            for (let dy = 0; dy < winH; dy++) {
              if (opts.windowMode === 'open') {
                delete voxels[`${xWall},${wy0 + dy},${z + dz}`];
              } else {
                setV(xWall, wy0 + dy, z + dz, winCol);
              }
            }
          }
        }
      }
    }

    // Roof styles
    if (opts.style === 'cottage') {
      // Gable pitched roof along X axis
      const halfD = (D - 1) * 0.5;
      for (let y = 0; y < roofH; y++) {
        const t = roofH > 1 ? y / (roofH - 1) : 1;
        const inset = Math.round(t * halfD * 0.92);
        const rz0 = inset;
        const rz1 = D - 1 - inset;
        if (rz0 > rz1) break;
        for (let x = 0; x < W; x++) {
          const isEdgeX = x === 0 || x === W - 1;
          for (let z = rz0; z <= rz1; z++) {
            const isRoofShell = z === rz0 || z === rz1 || y === roofH - 1 || isEdgeX;
            if (!isRoofShell) continue;
            const isGableFill = isEdgeX && z > rz0 && z < rz1 && x >= bx0 && x <= bx1;
            const col = isGableFill
              ? opts.wallColor
              : isEdgeX
              ? opts.trimColor
              : jitterHex(opts.roofColor, 0.16, hash3(x, y, z, seed + 17));
            if (isEdgeX && !isGableFill && (z === rz0 || z === rz1 || y === roofH - 1)) {
              setV(x, wallH + y, z, opts.trimColor);
            } else if (!isEdgeX || isGableFill) {
              setV(x, wallH + y, z, col);
            }
          }
        }
        // Fill gable wall triangles cleanly at bx0 & bx1
        for (let z = Math.max(bz0, rz0 + 1); z <= Math.min(bz1, rz1 - 1); z++) {
          setV(bx0, wallH + y, z, opts.wallColor);
          setV(bx1, wallH + y, z, opts.wallColor);
        }
      }
    } else if (opts.style === 'manor') {
      // Hip roof tapering on all 4 sides
      for (let y = 0; y < roofH; y++) {
        const t = roofH > 1 ? y / (roofH - 1) : 1;
        const ix = Math.round(t * Math.min(W, D) * 0.44);
        const iz = Math.round(t * Math.min(W, D) * 0.44);
        const rx0 = ix;
        const rx1 = W - 1 - ix;
        const rz0 = iz;
        const rz1 = D - 1 - iz;
        if (rx0 > rx1 || rz0 > rz1) break;
        for (let x = rx0; x <= rx1; x++) {
          for (let z = rz0; z <= rz1; z++) {
            if (x === rx0 || x === rx1 || z === rz0 || z === rz1 || y === roofH - 1) {
              setV(x, wallH + y, z, jitterHex(opts.roofColor, 0.16, hash3(x, y, z, seed + 23)));
            }
          }
        }
      }
    } else if (opts.style === 'tower') {
      // Overhanging battlement deck + merlons
      const deckY = wallH;
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          setV(x, deckY, z, opts.roofColor);
        }
      }
      const crenelH = Math.max(1, Math.min(3, roofH - 1));
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          const onRim = x === 0 || x === W - 1 || z === 0 || z === D - 1;
          if (!onRim) continue;
          const isCorner = (x === 0 || x === W - 1) && (z === 0 || z === D - 1);
          const pos = x === 0 || x === W - 1 ? z : x;
          const isMerlon = isCorner || pos % 2 === 0;
          for (let dy = 1; dy <= (isMerlon ? crenelH : Math.max(0, crenelH - 1)); dy++) {
            setV(x, deckY + dy, z, isCorner ? opts.trimColor : opts.wallColor);
          }
        }
      }
    } else {
      // Modern cantilevered flat roof + parapet
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          setV(x, wallH, z, opts.roofColor);
          if (x === 0 || x === W - 1 || z === 0 || z === D - 1) {
            setV(x, wallH + 1, z, opts.trimColor);
          }
        }
      }
    }

    // Optional Chimney with rising smoke puffs
    if (opts.addChimney) {
      const chX = Math.max(bx0 + 1, bx1 - 2);
      const chZ = Math.max(bz0 + 1, Math.floor((bz0 + bz1) * 0.5));
      for (let y = Math.max(1, wallH - 2); y <= H + 1; y++) {
        for (let dx = 0; dx <= 1; dx++) {
          for (let dz = 0; dz <= 1; dz++) {
            setV(chX + dx, y, chZ + dz, opts.trimColor);
          }
        }
      }
      // Subtle stylized voxel smoke cubes
      setV(chX, H + 3, chZ, '#cfd5de');
      setV(chX + 1, H + 4, chZ, '#dfe4ec');
    }
  }

  // Ground-floor Doorway on front (+Z) face
  if (opts.addDoor) {
    const midX = Math.floor((bx0 + bx1) * 0.5);
    const doorW = bw >= 8 ? 2 : 1;
    const doorH = Math.min(3, Math.max(2, floorH - 1));
    const dx0 = midX - Math.floor(doorW / 2);
    for (let dx = -1; dx <= doorW; dx++) {
      for (let dy = 0; dy <= doorH; dy++) {
        const px = dx0 + dx;
        const py = 1 + dy;
        if (dx === -1 || dx === doorW || dy === doorH) {
          setV(px, py, bz1, opts.trimColor);
        } else {
          setV(px, py, bz1, lerpHex(opts.trimColor, '#1a120d', 0.35));
        }
      }
    }
  }

  return voxels;
}

// ============================================================
// 3. Spiral Staircase Generator
// ============================================================

export const DEFAULT_SPIRAL_STAIRS_OPTIONS: SpiralStairsGeneratorOptions = {
  turns: 1.5,
  stepThickness: 1,
  pillarRadius: 1.5,
  railingHeight: 3,
  clockwise: true,
  stepColor: '#c4b8a5',
  pillarColor: '#7a7e87',
  railingColor: '#594233',
};

export function generateSpiralStairsVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const opts: SpiralStairsGeneratorOptions = params.spiralStairs || DEFAULT_SPIRAL_STAIRS_OPTIONS;
  const W = Math.max(4, Math.round(params.width));
  const H = Math.max(4, Math.round(params.height));
  const D = Math.max(4, Math.round(params.depth));
  const voxels: Record<string, string> = {};

  const cx = (W - 1) * 0.5;
  const cz = (D - 1) * 0.5;
  const outerR = Math.max(2, Math.min(W, D) * 0.5 - 0.35);
  const pillarR = Math.max(0, Math.min(outerR - 1.2, opts.pillarRadius));
  const dir = opts.clockwise ? 1 : -1;
  const totalAngle = Math.max(0.25, opts.turns) * Math.PI * 2;
  const stepThick = Math.max(1, Math.round(opts.stepThickness));
  const railH = Math.max(0, Math.round(opts.railingHeight));

  // Center pillar
  if (pillarR > 0.25) {
    const r2 = pillarR * pillarR;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          const dx = x - cx;
          const dz = z - cz;
          if (dx * dx + dz * dz <= r2) {
            voxels[`${x},${y},${z}`] = opts.pillarColor;
          }
        }
      }
    }
  }

  // Sweep radial steps smoothly up the height
  const stepSpanAngle = Math.max(0.22, (totalAngle / Math.max(1, H)) * 1.45);
  for (let y = 0; y < H; y++) {
    const progress = H > 1 ? y / (H - 1) : 0;
    const baseAngle = progress * totalAngle * dir;

    for (let x = 0; x < W; x++) {
      for (let z = 0; z < D; z++) {
        const dx = x - cx;
        const dz = z - cz;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < Math.max(0.4, pillarR - 0.2) || dist > outerR) continue;

        let ang = Math.atan2(dz, dx) - baseAngle;
        // Wrap to [-PI, PI]
        ang = Math.atan2(Math.sin(ang), Math.cos(ang));
        const inWedge = dir > 0 ? ang >= -0.05 && ang <= stepSpanAngle : ang <= 0.05 && ang >= -stepSpanAngle;
        if (!inWedge) continue;

        for (let t = 0; t < stepThick; t++) {
          const sy = y - t;
          if (sy >= 0) {
            voxels[`${x},${sy},${z}`] = t === 0 ? opts.stepColor : lerpHex(opts.stepColor, '#000000', 0.12);
          }
        }
      }
    }

    // Outer railing & balusters
    if (railH > 0) {
      const rx = Math.round(cx + Math.cos(baseAngle) * (outerR - 0.15));
      const rz = Math.round(cz + Math.sin(baseAngle) * (outerR - 0.15));
      // Handrail top point
      voxels[`${rx},${y + railH},${rz}`] = opts.railingColor;
      // Periodic baluster posts
      if (y % 2 === 0 || y === 0 || y === H - 1) {
        for (let ry = 1; ry < railH; ry++) {
          voxels[`${rx},${y + ry},${rz}`] = lerpHex(opts.railingColor, '#ffffff', 0.08);
        }
      }
    }
  }

  // Connect railing handrail continuously between angles
  if (railH > 0) {
    const railSamples = Math.max(H * 3, Math.ceil(totalAngle * outerR * 1.4));
    for (let i = 0; i <= railSamples; i++) {
      const t = i / railSamples;
      const a = t * totalAngle * dir;
      const ry = Math.round(t * (H - 1)) + railH;
      const rx = Math.round(cx + Math.cos(a) * (outerR - 0.15));
      const rz = Math.round(cz + Math.sin(a) * (outerR - 0.15));
      voxels[`${rx},${ry},${rz}`] = opts.railingColor;
    }
  }

  return voxels;
}

// ============================================================
// 4. Arched & Suspension Bridge Generator
// ============================================================

export const BRIDGE_PRESETS: Record<
  BridgeStyle,
  { label: string; defaultSize: [number, number, number]; options: BridgeGeneratorOptions }
> = {
  stone_arch: {
    label: 'Stone Arch',
    defaultSize: [26, 12, 8],
    options: {
      style: 'stone_arch',
      archHeight: 0.65,
      deckThickness: 2,
      pillarCount: 2,
      railingHeight: 2,
      deckColor: '#a3a8b0',
      pillarColor: '#767c87',
      accentColor: '#5c616b',
    },
  },
  rope_suspension: {
    label: 'Rope Bridge',
    defaultSize: [28, 13, 7],
    options: {
      style: 'rope_suspension',
      archHeight: 0.35,
      deckThickness: 1,
      pillarCount: 2,
      railingHeight: 3,
      deckColor: '#9c7148',
      pillarColor: '#664830',
      accentColor: '#c9a675',
    },
  },
  wooden_truss: {
    label: 'Timber Truss',
    defaultSize: [26, 11, 8],
    options: {
      style: 'wooden_truss',
      archHeight: 0.25,
      deckThickness: 1,
      pillarCount: 2,
      railingHeight: 4,
      deckColor: '#8f653e',
      pillarColor: '#5c3f28',
      accentColor: '#b58453',
    },
  },
  aqueduct: {
    label: 'Aqueduct',
    defaultSize: [30, 14, 7],
    options: {
      style: 'aqueduct',
      archHeight: 0.72,
      deckThickness: 2,
      pillarCount: 4,
      railingHeight: 2,
      deckColor: '#cfc4b0',
      pillarColor: '#b0a48e',
      accentColor: '#3a9ee0',
    },
  },
};

export function generateBridgeVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const opts: BridgeGeneratorOptions = params.bridge || BRIDGE_PRESETS.stone_arch.options;
  const W = Math.max(8, Math.round(params.width));
  const H = Math.max(5, Math.round(params.height));
  const D = Math.max(3, Math.round(params.depth));
  const voxels: Record<string, string> = {};

  const deckThick = Math.max(1, Math.round(opts.deckThickness));
  const railH = Math.max(0, Math.round(opts.railingHeight));
  const spans = Math.max(1, Math.round(opts.pillarCount) - 1);

  if (opts.style === 'stone_arch' || opts.style === 'aqueduct') {
    const deckBaseY = Math.max(3, H - railH - deckThick);
    const archRise = Math.max(1, Math.round(deckBaseY * Math.max(0.15, opts.archHeight)));
    const spanCount = opts.style === 'aqueduct' ? Math.max(2, spans) : Math.max(1, Math.round(opts.pillarCount / 2));
    const spanW = W / spanCount;

    for (let x = 0; x < W; x++) {
      const tGlobal = W > 1 ? x / (W - 1) : 0.5;
      // Gentle road hump on stone arch, flat channel on aqueduct
      const crown = opts.style === 'aqueduct' ? 0 : Math.round(Math.sin(tGlobal * Math.PI) * Math.min(3, H * 0.18));
      const topDeckY = Math.min(H - railH - 1, deckBaseY + crown);

      const localU = ((x % spanW) / spanW) * 2 - 1; // -1..1 within arch span
      const archCurve = Math.sqrt(Math.max(0, 1 - localU * localU));
      const archUndersideY = Math.round(archRise * archCurve);

      for (let z = 0; z < D; z++) {
        const isEdgeZ = z === 0 || z === D - 1;

        // Piers and arch spandrels
        for (let y = 0; y <= topDeckY; y++) {
          const isPierColumn = Math.abs(localU) > 0.78;
          const isAboveArch = y >= archUndersideY;
          if (isPierColumn || isAboveArch) {
            const isArchTrim = Math.abs(y - archUndersideY) <= 0 && !isPierColumn && isEdgeZ;
            const col = isArchTrim
              ? opts.accentColor
              : y >= topDeckY - deckThick + 1
              ? opts.deckColor
              : opts.pillarColor;
            voxels[`${x},${y},${z}`] = col;
          }
        }

        // Parapets / Aqueduct water channel
        if (railH > 0) {
          if (isEdgeZ) {
            for (let ry = 1; ry <= railH; ry++) {
              const postBoost = x % 4 === 0 && ry === railH;
              voxels[`${x},${topDeckY + ry},${z}`] = postBoost ? opts.accentColor : opts.deckColor;
            }
          } else if (opts.style === 'aqueduct') {
            for (let ry = 1; ry <= Math.max(1, railH - 1); ry++) {
              voxels[`${x},${topDeckY + ry},${z}`] = opts.accentColor;
            }
          }
        }
      }
    }
  } else if (opts.style === 'rope_suspension') {
    const towerY = H - 1;
    const deckEndY = Math.max(2, Math.floor(H * 0.45));
    const sag = Math.round(deckEndY * Math.max(0.1, opts.archHeight));
    const towerXs: number[] = [];
    const tCount = Math.max(2, Math.min(6, Math.round(opts.pillarCount)));
    for (let i = 0; i < tCount; i++) {
      towerXs.push(Math.round((i / (tCount - 1)) * (W - 3) + 1));
    }

    // Suspension towers
    for (const tx of towerXs) {
      for (let y = 0; y <= towerY; y++) {
        voxels[`${tx},${y},0`] = opts.pillarColor;
        voxels[`${tx},${y},${D - 1}`] = opts.pillarColor;
      }
      // Crossbeam at top of tower
      for (let z = 0; z < D; z++) {
        voxels[`${tx},${towerY},${z}`] = opts.pillarColor;
        voxels[`${tx},${deckEndY},${z}`] = opts.pillarColor;
      }
    }

    // Drooping plank deck + catenary suspension cables
    for (let x = 0; x < W; x++) {
      // Find nearest span between towers
      const segW = (W - 1) / (tCount - 1);
      const localT = (x % Math.max(1, segW)) / Math.max(1, segW);
      const droop = Math.sin(localT * Math.PI);
      const deckY = Math.max(1, Math.round(deckEndY - droop * sag * 0.65));
      const cableY = Math.max(deckY + 1, Math.round(towerY - droop * (towerY - deckY - 1)));

      // Planks (slight plank rhythm)
      const plankCol = x % 2 === 0 ? opts.deckColor : lerpHex(opts.deckColor, '#000000', 0.1);
      for (let z = 0; z < D; z++) {
        for (let dt = 0; dt < deckThick; dt++) {
          voxels[`${x},${Math.max(0, deckY - dt)},${z}`] = plankCol;
        }
      }

      // Main cables on both edges + vertical hanger ropes
      for (const ez of [0, D - 1]) {
        voxels[`${x},${cableY},${ez}`] = opts.accentColor;
        if (x % 3 === 0) {
          for (let y = deckY + 1; y < cableY; y++) {
            voxels[`${x},${y},${ez}`] = opts.accentColor;
          }
        }
      }
    }
  } else {
    // Wooden truss bridge
    const deckY = Math.max(2, Math.floor(H * 0.42));
    const trussH = Math.max(2, Math.min(H - deckY - 1, railH + 1));

    // Support pilings
    const pCount = Math.max(2, Math.round(opts.pillarCount));
    for (let i = 0; i < pCount; i++) {
      const px = Math.round((i / Math.max(1, pCount - 1)) * (W - 3) + 1);
      for (let y = 0; y < deckY; y++) {
        voxels[`${px},${y},0`] = opts.pillarColor;
        voxels[`${px},${y},${D - 1}`] = opts.pillarColor;
        if (y === deckY - 1) {
          for (let z = 0; z < D; z++) voxels[`${px},${y},${z}`] = opts.pillarColor;
        }
      }
    }

    // Deck + side diagonal truss frames
    const bayW = Math.max(4, Math.round(trussH * 1.4));
    for (let x = 0; x < W; x++) {
      const plankCol = x % 2 === 0 ? opts.deckColor : lerpHex(opts.deckColor, '#000000', 0.08);
      for (let z = 0; z < D; z++) {
        for (let dt = 0; dt < deckThick; dt++) {
          voxels[`${x},${Math.max(0, deckY - dt)},${z}`] = plankCol;
        }
      }
      // Top chord & vertical posts
      for (const ez of [0, D - 1]) {
        voxels[`${x},${deckY + trussH},${ez}`] = opts.accentColor;
        if (x % bayW === 0 || x === W - 1) {
          for (let y = deckY + 1; y <= deckY + trussH; y++) {
            voxels[`${x},${y},${ez}`] = opts.pillarColor;
          }
        }
        // Diagonal brace inside each bay
        const localX = x % bayW;
        const diagY = deckY + Math.round((localX / bayW) * trussH);
        const diagY2 = deckY + trussH - Math.round((localX / bayW) * trussH);
        voxels[`${x},${diagY},${ez}`] = opts.accentColor;
        voxels[`${x},${diagY2},${ez}`] = opts.accentColor;
      }
      // Overhead cross ties at posts
      if (trussH >= 4 && (x % bayW === 0 || x === W - 1)) {
        for (let z = 0; z < D; z++) {
          voxels[`${x},${deckY + trussH},${z}`] = opts.pillarColor;
        }
      }
    }
  }

  return voxels;
}

// ============================================================
// 5. Crystal Cluster, Fluffy Cloud & Organic Bush Generator
// ============================================================

export const NATURE_PRESETS: Record<
  NatureKind,
  { label: string; defaultSize: [number, number, number]; options: NatureGeneratorOptions }
> = {
  crystal: {
    label: 'Crystal Cluster',
    defaultSize: [14, 18, 14],
    options: {
      kind: 'crystal',
      count: 6,
      spread: 0.9,
      detailDensity: 0.5,
      baseColor: '#4c2d9c',
      tipColor: '#9cf2ff',
      accentColor: '#474c59',
    },
  },
  cloud: {
    label: 'Stylized Cloud',
    defaultSize: [22, 10, 14],
    options: {
      kind: 'cloud',
      count: 7,
      spread: 1.0,
      detailDensity: 0.35,
      baseColor: '#b9c9e0',
      tipColor: '#ffffff',
      accentColor: '#dce7f5',
    },
  },
  bush: {
    label: 'Flowering Bush',
    defaultSize: [14, 10, 14],
    options: {
      kind: 'bush',
      count: 7,
      spread: 1.0,
      detailDensity: 0.25,
      baseColor: '#295e32',
      tipColor: '#5ea847',
      accentColor: '#f7749c',
    },
  },
};

export function generateNatureVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const opts: NatureGeneratorOptions = params.nature || NATURE_PRESETS.crystal.options;
  const W = Math.max(4, Math.round(params.width));
  const H = Math.max(4, Math.round(params.height));
  const D = Math.max(4, Math.round(params.depth));
  const seed = params.seed || 42;
  const rng = makeRng(seed);
  const voxels: Record<string, string> = {};

  const cx = (W - 1) * 0.5;
  const cz = (D - 1) * 0.5;
  const count = Math.max(1, Math.round(opts.count));

  if (opts.kind === 'crystal') {
    // Optional dark rock base mound
    if (opts.detailDensity > 0.05) {
      const baseR = Math.min(W, D) * 0.34;
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          const dist = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2);
          const n = valueNoise2(x * 0.4, z * 0.4, seed + 13);
          const rockH = Math.round((1 - dist / (baseR + n * 2)) * Math.max(2, H * 0.18));
          for (let y = 0; y < rockH; y++) {
            voxels[`${x},${y},${z}`] = jitterHex(opts.accentColor, 0.2, hash3(x, y, z, seed));
          }
        }
      }
    }

    // Radiating faceted crystal shards (1 tall central + outer angled shards)
    for (let i = 0; i < count; i++) {
      const isHero = i === 0;
      const angle = (i / Math.max(1, count - 1)) * Math.PI * 2 + (rng() - 0.5) * 0.55;
      const tilt = isHero ? (rng() - 0.5) * 0.12 : (0.28 + rng() * 0.45) * opts.spread;
      const len = isHero ? H * 0.92 : H * (0.45 + rng() * 0.42);
      const rad = Math.max(1.1, Math.min(W, D) * (isHero ? 0.17 : 0.1 + rng() * 0.06));
      const bx = cx + (isHero ? 0 : Math.cos(angle) * rad * 0.7);
      const bz = cz + (isHero ? 0 : Math.sin(angle) * rad * 0.7);
      const tx = bx + Math.cos(angle) * len * Math.sin(tilt);
      const ty = Math.min(H - 1, Math.max(2, len * Math.cos(tilt * 0.7)));
      const tz = bz + Math.sin(angle) * len * Math.sin(tilt);

      const steps = Math.max(6, Math.ceil(len * 2));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const px = bx + (tx - bx) * t;
        const py = 0.5 + (ty - 0.5) * t;
        const pz = bz + (tz - bz) * t;
        // Sharp tip taper on top 25% of shard
        const shardR = t < 0.72 ? rad * (1 - t * 0.18) : rad * 0.87 * Math.max(0.12, 1 - (t - 0.72) / 0.28);
        const col = lerpHex(opts.baseColor, opts.tipColor, Math.pow(t, 0.85));
        stampSphere(voxels, px, py, pz, shardR, col, true);
      }
    }
  } else if (opts.kind === 'cloud') {
    // Fluffy layered overlapping puffs with crisp flat base & soft underside
    const baseY = Math.max(1, Math.floor(H * 0.28));
    for (let i = 0; i < count; i++) {
      const isCenter = i === 0;
      const t = count > 1 ? i / (count - 1) - 0.5 : 0;
      const px = cx + (isCenter ? 0 : t * W * 0.58 * opts.spread + (rng() - 0.5) * W * 0.18);
      const pz = cz + (isCenter ? 0 : (rng() - 0.5) * D * 0.45 * opts.spread);
      const puffR = Math.max(2, Math.min(H * 0.52, (isCenter ? 0.5 : 0.28 + rng() * 0.22) * Math.min(W, D)));
      const py = baseY + (isCenter ? puffR * 0.65 : rng() * puffR * 0.55);

      const x0 = Math.max(0, Math.floor(px - puffR));
      const x1 = Math.min(W - 1, Math.ceil(px + puffR));
      const y0 = Math.max(0, Math.floor(baseY - 1));
      const y1 = Math.min(H - 1, Math.ceil(py + puffR));
      const z0 = Math.max(0, Math.floor(pz - puffR));
      const z1 = Math.min(D - 1, Math.ceil(pz + puffR));

      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          for (let z = z0; z <= z1; z++) {
            const dx = (x - px) / puffR;
            const dy = (y - py) / (puffR * 0.85);
            const dz = (z - pz) / puffR;
            if (dx * dx + dy * dy + dz * dz <= 1.0) {
              const heightRatio = H > 1 ? Math.max(0, Math.min(1, (y - y0) / Math.max(1, H - 1 - y0))) : 1;
              const col = lerpHex(opts.baseColor, opts.tipColor, Math.pow(heightRatio, 0.7));
              voxels[`${x},${y},${z}`] = col;
            }
          }
        }
      }
    }
  } else {
    // Dense organic flowering bush
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * Math.PI * 2 + rng() * 0.7;
      const dist = i === 0 ? 0 : (0.18 + rng() * 0.34) * opts.spread;
      const px = cx + Math.cos(a) * W * dist;
      const pz = cz + Math.sin(a) * D * dist;
      const r = Math.max(2, Math.min(W, D, H) * (i === 0 ? 0.42 : 0.26 + rng() * 0.16));
      const py = Math.max(r * 0.55, H * (0.32 + rng() * 0.25));

      const x0 = Math.max(0, Math.floor(px - r));
      const x1 = Math.min(W - 1, Math.ceil(px + r));
      const y0 = 0;
      const y1 = Math.min(H - 1, Math.ceil(py + r));
      const z0 = Math.max(0, Math.floor(pz - r));
      const z1 = Math.min(D - 1, Math.ceil(pz + r));

      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) {
          for (let z = z0; z <= z1; z++) {
            const d2 = ((x - px) / r) ** 2 + ((y - py) / (r * 0.9)) ** 2 + ((z - pz) / r) ** 2;
            const n = hash3(x, y, z, seed + i * 19);
            if (d2 <= 0.92 + (n - 0.5) * 0.32) {
              const t = H > 1 ? y / (H - 1) : 0.5;
              const leafCol = jitterHex(lerpHex(opts.baseColor, opts.tipColor, t), 0.22, n);
              voxels[`${x},${y},${z}`] = leafCol;
            }
          }
        }
      }
    }

    // Scatter flowers/berries on exposed outer bush surface
    if (opts.detailDensity > 0.02) {
      const keys = Object.keys(voxels);
      for (const k of keys) {
        const [x, y, z] = k.split(',').map(Number);
        if (y < 1) continue;
        const exposed =
          !voxels[`${x},${y + 1},${z}`] ||
          !voxels[`${x + 1},${y},${z}`] ||
          !voxels[`${x - 1},${y},${z}`] ||
          !voxels[`${x},${y},${z + 1}`] ||
          !voxels[`${x},${y},${z - 1}`];
        if (exposed && hash3(x, y, z, seed + 888) < opts.detailDensity * 0.28) {
          voxels[k] = jitterHex(opts.accentColor, 0.15, hash3(x, y, z, seed + 999));
        }
      }
    }
  }

  return voxels;
}

// ============================================================
// 6. Cables, Chains & Industrial Pipes Generator
// ============================================================

export const CONDUIT_PRESETS: Record<
  ConduitKind,
  { label: string; defaultSize: [number, number, number]; options: ConduitGeneratorOptions }
> = {
  cable: {
    label: 'Hanging Cable',
    defaultSize: [24, 10, 4],
    options: {
      kind: 'cable',
      layout: 'span',
      radius: 0.7,
      sag: 0.72,
      interval: 6,
      primaryColor: '#363c47',
      accentColor: '#c98a38',
    },
  },
  chain: {
    label: 'Heavy Chain',
    defaultSize: [24, 12, 5],
    options: {
      kind: 'chain',
      layout: 'span',
      radius: 1.4,
      sag: 0.65,
      interval: 5,
      primaryColor: '#67707d',
      accentColor: '#8d97a6',
    },
  },
  pipe: {
    label: 'Industrial Pipe',
    defaultSize: [22, 12, 10],
    options: {
      kind: 'pipe',
      layout: 'l_bend',
      radius: 1.6,
      sag: 0,
      interval: 6,
      primaryColor: '#5e768c',
      accentColor: '#d99036',
    },
  },
};

export function generateConduitVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const opts: ConduitGeneratorOptions = params.conduit || CONDUIT_PRESETS.pipe.options;
  const W = Math.max(4, Math.round(params.width));
  const H = Math.max(4, Math.round(params.height));
  const D = Math.max(3, Math.round(params.depth));
  const voxels: Record<string, string> = {};

  const cz = (D - 1) * 0.5;
  const r = Math.max(0.5, opts.radius);
  const interval = Math.max(2, Math.round(opts.interval));

  if (opts.kind === 'pipe') {
    const pad = Math.min(Math.floor(Math.min(W, H, D) * 0.25), Math.ceil(r) + 1);
    const x0 = pad;
    const x1 = Math.max(x0 + 1, W - 1 - pad);
    const y0 = pad;
    const y1 = Math.max(y0 + 1, H - 1 - pad);
    const z0 = pad;
    const z1 = Math.max(z0 + 1, D - 1 - pad);

    let waypoints: Array<[number, number, number]>;
    if (opts.layout === 'l_bend') {
      waypoints = [
        [x0, y0, cz],
        [x0, y1, cz],
        [x1, y1, cz],
      ];
    } else if (opts.layout === 'u_loop') {
      waypoints = [
        [x0, y0, cz],
        [x0, y1, cz],
        [x1, y1, cz],
        [x1, y0, cz],
      ];
    } else if (opts.layout === 'zigzag') {
      const mx = Math.round((x0 + x1) * 0.5);
      waypoints = [
        [x0, y0, z0],
        [mx, y0, z0],
        [mx, y1, z0],
        [mx, y1, z1],
        [x1, y1, z1],
      ];
    } else {
      waypoints = [
        [x0, Math.round((y0 + y1) * 0.5), cz],
        [x1, Math.round((y0 + y1) * 0.5), cz],
      ];
    }

    let accumDist = 0;
    for (let s = 0; s < waypoints.length - 1; s++) {
      const a = waypoints[s];
      const b = waypoints[s + 1];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const dz = b[2] - a[2];
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const steps = Math.max(1, Math.ceil(len * 1.5));

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = a[0] + dx * t;
        const py = a[1] + dy * t;
        const pz = a[2] + dz * t;
        const distHere = accumDist + len * t;
        const isFlange =
          (s === 0 && i <= 1) ||
          (s === waypoints.length - 2 && i >= steps - 1) ||
          distHere % interval < 0.85;
        const rad = isFlange ? r + 0.75 : r;
        const col = isFlange ? opts.accentColor : opts.primaryColor;
        stampSphere(voxels, px, py, pz, rad, col, true);
      }
      accumDist += len;
    }
  } else if (opts.kind === 'chain') {
    // Interlocking hollow oval links along a catenary curve
    const topY = H - 2;
    const sagDepth = Math.max(0, (H - 3) * opts.sag);
    const linkLen = Math.max(3.5, interval);
    const linkRad = Math.max(1.2, r);
    const linkCount = Math.max(2, Math.round((W - 2) / (linkLen * 0.75)));

    for (let i = 0; i < linkCount; i++) {
      const t0 = i / linkCount;
      const t1 = Math.min(1, (i + 1) / linkCount);
      const tm = (t0 + t1) * 0.5;
      const lx0 = 1 + t0 * (W - 3);
      const lx1 = 1 + t1 * (W - 3);
      const ly0 = topY - 4 * tm * (1 - tm) * sagDepth;
      const verticalPlane = i % 2 === 0;
      const col = verticalPlane ? opts.primaryColor : opts.accentColor;

      const mx = (lx0 + lx1) * 0.5;
      const halfSpan = Math.max(1.5, (lx1 - lx0) * 0.65);
      const ringSteps = 20;
      for (let k = 0; k < ringSteps; k++) {
        const a = (k / ringSteps) * Math.PI * 2;
        const ox = Math.cos(a) * halfSpan;
        const oy = verticalPlane ? Math.sin(a) * linkRad : 0;
        const oz = verticalPlane ? 0 : Math.sin(a) * linkRad;
        const rx = Math.round(mx + ox);
        const ry = Math.max(0, Math.round(ly0 + oy));
        const rz = Math.round(cz + oz);
        voxels[`${rx},${ry},${rz}`] = col;
      }
    }
  } else {
    // Hanging catenary cable with end anchor mounts
    const topY = H - 1 - Math.ceil(r);
    const sagDepth = Math.max(0, (topY - Math.ceil(r)) * opts.sag);
    const samples = Math.max(W * 2, 24);
    let prevX = 1;
    let prevY = topY;
    for (let i = 1; i <= samples; i++) {
      const t = i / samples;
      const px = 1 + t * (W - 3);
      // Catenary-like parabola droop
      const py = topY - 4 * t * (1 - t) * sagDepth;
      stampSegment(voxels, prevX, prevY, cz, px, py, cz, r, r, opts.primaryColor, opts.primaryColor);
      prevX = px;
      prevY = py;
    }
    // End anchor brackets
    stampSphere(voxels, 1, topY, cz, r + 0.85, opts.accentColor, true);
    stampSphere(voxels, W - 2, topY, cz, r + 0.85, opts.accentColor, true);
  }

  return voxels;
}
