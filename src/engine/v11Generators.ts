import { ShapeGeneratorParams } from '../types/voxel';
import { voxelKey } from './voxelMath';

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

function fbm2(x: number, z: number, seed: number): number {
  return (
    noise2(x, z, seed) * 0.55 +
    noise2(x * 2.07 + 11.3, z * 2.07 + 7.1, seed + 31) * 0.3 +
    noise2(x * 4.13 + 3.7, z * 4.13 + 19.2, seed + 79) * 0.15
  );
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

function parseHex(hex: string): [number, number, number] {
  const s = hex.startsWith('#') ? hex.slice(1) : hex;
  if (s.length !== 6) return [128, 128, 128];
  return [
    parseInt(s.slice(0, 2), 16) || 0,
    parseInt(s.slice(2, 4), 16) || 0,
    parseInt(s.slice(4, 6), 16) || 0,
  ];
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

/**
 * Floating Sky Island: grassy plateau, beveled dirt rim, jagged rocky stalactite underside,
 * hanging vines, and small surface boulders / tufts.
 */
export function generateIslandVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const W = Math.max(10, Math.round(params.width));
  const H = Math.max(10, Math.round(params.height));
  const D = Math.max(10, Math.round(params.depth));
  const seed = params.seed || 42;
  const grassA = params.color || '#5da348';
  const grassB = shadeHex(grassA, 0.78);
  const dirtA = '#7a5438';
  const dirtB = '#593b27';
  const stoneA = '#6f7782';
  const stoneB = '#484f59';
  const vineCol = '#3b7336';
  const voxels: Record<string, string> = {};

  const cx = (W - 1) * 0.5;
  const cz = (D - 1) * 0.5;
  const rx = Math.max(2, W * 0.46);
  const rz = Math.max(2, D * 0.46);
  const topBase = Math.floor(H * 0.78);

  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      const nx = (x - cx) / rx;
      const nz = (z - cz) / rz;
      const radial = Math.sqrt(nx * nx + nz * nz);
      const edgeNoise = (fbm2(x * 0.14, z * 0.14, seed) - 0.5) * 0.42;
      const maxR = 0.96 + edgeNoise;
      if (radial > maxR) continue;

      const edgeT = Math.min(1, radial / Math.max(0.05, maxR));
      const topH = Math.round(
        topBase + (fbm2(x * 0.18 + 5, z * 0.18 + 2, seed + 13) - 0.5) * Math.max(2, H * 0.14)
      );
      const taperPower = 1.15;
      const stal = Math.pow(Math.max(0, fbm2(x * 0.25 + 9, z * 0.25 + 3, seed + 29)), 1.6);
      const depthSpan = (1 - Math.pow(edgeT, taperPower)) * (topBase - 1) * (0.68 + stal * 0.55);
      const bottomY = Math.max(0, Math.round(topH - Math.max(2, depthSpan)));
      const dirtThickness = 2 + Math.floor(hash3(x, 0, z, seed + 5) * 2);

      for (let y = bottomY; y <= topH; y++) {
        const dFromTop = topH - y;
        const j = (hash3(x, y, z, seed + 91) - 0.5) * 0.16;
        let col: string;
        if (dFromTop === 0) {
          col = shadeHex(lerpHex(grassA, grassB, fbm2(x * 0.22, z * 0.22, seed + 7)), 1 + j);
        } else if (dFromTop <= dirtThickness) {
          col = shadeHex(lerpHex(dirtA, dirtB, dFromTop / (dirtThickness + 1)), 1 + j);
        } else {
          const rockT = Math.min(1, (dFromTop - dirtThickness) / Math.max(2, topH - bottomY));
          col = shadeHex(lerpHex(stoneA, stoneB, rockT), 1 + j);
        }
        voxels[voxelKey(x, y, z)] = col;
      }

      // Grass tuft or pebble on top
      const topRng = hash3(x, topH + 1, z, seed + 111);
      if (topRng > 0.88 && topH + 1 < H) {
        voxels[voxelKey(x, topH + 1, z)] = shadeHex(grassA, 1.12);
      } else if (topRng < 0.03 && edgeT < 0.72 && topH + 1 < H) {
        voxels[voxelKey(x, topH + 1, z)] = stoneA;
      }

      // Hanging vines near the rim
      if (edgeT > 0.72 && edgeT < 0.98 && hash3(x, bottomY, z, seed + 211) > 0.8) {
        const vLen = 2 + Math.floor(hash3(x, 7, z, seed + 223) * Math.max(3, Math.floor(H * 0.28)));
        for (let vy = 1; vy <= vLen; vy++) {
          const py = bottomY - vy;
          if (py >= 0) {
            voxels[voxelKey(x, py, z)] = shadeHex(vineCol, 0.88 + hash3(x, py, z, seed) * 0.28);
          }
        }
      }
    }
  }

  return voxels;
}

