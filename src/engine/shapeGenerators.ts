import * as THREE from 'three';
import {
  ShapeGeneratorParams,
  ShapePrimitiveType,
  TreeGeneratorOptions,
  TreeSpecies,
  VoxelShape,
} from '../types/voxel';
import { generateId, getShapeBounds, integerPivotForBounds, voxelKey } from './voxelMath';
import {
  BRIDGE_PRESETS,
  BUILDING_PRESETS,
  CONDUIT_PRESETS,
  DEFAULT_SPIRAL_STAIRS_OPTIONS,
  NATURE_PRESETS,
  TERRAIN_PRESETS,
  generateBridgeVoxels,
  generateBuildingVoxels,
  generateConduitVoxels,
  generateNatureVoxels,
  generateSpiralStairsVoxels,
  generateTerrainVoxels,
} from './proceduralGenerators';
import {
  DEFAULT_TEXT_OPTIONS,
  FENCE_PRESETS,
  PROP_PRESETS,
  WATER_PRESETS,
  generateFenceVoxels,
  generatePropVoxels,
  generateTextOrImageVoxels,
  generateWaterVoxels,
} from './extraGenerators';
import {
  generateBrickWallVoxels,
  generateCrystalClusterVoxels,
  generateIslandVoxels,
  generateMushroomClusterVoxels,
  generateRuinTowerVoxels,
} from './v11Generators';

export {
  BRIDGE_PRESETS,
  BUILDING_PRESETS,
  CONDUIT_PRESETS,
  DEFAULT_SPIRAL_STAIRS_OPTIONS,
  DEFAULT_TEXT_OPTIONS,
  FENCE_PRESETS,
  NATURE_PRESETS,
  PROP_PRESETS,
  TERRAIN_PRESETS,
  WATER_PRESETS,
};

export interface ShapePrimitiveMeta {
  type: ShapePrimitiveType;
  label: string;
  category: 'Basic' | 'Architectural' | 'Organic & Detail';
  defaultSize: [number, number, number];
  supportsHollow: boolean;
}

export const TREE_SPECIES_PRESETS: Record<
  TreeSpecies,
  { label: string; defaultSize: [number, number, number]; options: TreeGeneratorOptions }
> = {
  oak: {
    label: 'Oak',
    defaultSize: [18, 22, 18],
    options: {
      species: 'oak',
      canopyStyle: 'round',
      trunkHeightRatio: 0.48,
      trunkThickness: 1.6,
      trunkTaper: 0.65,
      trunkCurve: 0.25,
      rootFlare: 0.6,
      branchCount: 5,
      branchDepth: 2,
      branchSpread: 0.85,
      canopyScale: 1.0,
      foliageDensity: 0.86,
      leafClusterRadius: 3.4,
      barkColor: '#6b4a36',
      leafColor: '#3a7d44',
      leafHighlightColor: '#69b359',
      colorVariation: 0.35,
    },
  },
  pine: {
    label: 'Pine',
    defaultSize: [15, 26, 15],
    options: {
      species: 'pine',
      canopyStyle: 'layered',
      trunkHeightRatio: 0.82,
      trunkThickness: 1.3,
      trunkTaper: 0.85,
      trunkCurve: 0.08,
      rootFlare: 0.45,
      branchCount: 6,
      branchDepth: 1,
      branchSpread: 0.7,
      canopyScale: 1.05,
      foliageDensity: 0.9,
      leafClusterRadius: 2.5,
      barkColor: '#593c2c',
      leafColor: '#255943',
      leafHighlightColor: '#3f855e',
      colorVariation: 0.28,
    },
  },
  birch: {
    label: 'Birch',
    defaultSize: [14, 24, 14],
    options: {
      species: 'birch',
      canopyStyle: 'round',
      trunkHeightRatio: 0.58,
      trunkThickness: 1.0,
      trunkTaper: 0.5,
      trunkCurve: 0.2,
      rootFlare: 0.3,
      branchCount: 5,
      branchDepth: 2,
      branchSpread: 0.65,
      canopyScale: 0.9,
      foliageDensity: 0.78,
      leafClusterRadius: 2.8,
      barkColor: '#e4e0d8',
      leafColor: '#689f38',
      leafHighlightColor: '#aed55b',
      colorVariation: 0.38,
    },
  },
  willow: {
    label: 'Willow',
    defaultSize: [22, 22, 22],
    options: {
      species: 'willow',
      canopyStyle: 'drooping',
      trunkHeightRatio: 0.46,
      trunkThickness: 1.8,
      trunkTaper: 0.6,
      trunkCurve: 0.45,
      rootFlare: 0.75,
      branchCount: 6,
      branchDepth: 2,
      branchSpread: 1.05,
      canopyScale: 1.1,
      foliageDensity: 0.82,
      leafClusterRadius: 3.2,
      barkColor: '#5c4938',
      leafColor: '#4c8c57',
      leafHighlightColor: '#84bf6b',
      colorVariation: 0.32,
    },
  },
  palm: {
    label: 'Palm',
    defaultSize: [18, 24, 18],
    options: {
      species: 'palm',
      canopyStyle: 'fronds',
      trunkHeightRatio: 0.84,
      trunkThickness: 1.2,
      trunkTaper: 0.42,
      trunkCurve: 0.95,
      rootFlare: 0.5,
      branchCount: 7,
      branchDepth: 1,
      branchSpread: 1.1,
      canopyScale: 1.0,
      foliageDensity: 0.92,
      leafClusterRadius: 2.2,
      barkColor: '#8c6849',
      leafColor: '#3f8a42',
      leafHighlightColor: '#7bc452',
      colorVariation: 0.25,
    },
  },
  cherry: {
    label: 'Cherry Blossom',
    defaultSize: [20, 20, 20],
    options: {
      species: 'cherry',
      canopyStyle: 'sparse',
      trunkHeightRatio: 0.42,
      trunkThickness: 1.5,
      trunkTaper: 0.62,
      trunkCurve: 0.55,
      rootFlare: 0.65,
      branchCount: 6,
      branchDepth: 2,
      branchSpread: 1.05,
      canopyScale: 1.05,
      foliageDensity: 0.84,
      leafClusterRadius: 3.3,
      barkColor: '#4e3633',
      leafColor: '#eb83a8',
      leafHighlightColor: '#ffd1e3',
      colorVariation: 0.4,
    },
  },
  dead: {
    label: 'Gnarled Dead',
    defaultSize: [16, 20, 16],
    options: {
      species: 'dead',
      canopyStyle: 'none',
      trunkHeightRatio: 0.46,
      trunkThickness: 1.5,
      trunkTaper: 0.78,
      trunkCurve: 0.65,
      rootFlare: 0.8,
      branchCount: 6,
      branchDepth: 3,
      branchSpread: 0.95,
      canopyScale: 1.0,
      foliageDensity: 0,
      leafClusterRadius: 2.0,
      barkColor: '#5c524a',
      leafColor: '#7a6f66',
      leafHighlightColor: '#9c9086',
      colorVariation: 0.2,
    },
  },
};