/**
 * Brick & Stone Wall Ruin: staggered running-bond masonry with recessed mortar,
 * optional arched passage, buttress end pillars, jagged crumbled top, and moss cap.
 */
export function generateBrickWallVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const W = Math.max(8, Math.round(params.width));
  const H = Math.max(6, Math.round(params.height));
  const D = Math.max(3, Math.round(params.depth));
  const seed = params.seed || 77;
  const brickBase = params.color || '#a65442';
  const brickAlt = shadeHex(brickBase, 0.76);
  const mortar = '#c5bdb0';
  const moss = '#55873e';
  const voxels: Record<string, string> = {};

  const brickW = 4;
  const brickH = 2;
  const archCx = (W - 1) * 0.5;
  const archHalfW = Math.min(3, Math.floor(W * 0.16));
  const archH = Math.min(H - 3, Math.floor(H * 0.55));
  const hasArch = W >= 14 && H >= 8;

  for (let x = 0; x < W; x++) {
    const endDist = Math.min(x, W - 1 - x);
    const isPillar = endDist < Math.max(2, Math.floor(D * 0.75));
    const crumble = Math.floor((fbm2(x * 0.22, 1.3, seed) - 0.32) * (H * 0.38));
    const maxY = isPillar
      ? H - 1 - Math.floor(hash3(x, 0, 0, seed + 17) * 2)
      : Math.max(Math.floor(H * 0.45), H - 1 - Math.max(0, crumble));

    for (let y = 0; y <= maxY; y++) {
      // Optional center archway cutout
      if (hasArch) {
        const dx = Math.abs(x - archCx);
        if (dx <= archHalfW && y < archH - archHalfW) continue;
        if (y >= archH - archHalfW && y <= archH) {
          const dy = y - (archH - archHalfW);
          if (dx * dx + dy * dy <= (archHalfW + 0.3) * (archHalfW + 0.3)) continue;
        }
      }

      const row = Math.floor(y / brickH);
      const stagger = (row & 1) * Math.floor(brickW * 0.5);
      const isMortarH = y % brickH === 0;
      const isMortarV = (x + stagger) % brickW === 0;
      const isMortar = isMortarH || isMortarV;
      const brickHash = hash3(Math.floor((x + stagger) / brickW), row, 0, seed + 53);
      const baseB = lerpHex(brickBase, brickAlt, brickHash);

      const dHalf = isPillar ? D : Math.max(2, D - 1);
      const zStart = Math.floor((D - dHalf) * 0.5);
      const zEnd = zStart + dHalf - 1;

      for (let z = zStart; z <= zEnd; z++) {
        const isFrontBack = z === zStart || z === zEnd;
        // Recess mortar on front & back faces for crisp brick depth
        if (isFrontBack && isMortar && dHalf >= 3 && y > 0 && hash3(x, y, z, seed + 19) > 0.22) {
          continue;
        }
        let col = isMortar ? mortar : shadeHex(baseB, 0.9 + hash3(x, y, z, seed + 9) * 0.2);
        // Moss patches along top cap and base damp edge
        if (y === maxY && hash3(x, y, z, seed + 37) > 0.42) {
          col = shadeHex(moss, 0.85 + hash3(x, y, z, seed + 41) * 0.3);
        } else if (y <= 1 && hash3(x, y, z, seed + 61) > 0.65) {
          col = lerpHex(col, moss, 0.55);
        }
        voxels[voxelKey(x, y, z)] = col;
      }
    }
  }

  return voxels;
}