export const SHAPE_PRIMITIVES: ShapePrimitiveMeta[] = [
  { type: 'box', label: 'Cube / Box', category: 'Basic', defaultSize: [6, 6, 6], supportsHollow: true },
  { type: 'sphere', label: 'Sphere', category: 'Basic', defaultSize: [9, 9, 9], supportsHollow: true },
  { type: 'cylinder', label: 'Cylinder', category: 'Basic', defaultSize: [7, 10, 7], supportsHollow: true },
  { type: 'cone', label: 'Cone', category: 'Basic', defaultSize: [9, 10, 9], supportsHollow: true },
  { type: 'pyramid', label: 'Pyramid', category: 'Basic', defaultSize: [9, 8, 9], supportsHollow: true },
  { type: 'capsule', label: 'Capsule', category: 'Basic', defaultSize: [7, 12, 7], supportsHollow: false },
  { type: 'torus', label: 'Torus / Ring', category: 'Basic', defaultSize: [11, 5, 11], supportsHollow: false },
  { type: 'dome', label: 'Dome', category: 'Architectural', defaultSize: [10, 6, 10], supportsHollow: true },
  { type: 'arch', label: 'Archway', category: 'Architectural', defaultSize: [10, 9, 4], supportsHollow: false },
  { type: 'wedge', label: 'Wedge / Ramp', category: 'Architectural', defaultSize: [8, 6, 6], supportsHollow: false },
  { type: 'stairs', label: 'Staircase', category: 'Architectural', defaultSize: [8, 8, 6], supportsHollow: false },
  { type: 'spiral_stairs', label: 'Spiral Stairs', category: 'Architectural', defaultSize: [12, 18, 12], supportsHollow: false },
  { type: 'building', label: 'Building', category: 'Architectural', defaultSize: [14, 16, 12], supportsHollow: false },
  { type: 'bridge', label: 'Bridge', category: 'Architectural', defaultSize: [26, 12, 8], supportsHollow: false },
  { type: 'frame', label: 'Frame / Cage', category: 'Architectural', defaultSize: [8, 8, 8], supportsHollow: false },
  { type: 'fence', label: 'Fence / Wall', category: 'Architectural', defaultSize: [22, 6, 3], supportsHollow: false },
  { type: 'text', label: '3D Text / Img', category: 'Architectural', defaultSize: [28, 12, 4], supportsHollow: false },
  { type: 'conduit', label: 'Pipes / Cables', category: 'Architectural', defaultSize: [22, 12, 10], supportsHollow: false },
  { type: 'prop', label: 'Props / Decor', category: 'Architectural', defaultSize: [12, 6, 8], supportsHollow: false },
  { type: 'tree', label: 'Tree', category: 'Organic & Detail', defaultSize: [18, 22, 18], supportsHollow: false },
  { type: 'terrain', label: 'Terrain / Island', category: 'Organic & Detail', defaultSize: [24, 18, 24], supportsHollow: false },
  { type: 'water', label: 'Water / Fire', category: 'Organic & Detail', defaultSize: [14, 18, 12], supportsHollow: false },
  { type: 'nature', label: 'Crystal / Cloud', category: 'Organic & Detail', defaultSize: [14, 18, 14], supportsHollow: false },
  { type: 'octahedron', label: 'Gem / Shard', category: 'Organic & Detail', defaultSize: [7, 11, 7], supportsHollow: false },
  { type: 'star', label: 'Star / Gear', category: 'Organic & Detail', defaultSize: [11, 3, 11], supportsHollow: false },
  { type: 'rock', label: 'Organic Rock', category: 'Organic & Detail', defaultSize: [11, 8, 11], supportsHollow: false },
  { type: 'island', label: 'Sky Island', category: 'Organic & Detail', defaultSize: [24, 18, 24], supportsHollow: false },
  { type: 'brick_wall', label: 'Brick Wall Ruin', category: 'Architectural', defaultSize: [20, 12, 4], supportsHollow: false },
  { type: 'ruin_tower', label: 'Ruined Tower', category: 'Architectural', defaultSize: [16, 24, 16], supportsHollow: false },
  { type: 'mushroom_cluster', label: 'Mushrooms', category: 'Organic & Detail', defaultSize: [16, 16, 16], supportsHollow: false },
  { type: 'crystal_cluster', label: 'Crystal Cluster', category: 'Organic & Detail', defaultSize: [14, 18, 14], supportsHollow: false },
  { type: 'empty', label: 'Single Seed', category: 'Basic', defaultSize: [1, 1, 1], supportsHollow: false },
];

// Deterministic fast 3D hash noise for organic rocks/terrain
function hash3(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1597334677) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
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

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  return lerp(
    lerp(lerp(n000, n100, ux), lerp(n010, n110, ux), uy),
    lerp(lerp(n001, n101, ux), lerp(n011, n111, ux), uy),
    uz
  );
}

const _c1 = new THREE.Color();
const _c2 = new THREE.Color();
const _cOut = new THREE.Color();

function sampleColor(
  yRatio: number,
  color: string,
  gradientColor: string | undefined,
  useGradient: boolean
): string {
  if (!useGradient || !gradientColor) return color;
  _c1.set(color);
  _c2.set(gradientColor);
  _cOut.copy(_c1).lerp(_c2, THREE.MathUtils.clamp(yRatio, 0, 1));
  return '#' + _cOut.getHexString();
}

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildShadedRamp(baseHex: string, highlightHex: string, steps = 12): string[] {
  const out: string[] = [];
  const c1 = new THREE.Color(baseHex);
  const c2 = new THREE.Color(highlightHex);
  const tmp = new THREE.Color();
  for (let i = 0; i < steps; i++) {
    const t = steps > 1 ? i / (steps - 1) : 0;
    tmp.copy(c1).lerp(c2, t);
    out.push('#' + tmp.getHexString());
  }
  return out;
}

function darkenHex(hex: string, amount: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(Math.max(0.2, 1 - amount));
  return '#' + c.getHexString();
}

function generateTreeVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const W = Math.max(3, Math.round(params.width));
  const H = Math.max(4, Math.round(params.height));
  const D = Math.max(3, Math.round(params.depth));
  const opts: TreeGeneratorOptions = params.tree
    ? { ...TREE_SPECIES_PRESETS[params.tree.species]?.options, ...params.tree }
    : { ...TREE_SPECIES_PRESETS.oak.options };

  const rng = mulberry32((params.seed || 42) * 1664525 + 1013904223);
  const voxels: Record<string, string> = {};
  const woodKeys = new Set<string>();

  const barkDark = darkenHex(opts.barkColor, 0.2);
  const barkLight = sampleColor(0.22, opts.barkColor, '#d8c3a5', true);
  const barkRamp = buildShadedRamp(barkDark, barkLight, 6);
  const birchMarkColor = '#3a3733';

  const leafShadow = darkenHex(opts.leafColor, 0.24);
  const leafRamp = [
    ...buildShadedRamp(leafShadow, opts.leafColor, 4),
    ...buildShadedRamp(opts.leafColor, opts.leafHighlightColor, 6),
  ];

  const putWood = (ix: number, iy: number, iz: number) => {
    if (iy < 0) return;
    const key = `${ix},${iy},${iz}`;
    woodKeys.add(key);
    const n = hash3(ix, iy, iz, params.seed + 31);
    if (opts.species === 'birch' && n < 0.13 && iy % 2 === 0) {
      voxels[key] = birchMarkColor;
      return;
    }
    const idx = Math.min(barkRamp.length - 1, Math.floor(n * barkRamp.length));
    voxels[key] = barkRamp[idx];
  };

  const putLeaf = (ix: number, iy: number, iz: number, sunlitBias: number) => {
    if (iy < 0) return;
    const key = `${ix},${iy},${iz}`;
    if (woodKeys.has(key)) return; // Bark always wins over overlapping leaves
    const jitter = (hash3(ix, iy, iz, params.seed + 97) - 0.5) * opts.colorVariation;
    const t = THREE.MathUtils.clamp(0.45 + sunlitBias * 0.45 + jitter, 0, 1);
    const idx = Math.min(leafRamp.length - 1, Math.floor(t * leafRamp.length));
    voxels[key] = leafRamp[idx];
  };

  const drawTube = (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    r0: number,
    r1: number
  ) => {
    const dist = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const steps = Math.max(2, Math.ceil(dist * 2.2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      const pz = z0 + (z1 - z0) * t;
      const r = Math.max(0.45, r0 + (r1 - r0) * t);
      const ir = Math.ceil(r);
      const rSq = r * r;
      const cx = Math.round(px);
      const cy = Math.round(py);
      const cz = Math.round(pz);
      for (let dx = -ir; dx <= ir; dx++) {
        for (let dy = -ir; dy <= ir; dy++) {
          for (let dz = -ir; dz <= ir; dz++) {
            const ddx = cx + dx - px;
            const ddy = cy + dy - py;
            const ddz = cz + dz - pz;
            if (ddx * ddx + ddy * ddy + ddz * ddz <= rSq) {
              putWood(cx + dx, cy + dy, cz + dz);
            }
          }
        }
      }
    }
  };

  const paintLeafClump = (
    cx: number,
    cy: number,
    cz: number,
    radX: number,
    radY: number,
    radZ: number
  ) => {
    if (opts.foliageDensity <= 0 || radX <= 0.3 || radY <= 0.3 || radZ <= 0.3) return;
    const ix0 = Math.floor(cx - radX - 1);
    const ix1 = Math.ceil(cx + radX + 1);
    const iy0 = Math.max(1, Math.floor(cy - radY - 1));
    const iy1 = Math.ceil(cy + radY + 1);
    const iz0 = Math.floor(cz - radZ - 1);
    const iz1 = Math.ceil(cz + radZ + 1);

    for (let x = ix0; x <= ix1; x++) {
      const nx = (x - cx) / radX;
      const nx2 = nx * nx;
      if (nx2 > 1.35) continue;
      for (let y = iy0; y <= iy1; y++) {
        const ny = (y - cy) / radY;
        const ny2 = ny * ny;
        if (nx2 + ny2 > 1.35) continue;
        for (let z = iz0; z <= iz1; z++) {
          const nz = (z - cz) / radZ;
          const dist = Math.sqrt(nx2 + ny2 + nz * nz);
          const n = valueNoise3(x * 0.28 + 3.1, y * 0.28 + 5.7, z * 0.28 + 1.9, params.seed + 211);
          const surfaceThreshold = 0.86 + (n - 0.5) * 0.42;
          if (dist <= surfaceThreshold) {
            // Outer shell slightly airier when foliageDensity < 1
            const edgeFactor = dist > surfaceThreshold * 0.68 ? opts.foliageDensity : Math.min(1, opts.foliageDensity + 0.18);
            if (hash3(x, y, z, params.seed + 409) <= edgeFactor) {
              const sunlit = ny * 0.7 + (n - 0.5) * 0.4;
              putLeaf(x, y, z, sunlit);
            }
          }
        }
      }
    }
  };

  // Scale reference factors derived from W/H/D
  const cx = (W - 1) / 2;
  const cz = (D - 1) / 2;
  const horizSpan = Math.max(2, Math.min(W, D) * 0.5);
  const scaleFactor = Math.max(0.35, H / 22);

  const trunkH = Math.max(2, H * THREE.MathUtils.clamp(opts.trunkHeightRatio, 0.12, 0.94));
  const baseRadius = Math.max(0.5, opts.trunkThickness * Math.max(0.45, Math.min(W, D) / 18));
  const topRadius = Math.max(0.45, baseRadius * (1 - THREE.MathUtils.clamp(opts.trunkTaper, 0, 0.92)));

  // Curved trunk spine points
  const leanAngle = rng() * Math.PI * 2;
  const leanDist = opts.trunkCurve * horizSpan * 0.42;
  const midLeanDist = leanDist * (0.45 + rng() * 0.3);
  const midAngle = leanAngle + (rng() - 0.5) * 0.9;

  const trunkSegments = Math.max(5, Math.ceil(trunkH / 2.2));
  const spine: Array<{ x: number; y: number; z: number; r: number }> = [];
  for (let i = 0; i <= trunkSegments; i++) {
    const t = i / trunkSegments;
    const inv = 1 - t;
    // Quadratic Bezier trunk curve
    const cpx = cx + Math.cos(midAngle) * midLeanDist;
    const cpz = cz + Math.sin(midAngle) * midLeanDist;
    const ex = cx + Math.cos(leanAngle) * leanDist;
    const ez = cz + Math.sin(leanAngle) * leanDist;

    const sx = inv * inv * cx + 2 * inv * t * cpx + t * t * ex;
    const sz = inv * inv * cz + 2 * inv * t * cpz + t * t * ez;
    const sy = t * trunkH;
    // Extra root flare near y = 0
    const flare = t < 0.24 ? opts.rootFlare * baseRadius * 0.65 * Math.pow(1 - t / 0.24, 1.8) : 0;
    const sr = baseRadius + (topRadius - baseRadius) * Math.pow(t, 0.85) + flare;
    spine.push({ x: sx, y: sy, z: sz, r: sr });
  }

  for (let i = 0; i < spine.length - 1; i++) {
    const a = spine[i];
    const b = spine[i + 1];
    drawTube(a.x, a.y, a.z, b.x, b.y, b.z, a.r, b.r);
  }

  // Flared surface roots gripping the ground
  if (opts.rootFlare > 0.12) {
    const rootCount = Math.max(3, Math.min(8, Math.round(3 + opts.rootFlare * 4)));
    for (let r = 0; r < rootCount; r++) {
      const ang = (r / rootCount) * Math.PI * 2 + (rng() - 0.5) * 0.45;
      const rootLen = Math.max(1.5, baseRadius * (1.2 + opts.rootFlare * 1.8));
      const startY = Math.min(trunkH * 0.25, Math.max(1.2, baseRadius * 1.1));
      const rx1 = cx + Math.cos(ang) * rootLen;
      const rz1 = cz + Math.sin(ang) * rootLen;
      drawTube(cx, startY, cz, rx1, 0, rz1, Math.max(0.6, baseRadius * 0.58), 0.55);
    }
  }

  const trunkTop = spine[spine.length - 1];
  const canopyTips: Array<{ x: number; y: number; z: number; size: number }> = [];

  // Special canopy path: Pine / Evergreen Layered Whorls
  if (opts.canopyStyle === 'layered') {
    const crownStartY = Math.max(2, H * (1 - THREE.MathUtils.clamp(0.75 * opts.canopyScale, 0.25, 0.88)));
    const crownSpanY = Math.max(3, H - crownStartY);
    const tierCount = Math.max(3, Math.round(opts.branchCount + crownSpanY * 0.15));
    const maxTierRad = horizSpan * 0.92 * opts.canopyScale;

    // Extend central spire to top
    drawTube(trunkTop.x, trunkTop.y, trunkTop.z, trunkTop.x, H - 2, trunkTop.z, topRadius, 0.45);

    for (let ti = 0; ti < tierCount; ti++) {
      const t = ti / Math.max(1, tierCount - 1); // 0 = bottom wide tier, 1 = top apex
      const ty = crownStartY + t * crownSpanY;
      const tierRad = Math.max(1.2, maxTierRad * Math.pow(1 - t * 0.88, 0.92));
      const boughs = Math.max(4, Math.round(5 + (1 - t) * 5));
      const tierAngleOffset = ti * 2.39996; // Golden angle stagger

      for (let b = 0; b < boughs; b++) {
        const ang = tierAngleOffset + (b / boughs) * Math.PI * 2 + (rng() - 0.5) * 0.22;
        const len = tierRad * (0.82 + rng() * 0.24);
        const drop = (1 - t) * Math.min(2.6, len * 0.24);
        const steps = Math.max(2, Math.ceil(len * 1.4));
        for (let s = 0; s <= steps; s++) {
          const st = s / steps;
          const bx = trunkTop.x + Math.cos(ang) * len * st;
          const bz = trunkTop.z + Math.sin(ang) * len * st;
          const by = ty - drop * st * st;
          const leafRad = Math.max(0.85, (1.1 + (1 - st) * 0.95) * (opts.leafClusterRadius / 2.5) * Math.max(0.5, scaleFactor * 0.85));
          paintLeafClump(bx, by, bz, leafRad, Math.max(0.8, leafRad * 0.62), leafRad);
        }
      }
    }
    // Crisp pointed pine spire tip
    paintLeafClump(trunkTop.x, H - 1.5, trunkTop.z, 1.3, 2.2, 1.3);
    return voxels;
  }

  // Special canopy path: Palm Fronds
  if (opts.canopyStyle === 'fronds') {
    const frondCount = Math.max(3, Math.round(opts.branchCount));
    const frondLen = horizSpan * 0.95 * opts.canopyScale;
    const crownX = trunkTop.x;
    const crownY = Math.min(H - 2, trunkTop.y);
    const crownZ = trunkTop.z;

    // Small cluster of coconuts under crown
    for (let c = 0; c < 3; c++) {
      const ca = c * ((Math.PI * 2) / 3) + rng();
      const cocoX = Math.round(crownX + Math.cos(ca) * (topRadius + 0.7));
      const cocoZ = Math.round(crownZ + Math.sin(ca) * (topRadius + 0.7));
      const cocoY = Math.max(1, Math.round(crownY - 1));
      voxels[`${cocoX},${cocoY},${cocoZ}`] = barkDark;
    }

    for (let f = 0; f < frondCount; f++) {
      const ang = (f / frondCount) * Math.PI * 2 + (rng() - 0.5) * 0.28;
      const len = frondLen * (0.85 + rng() * 0.28);
      const lift = Math.max(1.5, len * 0.34);
      const droop = Math.max(2.0, len * 0.45);
      const steps = Math.max(6, Math.ceil(len * 2));
      const perpX = -Math.sin(ang);
      const perpZ = Math.cos(ang);

      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const dist = len * t;
        const fx = crownX + Math.cos(ang) * dist;
        const fz = crownZ + Math.sin(ang) * dist;
        const fy = crownY + Math.sin(t * Math.PI * 0.72) * lift - t * t * droop;
        const bladeHalfW = Math.sin(t * Math.PI) * Math.max(1.0, opts.leafClusterRadius * 0.85 * opts.canopyScale);

        putLeaf(Math.round(fx), Math.round(fy), Math.round(fz), 0.35 + (1 - t) * 0.35);
        const wSteps = Math.ceil(bladeHalfW);
        for (let w = 1; w <= wSteps; w++) {
          const wt = w / Math.max(1, wSteps);
          const sideDrop = wt * wt * 1.1;
          if (hash3(Math.round(fx + perpX * w), Math.round(fy), Math.round(fz + perpZ * w), params.seed + f) <= opts.foliageDensity) {
            putLeaf(Math.round(fx + perpX * w), Math.round(fy - sideDrop), Math.round(fz + perpZ * w), 0.1 - wt * 0.35);
          }
          if (hash3(Math.round(fx - perpX * w), Math.round(fy), Math.round(fz - perpZ * w), params.seed + f + 19) <= opts.foliageDensity) {
            putLeaf(Math.round(fx - perpX * w), Math.round(fy - sideDrop), Math.round(fz - perpZ * w), 0.1 - wt * 0.35);
          }
        }
      }
    }
    return voxels;
  }

  // Recursive Branch Builder (Oak, Birch, Willow, Cherry, Dead)
  const maxDepth = Math.max(1, Math.min(4, Math.round(opts.branchDepth)));
  const branchTotal = Math.max(0, Math.round(opts.branchCount));

  const growBranch = (
    sx: number,
    sy: number,
    sz: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    length: number,
    radius: number,
    depth: number
  ) => {
    const len = Math.max(1.5, length);
    const mag = Math.hypot(dirX, dirY, dirZ) || 1;
    const ux = dirX / mag;
    const uy = dirY / mag;
    const uz = dirZ / mag;

    // Gentle upward/gnarled mid-point bend
    const midX = sx + ux * len * 0.52 + (rng() - 0.5) * len * 0.18;
    const midY = sy + uy * len * 0.52 + (opts.canopyStyle === 'drooping' ? len * 0.12 : len * 0.08);
    const midZ = sz + uz * len * 0.52 + (rng() - 0.5) * len * 0.18;

    const ex = sx + ux * len;
    const ey = Math.min(H - 1.5, sy + uy * len);
    const ez = sz + uz * len;

    const midR = Math.max(0.45, radius * 0.76);
    const endR = Math.max(0.45, radius * 0.55);
    drawTube(sx, sy, sz, midX, midY, midZ, radius, midR);
    drawTube(midX, midY, midZ, ex, ey, ez, midR, endR);

    canopyTips.push({
      x: ex,
      y: ey,
      z: ez,
      size: depth >= maxDepth ? 1.0 : 0.72,
    });

    if (depth < maxDepth && len > 2.2) {
      const subCount = depth === 1 ? 2 + (rng() > 0.55 ? 1 : 0) : 2;
      const baseAz = Math.atan2(uz, ux);
      for (let c = 0; c < subCount; c++) {
        const subAz = baseAz + ((c / Math.max(1, subCount - 1)) - 0.5) * 1.55 + (rng() - 0.5) * 0.45;
        const subElev = 0.25 + rng() * 0.55;
        const subLen = len * (0.58 + rng() * 0.2);
        const startLerp = 0.62 + rng() * 0.35;
        const ox = sx + (ex - sx) * startLerp;
        const oy = sy + (ey - sy) * startLerp;
        const oz = sz + (ez - sz) * startLerp;
        growBranch(
          ox,
          oy,
          oz,
          Math.cos(subAz) * opts.branchSpread,
          subElev,
          Math.sin(subAz) * opts.branchSpread,
          subLen,
          Math.max(0.45, radius * 0.62),
          depth + 1
        );
      }
    }
  };

  for (let i = 0; i < branchTotal; i++) {
    const tHeight = 0.58 + (i / Math.max(1, branchTotal)) * 0.42;
    const spineIdx = Math.min(spine.length - 1, Math.floor(tHeight * (spine.length - 1)));
    const anchor = spine[spineIdx];
    const az = i * 2.39996 + rng() * 0.55; // Golden angle spread around trunk
    const elev = 0.45 + rng() * 0.55;
    const bLen = Math.max(2.5, horizSpan * (0.55 + rng() * 0.4) * opts.branchSpread);
    growBranch(
      anchor.x,
      anchor.y,
      anchor.z,
      Math.cos(az) * opts.branchSpread,
      elev,
      Math.sin(az) * opts.branchSpread,
      bLen,
      Math.max(0.55, anchor.r * 0.68),
      1
    );
  }

  // Always include crown apex tip
  canopyTips.push({
    x: trunkTop.x,
    y: Math.min(H - 2, trunkTop.y + Math.max(1.5, H * 0.14)),
    z: trunkTop.z,
    size: 1.18,
  });

  if (opts.canopyStyle === 'none' || opts.foliageDensity <= 0) {
    return voxels;
  }

  const baseClump = Math.max(1.1, opts.leafClusterRadius * opts.canopyScale * Math.max(0.55, scaleFactor * 0.92));

  for (const tip of canopyTips) {
    const rx = baseClump * tip.size * (0.9 + rng() * 0.25);
    const ry =
      opts.canopyStyle === 'sparse'
        ? rx * 0.52
        : opts.canopyStyle === 'drooping'
        ? rx * 0.68
        : rx * 0.78;
    const rz = baseClump * tip.size * (0.9 + rng() * 0.25);
    paintLeafClump(tip.x, tip.y, tip.z, rx, ry, rz);

    // Drooping Willow vine curtains hanging from outer canopy
    if (opts.canopyStyle === 'drooping') {
      const vineCount = Math.max(3, Math.round(rx * 2.2));
      for (let v = 0; v < vineCount; v++) {
        const va = rng() * Math.PI * 2;
        const vr = rx * (0.55 + rng() * 0.48);
        const vx = Math.round(tip.x + Math.cos(va) * vr);
        const vz = Math.round(tip.z + Math.sin(va) * vr);
        const startY = Math.round(tip.y);
        const vineLen = Math.max(3, Math.round((H * 0.35 + rng() * H * 0.28) * opts.canopyScale));
        for (let dy = 0; dy < vineLen; dy++) {
          const vy = startY - dy;
          if (vy <= 1) break;
          if (hash3(vx, vy, vz, params.seed + 701) <= Math.min(0.95, opts.foliageDensity + 0.08)) {
            putLeaf(vx, vy, vz, 0.25 - (dy / vineLen) * 0.65);
          }
        }
      }
    }
  }

  return voxels;
}