/**
 * Ancient Ruined Stone Tower: cylindrical stone keep with arrow slits,
 * jagged broken crenellations, timber floor ledge, and creeping moss.
 */
export function generateRuinTowerVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const W = Math.max(10, Math.round(params.width));
  const H = Math.max(12, Math.round(params.height));
  const D = Math.max(10, Math.round(params.depth));
  const seed = params.seed || 108;
  const stoneA = params.color || '#868e98';
  const stoneB = shadeHex(stoneA, 0.68);
  const wood = '#6f4e37';
  const moss = '#4f8239';
  const voxels: Record<string, string> = {};

  const cx = (W - 1) * 0.5;
  const cz = (D - 1) * 0.5;
  const outerR = Math.min(W, D) * 0.46;
  const wallT = Math.max(1.8, outerR * 0.28);
  const floorY = Math.floor(H * 0.62);

  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx;
      const dz = z - cz;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > outerR + 0.35) continue;

      const ang = Math.atan2(dz, dx);
      const isOuter = dist >= outerR - wallT;
      const ruinWave = fbm2(Math.cos(ang) * 2.1 + 3, Math.sin(ang) * 2.1 + 5, seed);
      const topH = Math.round(H * 0.66 + ruinWave * H * 0.34);
      const merlon = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 12) % 2 === 0 ? 1 : -1;

      // Foundation + optional timber floor inside
      if (!isOuter) {
        voxels[voxelKey(x, 0, z)] = stoneB;
        if (floorY > 3 && hash3(x, floorY, z, seed + 5) > 0.14) {
          voxels[voxelKey(x, floorY, z)] = shadeHex(wood, 0.88 + hash3(x, 2, z, seed) * 0.24);
        }
        continue;
      }

      const maxY = Math.min(H - 1, topH + (ruinWave > 0.55 ? merlon : 0));
      for (let y = 0; y <= maxY; y++) {
        // Arched doorway on +Z side
        if (dz > 0 && Math.abs(dx) < Math.max(1.5, outerR * 0.24) && y < Math.floor(H * 0.26)) {
          continue;
        }
        // Arrow slits mid-height
        if (
          y > Math.floor(H * 0.34) &&
          y < Math.floor(H * 0.52) &&
          (Math.abs(dx) < 0.75 || Math.abs(dz) < 0.75) &&
          y % 7 < 4
        ) {
          continue;
        }
        // Slight stone flare at base
        if (y <= 1 && dist > outerR - 0.1) {
          voxels[voxelKey(x, y, z)] = shadeHex(stoneB, 0.9);
          continue;
        }

        const blockHash = hash3(
          Math.floor((ang + Math.PI) * 5) + (Math.floor(y / 2) & 1),
          Math.floor(y / 2),
          0,
          seed + 31
        );
        let col = lerpHex(stoneA, stoneB, blockHash);
        const mossChance = fbm2(x * 0.3 + y * 0.12, z * 0.3, seed + 97);
        if ((y === maxY && mossChance > 0.4) || (mossChance > 0.68 && y < maxY)) {
          col = shadeHex(moss, 0.85 + hash3(x, y, z, seed + 101) * 0.3);
        }
        voxels[voxelKey(x, y, z)] = col;
      }
    }
  }

  return voxels;
}

/**
 * Giant Fantasy Mushroom Cluster: curved tapered stems, spotted domed caps,
 * ribbed underside gills, and mossy base stones.
 */