export function generateShapeVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const {
    type,
    width: rawW,
    height: rawH,
    depth: rawD,
    hollow,
    thickness: rawT,
    color,
    gradientColor,
    useGradient,
    seed,
  } = params;

  const W = Math.max(1, Math.round(rawW));
  const H = Math.max(1, Math.round(rawH));
  const D = Math.max(1, Math.round(rawD));
  const T = Math.max(1, Math.round(rawT));
  const voxels: Record<string, string> = {};

  if (type === 'empty') {
    voxels[voxelKey(0, 0, 0)] = color;
    return voxels;
  }

  if (type === 'tree') {
    return generateTreeVoxels(params);
  }
  if (type === 'terrain') {
    return generateTerrainVoxels(params);
  }
  if (type === 'building') {
    return generateBuildingVoxels(params);
  }
  if (type === 'spiral_stairs') {
    return generateSpiralStairsVoxels(params);
  }
  if (type === 'bridge') {
    return generateBridgeVoxels(params);
  }
  if (type === 'nature') {
    return generateNatureVoxels(params);
  }
  if (type === 'conduit') {
    return generateConduitVoxels(params);
  }
  if (type === 'text') {
    return generateTextOrImageVoxels(params);
  }
  if (type === 'fence') {
    return generateFenceVoxels(params);
  }
  if (type === 'water') {
    return generateWaterVoxels(params);
  }
  if (type === 'prop') {
    return generatePropVoxels(params);
  }
  if (type === 'island') {
    return generateIslandVoxels(params);
  }
  if (type === 'brick_wall') {
    return generateBrickWallVoxels(params);
  }
  if (type === 'ruin_tower') {
    return generateRuinTowerVoxels(params);
  }
  if (type === 'mushroom_cluster') {
    return generateMushroomClusterVoxels(params);
  }
  if (type === 'crystal_cluster') {
    return generateCrystalClusterVoxels(params);
  }

  const cx = (W - 1) / 2;
  const cy = (H - 1) / 2;
  const cz = (D - 1) / 2;
  const rx = Math.max(0.5, W / 2);
  const ry = Math.max(0.5, H / 2);
  const rz = Math.max(0.5, D / 2);

  // Precompute Y-gradient colors once (eliminates millions of color lerps on huge shapes!)
  const yColors = new Array<string>(H);
  for (let y = 0; y < H; y++) {
    const yRatio = H > 1 ? y / (H - 1) : 0;
    yColors[y] = sampleColor(yRatio, color, gradientColor, useGradient);
  }

  for (let x = 0; x < W; x++) {
    const nx = (x - cx) / rx;
    for (let y = 0; y < H; y++) {
      const ny = (y - cy) / ry;
      const rowColor = yColors[y];
      for (let z = 0; z < D; z++) {
        let filled = false;
        const nz = (z - cz) / rz;

        switch (type) {
          case 'box': {
            if (!hollow) {
              filled = true;
            } else {
              filled =
                x < T || x >= W - T ||
                y < T || y >= H - T ||
                z < T || z >= D - T;
            }
            break;
          }

          case 'sphere': {
            const d = nx * nx + ny * ny + nz * nz;
            if (d <= 1.0) {
              if (!hollow) {
                filled = true;
              } else {
                const inRx = Math.max(0.1, rx - T);
                const inRy = Math.max(0.1, ry - T);
                const inRz = Math.max(0.1, rz - T);
                const inD =
                  ((x - cx) / inRx) ** 2 +
                  ((y - cy) / inRy) ** 2 +
                  ((z - cz) / inRz) ** 2;
                filled = inD >= 1.0;
              }
            }
            break;
          }

          case 'cylinder': {
            const d = nx * nx + nz * nz;
            if (d <= 1.0) {
              if (!hollow) {
                filled = true;
              } else {
                const inRx = Math.max(0.1, rx - T);
                const inRz = Math.max(0.1, rz - T);
                const inD = ((x - cx) / inRx) ** 2 + ((z - cz) / inRz) ** 2;
                filled = inD >= 1.0;
              }
            }
            break;
          }

          case 'cone': {
            const t = H > 1 ? (H - 0.5 - y) / (H - 0.5) : 1;
            const d = Math.sqrt(nx * nx + nz * nz);
            const isApex = y === H - 1 && Math.abs(x - cx) <= 0.51 && Math.abs(z - cz) <= 0.51;
            if (d <= t || isApex) {
              if (!hollow) {
                filled = true;
              } else {
                const wallNorm = T / Math.max(1, Math.min(rx, rz));
                filled = d >= t - wallNorm || y === 0 || isApex;
              }
            }
            break;
          }

          case 'pyramid': {
            const t = H > 1 ? (H - 0.5 - y) / (H - 0.5) : 1;
            const d = Math.max(Math.abs(nx), Math.abs(nz));
            const isApex = y === H - 1 && Math.abs(x - cx) <= 0.51 && Math.abs(z - cz) <= 0.51;
            if (d <= t || isApex) {
              if (!hollow) {
                filled = true;
              } else {
                const wallNorm = T / Math.max(1, Math.min(rx, rz));
                filled = d >= t - wallNorm || y === 0 || isApex;
              }
            }
            break;
          }

          case 'dome': {
            const domeY = y / Math.max(1, H);
            const d = nx * nx + domeY * domeY + nz * nz;
            if (d <= 1.0) {
              if (!hollow) {
                filled = true;
              } else {
                const inRx = Math.max(0.1, rx - T);
                const inH = Math.max(0.1, H - T);
                const inRz = Math.max(0.1, rz - T);
                const inD =
                  ((x - cx) / inRx) ** 2 +
                  (y / inH) ** 2 +
                  ((z - cz) / inRz) ** 2;
                filled = inD >= 1.0;
              }
            }
            break;
          }

          case 'torus': {
            const rXZ = Math.sqrt(nx * nx + nz * nz);
            const majorNorm = 0.68;
            const minorNorm = 0.32;
            const dRad = (rXZ - majorNorm) / minorNorm;
            filled = dRad * dRad + ny * ny <= 1.0;
            break;
          }

          case 'arch': {
            const pillarW = Math.max(1, Math.round(W * 0.24));
            const archCenterY = Math.floor(H * 0.45);
            const innerRx = Math.max(0.5, W / 2 - pillarW);
            const innerRy = Math.max(0.5, (H - archCenterY) * 0.65);
            if (y < archCenterY) {
              filled = x < pillarW || x >= W - pillarW;
            } else {
              const edx = (x - cx) / innerRx;
              const edy = (y - archCenterY) / innerRy;
              filled = edx * edx + edy * edy >= 1.0;
            }
            break;
          }

          case 'wedge': {
            const slopeHeight = ((W - 1 - x) / Math.max(1, W - 1)) * (H - 1);
            filled = y <= Math.round(slopeHeight);
            break;
          }

          case 'stairs': {
            const steps = Math.max(2, Math.min(W, H));
            const stepIdx = Math.floor((x / W) * steps);
            const maxStepY = Math.ceil(((stepIdx + 1) / steps) * H);
            filled = y < maxStepY;
            break;
          }

          case 'frame': {
            const onX = x < T || x >= W - T;
            const onY = y < T || y >= H - T;
            const onZ = z < T || z >= D - T;
            const edges = (onX ? 1 : 0) + (onY ? 1 : 0) + (onZ ? 1 : 0);
            filled = edges >= 2;
            break;
          }

          case 'octahedron': {
            const ox = W <= 2 ? 0 : Math.max(0, Math.abs(x - cx) - (W % 2 === 0 ? 0.5 : 0)) / Math.max(0.5, cx - (W % 2 === 0 ? 0.5 : 0));
            const oy = H <= 2 ? 0 : Math.max(0, Math.abs(y - cy) - (H % 2 === 0 ? 0.5 : 0)) / Math.max(0.5, cy - (H % 2 === 0 ? 0.5 : 0));
            const oz = D <= 2 ? 0 : Math.max(0, Math.abs(z - cz) - (D % 2 === 0 ? 0.5 : 0)) / Math.max(0.5, cz - (D % 2 === 0 ? 0.5 : 0));
            filled = ox + oy + oz <= 1.02;
            break;
          }

          case 'capsule': {
            const capH = Math.min(ry, (rx + rz) * 0.5);
            const bodyHalfH = Math.max(0, ry - capH);
            const dy = Math.max(0, Math.abs(y - cy) - bodyHalfH);
            const nCapY = capH > 0 ? dy / capH : 0;
            filled = nx * nx + nz * nz + nCapY * nCapY <= 1.0;
            break;
          }

          case 'star': {
            const angle = Math.atan2(nz, nx);
            const dist = Math.sqrt(nx * nx + nz * nz);
            const spikes = 5;
            const starR = 0.68 + 0.32 * Math.cos(angle * spikes);
            filled = dist <= starR;
            break;
          }

          case 'rock': {
            const baseDist = Math.sqrt(nx * nx + ny * ny + nz * nz);
            const n1 = valueNoise3(nx * 1.35 + 4.1, ny * 1.35 + 4.1, nz * 1.35 + 4.1, seed);
            const n2 = valueNoise3(nx * 2.7 + 9.3, ny * 2.7 + 9.3, nz * 2.7 + 9.3, seed + 17) * 0.35;
            const threshold = 0.88 + (n1 + n2 - 0.65) * 0.36;
            // Flatten bottom slightly so it sits grounded
            const bottomFlat = y === 0 ? 0.1 : 0;
            filled = baseDist <= threshold + bottomFlat;
            break;
          }
        }

        if (filled) {
          voxels[`${x},${y},${z}`] = rowColor;
        }
      }
    }
  }

  return voxels;
}

export function createVoxelShapeFromParams(
  params: ShapeGeneratorParams,
  position: [number, number, number] = [0, 0, 0],
  customName?: string
): VoxelShape {
  const voxels = generateShapeVoxels(params);
  const bounds = getShapeBounds(voxels);
  const meta = SHAPE_PRIMITIVES.find((p) => p.type === params.type);
  const label = customName || meta?.label.split(' / ')[0] || 'Shape';

  const normalizedGen: ShapeGeneratorParams = {
    ...params,
    width: Math.max(1, Math.round(params.width)),
    height: Math.max(1, Math.round(params.height)),
    depth: Math.max(1, Math.round(params.depth)),
    thickness: Math.max(1, Math.round(params.thickness)),
  };

  return {
    id: generateId('shape'),
    name: label,
    visible: true,
    locked: false,
    position: [Math.round(position[0]), Math.round(position[1]), Math.round(position[2])],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pivot: integerPivotForBounds(bounds, 'bottom'),
    finish: 'matte',
    voxels,
    generator: params.type === 'empty' ? undefined : normalizedGen,
    generatorPainted: false,
  };
}