export function generateMushroomClusterVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const W = Math.max(10, Math.round(params.width));
  const H = Math.max(10, Math.round(params.height));
  const D = Math.max(10, Math.round(params.depth));
  const seed = params.seed || 222;
  const capColor = params.color || '#d64545';
  const spotColor = '#f4eee1';
  const stemColor = '#dfd3bd';
  const gillColor = '#f5d48a';
  const mossColor = '#55873e';
  const voxels: Record<string, string> = {};

  const cx = (W - 1) * 0.5;
  const cz = (D - 1) * 0.5;

  const mushrooms = [
    { x: cx, z: cz, h: Math.floor(H * 0.88), capR: Math.min(W, D) * 0.34, stemR: Math.max(1.2, Math.min(W, D) * 0.095), leanX: 0.12, leanZ: -0.06 },
    { x: cx - W * 0.24, z: cz + D * 0.16, h: Math.floor(H * 0.6), capR: Math.min(W, D) * 0.22, stemR: Math.max(1.0, Math.min(W, D) * 0.065), leanX: -0.18, leanZ: 0.1 },
    { x: cx + W * 0.22, z: cz - D * 0.15, h: Math.floor(H * 0.48), capR: Math.min(W, D) * 0.18, stemR: Math.max(0.9, Math.min(W, D) * 0.055), leanX: 0.14, leanZ: -0.14 },
  ];

  // Mossy base pad
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      const rx = (x - cx) / (W * 0.44);
      const rz = (z - cz) / (D * 0.44);
      const dist = Math.sqrt(rx * rx + rz * rz);
      if (dist < 0.88 + (fbm2(x * 0.25, z * 0.25, seed) - 0.5) * 0.3) {
        voxels[voxelKey(x, 0, z)] = shadeHex(mossColor, 0.8 + hash3(x, 0, z, seed) * 0.36);
      }
    }
  }

  mushrooms.forEach((m, mi) => {
    const stemTop = Math.max(3, m.h - Math.max(2, Math.floor(m.capR * 0.65)));
    // Curved tapered stem
    let topX = m.x;
    let topZ = m.z;
    for (let y = 1; y <= stemTop; y++) {
      const t = y / Math.max(1, stemTop);
      const sway = Math.sin(t * Math.PI * 0.65) * 1.6;
      const sx = m.x + sway * m.leanX * 3;
      const sz = m.z + sway * m.leanZ * 3;
      topX = sx;
      topZ = sz;
      const r = m.stemR * (1.28 - t * 0.45);
      const rCeil = Math.ceil(r);
      for (let dz = -rCeil; dz <= rCeil; dz++) {
        for (let dx = -rCeil; dx <= rCeil; dx++) {
          if (dx * dx + dz * dz <= r * r + 0.15) {
            const vx = Math.round(sx + dx);
            const vz = Math.round(sz + dz);
            if (vx >= 0 && vx < W && vz >= 0 && vz < D && y < H) {
              voxels[voxelKey(vx, y, vz)] = shadeHex(stemColor, 0.92 + hash3(vx, y, vz, seed + mi) * 0.15);
            }
          }
        }
      }
    }

    // Domed spotted cap + underside gills
    const capH = Math.max(2, m.capR * 0.72);
    const rCeil = Math.ceil(m.capR);
    for (let dy = -1; dy <= Math.ceil(capH); dy++) {
      const y = stemTop + dy;
      if (y < 0 || y >= H) continue;
      for (let dz = -rCeil; dz <= rCeil; dz++) {
        for (let dx = -rCeil; dx <= rCeil; dx++) {
          const vx = Math.round(topX + dx);
          const vz = Math.round(topZ + dz);
          if (vx < 0 || vx >= W || vz < 0 || vz >= D) continue;
          const nd = Math.sqrt(dx * dx + dz * dz) / Math.max(0.5, m.capR);
          if (dy === -1) {
            if (nd < 0.88 && nd > 0.25 && ((Math.round(Math.atan2(dz, dx) * 5)) & 1) === 0) {
              voxels[voxelKey(vx, y, vz)] = gillColor;
            }
            continue;
          }
          const ny = dy / Math.max(0.5, capH);
          const shell = nd * nd + ny * ny;
          if (shell <= 1.0 && (shell >= 0.42 || dy === 0)) {
            if (dy === 0 && nd < 0.85) {
              voxels[voxelKey(vx, y, vz)] = shadeHex(gillColor, 0.95);
            } else {
              const spot = noise2(vx * 0.65 + mi * 7, vz * 0.65 + dy * 0.5, seed + 177);
              voxels[voxelKey(vx, y, vz)] =
                spot > 0.74
                  ? spotColor
                  : shadeHex(capColor, 0.86 + (1 - nd) * 0.24 + (hash3(vx, y, vz, seed) - 0.5) * 0.12);
            }
          }
        }
      }
    }
  });

  return voxels;
}

/**
 * Faceted Crystal / Geode Cluster: multiple angled hexagonal spires radiating
 * from a dark stone base with vibrant base-to-tip crystal gradients.
 */
export function generateCrystalClusterVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const W = Math.max(8, Math.round(params.width));
  const H = Math.max(10, Math.round(params.height));
  const D = Math.max(8, Math.round(params.depth));
  const seed = params.seed || 333;
  const crystalTip = params.color || '#67e8f9';
  const crystalBase = params.useGradient && params.gradientColor ? params.gradientColor : '#3b5bfd';
  const rockCol = '#3b404c';
  const voxels: Record<string, string> = {};

  const cx = (W - 1) * 0.5;
  const cz = (D - 1) * 0.5;

  // Rocky base mound
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      const rx = (x - cx) / (W * 0.42);
      const rz = (z - cz) / (D * 0.42);
      const d = Math.sqrt(rx * rx + rz * rz);
      if (d < 0.9 + (fbm2(x * 0.3, z * 0.3, seed) - 0.5) * 0.32) {
        const bh = Math.max(1, Math.round((1 - d * 0.75) * Math.max(2, H * 0.22)));
        for (let y = 0; y < bh; y++) {
          voxels[voxelKey(x, y, z)] = shadeHex(rockCol, 0.8 + hash3(x, y, z, seed) * 0.38);
        }
      }
    }
  }

  // Radiating crystal spires
  const spireCount = 7;
  for (let s = 0; s < spireCount; s++) {
    const isMain = s === 0;
    const ang = (s / (spireCount - 1)) * Math.PI * 2 + hash3(s, 1, 0, seed) * 0.5;
    const tilt = isMain ? 0.08 : 0.25 + hash3(s, 2, 0, seed) * 0.32;
    const len = isMain ? H * 0.86 : H * (0.42 + hash3(s, 3, 0, seed) * 0.35);
    const baseR = isMain ? Math.min(W, D) * 0.16 : Math.min(W, D) * (0.08 + hash3(s, 4, 0, seed) * 0.06);
    const startX = cx + (isMain ? 0 : Math.cos(ang) * W * 0.16);
    const startZ = cz + (isMain ? 0 : Math.sin(ang) * D * 0.16);
    const dx = Math.cos(ang) * tilt;
    const dz = Math.sin(ang) * tilt;
    const steps = Math.ceil(len * 1.4);

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const py = 1 + t * len;
      const px = startX + dx * t * len;
      const pz = startZ + dz * t * len;
      const r = t < 0.72 ? baseR * (1 - t * 0.12) : baseR * 0.91 * (1 - (t - 0.72) / 0.28);
      const rc = Math.ceil(r);
      const col = lerpHex(crystalBase, crystalTip, Math.pow(t, 0.8));

      for (let ox = -rc; ox <= rc; ox++) {
        for (let oz = -rc; oz <= rc; oz++) {
          // Slightly diamond/hexagonal cross-section for crisp faceted look
          const facet = Math.abs(ox) + Math.abs(oz) * 0.85;
          if (facet <= r * 1.18 + 0.2) {
            const vx = Math.round(px + ox);
            const vy = Math.round(py);
            const vz = Math.round(pz + oz);
            if (vx >= 0 && vx < W && vy >= 0 && vy < H && vz >= 0 && vz < D) {
              voxels[voxelKey(vx, vy, vz)] = shadeHex(col, 0.92 + (facet / Math.max(0.5, r)) * 0.16);
            }
          }
        }
      }
    }
  }

  return voxels;
}
