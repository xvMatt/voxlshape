import { ShapeGeneratorParams, Vec3, VoxelShape } from '../types/voxel';
import {
  getShapeBounds,
  integerPivotForBounds,
  parseVoxelKey,
  VoxelBounds,
  voxelKey,
} from './voxelMath';
import { generateShapeVoxels } from './shapeGenerators';

export type VoxelScaleMode = 'auto' | 'smooth' | 'blocky';

export interface SmartScaleResult {
  voxels: Record<string, string>;
  pivot: Vec3;
  generator?: ShapeGeneratorParams;
  usedParametric: boolean;
}

/**
 * Transfer custom painted colors from an older voxel grid onto a freshly regenerated
 * parametric voxel silhouette using normalized nearest-occupied lookup.
 */
function transferPaintedColors(
  newVoxels: Record<string, string>,
  newBounds: VoxelBounds,
  oldVoxels: Record<string, string>,
  oldBounds: VoxelBounds
): Record<string, string> {
  if (oldBounds.count === 0 || newBounds.count === 0) return newVoxels;

  const [oMinX, oMinY, oMinZ] = oldBounds.min;
  const [oW, oH, oD] = oldBounds.size;
  const [nMinX, nMinY, nMinZ] = newBounds.min;
  const [nW, nH, nD] = newBounds.size;

  const fallbackColor = Object.values(oldVoxels)[0] || '#808080';
  const colored: Record<string, string> = {};

  for (const k in newVoxels) {
    const [nx, ny, nz] = parseVoxelKey(k);
    const sx = oMinX + Math.min(oW - 1, Math.floor(((nx - nMinX + 0.5) / nW) * oW));
    const sy = oMinY + Math.min(oH - 1, Math.floor(((ny - nMinY + 0.5) / nH) * oH));
    const sz = oMinZ + Math.min(oD - 1, Math.floor(((nz - nMinZ + 0.5) / nD) * oD));

    let col = oldVoxels[`${sx},${sy},${sz}`];
    if (!col) {
      // Search 3×3×3 neighborhood for closest painted voxel
      let bestDistSq = Infinity;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            const c = oldVoxels[`${sx + dx},${sy + dy},${sz + dz}`];
            if (c) {
              const dSq = dx * dx + dy * dy + dz * dz;
              if (dSq < bestDistSq) {
                bestDistSq = dSq;
                col = c;
              }
            }
          }
        }
      }
    }
    colored[k] = col || newVoxels[k] || fallbackColor;
  }

  return colored;
}

/**
 * Smooth trilinear occupancy resampling for custom sculpted or imported voxel shapes:
 * - Preserves 100% razor-sharp flat walls & box corners (clamped exterior lookup)
 * - Smoothly interpolates curved arches, spheres, rings, and diagonals into crisp 1-voxel steps
 * - Preserves exact palette colors without color blurring
 */
function resampleVoxelsTrilinearSmooth(
  voxels: Record<string, string>,
  sourceBounds: VoxelBounds,
  tw: number,
  th: number,
  td: number,
  outMinX: number,
  outMinY: number,
  outMinZ: number,
  maxVoxels = Number.POSITIVE_INFINITY
): Record<string, string> {
  const [minX, minY, minZ] = sourceBounds.min;
  const [W, H, D] = sourceBounds.size;

  // Build compact flat occupancy & color arrays for fast inner-loop trilinear sampling
  const totalSrc = W * H * D;
  const occ = new Uint8Array(totalSrc);
  const colors = new Array<string | undefined>(totalSrc);
  const strideX = H * D;
  const strideY = D;

  for (const k in voxels) {
    const color = voxels[k];
    const [x, y, z] = parseVoxelKey(k);
    const lx = x - minX;
    const ly = y - minY;
    const lz = z - minZ;
    if (lx >= 0 && lx < W && ly >= 0 && ly < H && lz >= 0 && lz < D) {
      const idx = lx * strideX + ly * strideY + lz;
      occ[idx] = 1;
      colors[idx] = color;
    }
  }

  const next: Record<string, string> = {};
  let count = 0;

  const isDownscaling = tw < W || th < H || td < D;

  for (let tx = 0; tx < tw && count < maxVoxels; tx++) {
    const fx = Math.max(0, Math.min(W - 1, ((tx + 0.5) / tw) * W - 0.5));
    const x0 = Math.floor(fx);
    const x1 = Math.min(W - 1, x0 + 1);
    const wx = fx - x0;
    const ix0 = x0 * strideX;
    const ix1 = x1 * strideX;

    for (let ty = 0; ty < th && count < maxVoxels; ty++) {
      const fy = Math.max(0, Math.min(H - 1, ((ty + 0.5) / th) * H - 0.5));
      const y0 = Math.floor(fy);
      const y1 = Math.min(H - 1, y0 + 1);
      const wy = fy - y0;
      const iy0 = y0 * strideY;
      const iy1 = y1 * strideY;

      for (let tz = 0; tz < td && count < maxVoxels; tz++) {
        const fz = Math.max(0, Math.min(D - 1, ((tz + 0.5) / td) * D - 0.5));
        const z0 = Math.floor(fz);
        const z1 = Math.min(D - 1, z0 + 1);
        const wz = fz - z0;

        const i000 = ix0 + iy0 + z0;
        const i100 = ix1 + iy0 + z0;
        const i010 = ix0 + iy1 + z0;
        const i110 = ix1 + iy1 + z0;
        const i001 = ix0 + iy0 + z1;
        const i101 = ix1 + iy0 + z1;
        const i011 = ix0 + iy1 + z1;
        const i111 = ix1 + iy1 + z1;

        const c00 = occ[i000] * (1 - wx) + occ[i100] * wx;
        const c10 = occ[i010] * (1 - wx) + occ[i110] * wx;
        const c01 = occ[i001] * (1 - wx) + occ[i101] * wx;
        const c11 = occ[i011] * (1 - wx) + occ[i111] * wx;
        const c0 = c00 * (1 - wy) + c10 * wy;
        const c1 = c01 * (1 - wy) + c11 * wy;
        const density = c0 * (1 - wz) + c1 * wz;

        // Slightly forgiving threshold when downscaling so thin arches/walls stay connected
        const threshold = isDownscaling ? 0.42 : 0.5;
        if (density >= threshold) {
          // Pick exact palette color from the nearest occupied corner of the trilinear cell
          const nx = Math.max(0, Math.min(W - 1, Math.round(fx)));
          const ny = Math.max(0, Math.min(H - 1, Math.round(fy)));
          const nz = Math.max(0, Math.min(D - 1, Math.round(fz)));
          let col = colors[nx * strideX + ny * strideY + nz];

          if (!col) {
            const cornerIndices = [i000, i100, i010, i110, i001, i101, i011, i111];
            const cornerWeights = [
              (1 - wx) * (1 - wy) * (1 - wz),
              wx * (1 - wy) * (1 - wz),
              (1 - wx) * wy * (1 - wz),
              wx * wy * (1 - wz),
              (1 - wx) * (1 - wy) * wz,
              wx * (1 - wy) * wz,
              (1 - wx) * wy * wz,
              wx * wy * wz,
            ];
            let bestW = -1;
            for (let ci = 0; ci < 8; ci++) {
              const cc = colors[cornerIndices[ci]];
              if (cc && cornerWeights[ci] > bestW) {
                bestW = cornerWeights[ci];
                col = cc;
              }
            }
          }

          if (col) {
            next[`${outMinX + tx},${outMinY + ty},${outMinZ + tz}`] = col;
            count++;
          }
        }
      }
    }
  }

  return next;
}

/**
 * Nearest-neighbor blocky voxel scaling (classic 2×2×2 pixel-art subdivision)
 */
function resampleVoxelsBlocky(
  voxels: Record<string, string>,
  sourceBounds: VoxelBounds,
  tw: number,
  th: number,
  td: number,
  outMinX: number,
  outMinY: number,
  outMinZ: number,
  maxVoxels = Number.POSITIVE_INFINITY
): Record<string, string> {
  const [minX, minY, minZ] = sourceBounds.min;
  const [W, H, D] = sourceBounds.size;
  const next: Record<string, string> = {};
  let count = 0;

  for (let tx = 0; tx < tw && count < maxVoxels; tx++) {
    const sx = minX + Math.min(W - 1, Math.floor((tx / tw) * W));
    for (let ty = 0; ty < th && count < maxVoxels; ty++) {
      const sy = minY + Math.min(H - 1, Math.floor((ty / th) * H));
      for (let tz = 0; tz < td && count < maxVoxels; tz++) {
        const sz = minZ + Math.min(D - 1, Math.floor((tz / td) * D));
        const col = voxels[`${sx},${sy},${sz}`];
        if (col) {
          next[`${outMinX + tx},${outMinY + ty},${outMinZ + tz}`] = col;
          count++;
        }
      }
    }
  }

  return next;
}

/**
 * Smart Hybrid Voxel Scaler:
 * 1. If the shape has a live parametric recipe (from + New Shape, e.g. Torus, Archway, Sphere, Dome, Stairs)
 *    and mode !== 'blocky', it re-evaluates the exact + New Shape geometry at (tw × th × td)!
 *    Custom paint jobs on parametric shapes are preserved via color transfer.
 * 2. Otherwise, for custom sculpted or imported shapes, uses Smooth Trilinear Occupancy Resampling
 *    (keeping flat walls/corners razor-sharp while smoothing curves into proper 1-voxel steps)
 *    or Blocky nearest-neighbor duplication when requested.
 */
export function computeSmartScaledVoxels(
  shape: VoxelShape,
  sourceBounds: VoxelBounds,
  targetW: number,
  targetH: number,
  targetD: number,
  options?: {
    anchorPivot?: Vec3;
    mode?: VoxelScaleMode;
    maxVoxels?: number;
  }
): SmartScaleResult {
  const mode = options?.mode ?? 'auto';
  const maxVoxels = options?.maxVoxels ?? Number.POSITIVE_INFINITY;
  const tw = Math.max(1, Math.round(targetW));
  const th = Math.max(1, Math.round(targetH));
  const td = Math.max(1, Math.round(targetD));

  if (sourceBounds.count === 0) {
    return { voxels: {}, pivot: [...shape.pivot], generator: shape.generator, usedParametric: false };
  }

  const [W, H, D] = sourceBounds.size;
  if (tw === W && th === H && td === D) {
    return {
      voxels: { ...shape.voxels },
      pivot: [Math.round(shape.pivot[0]), Math.round(shape.pivot[1]), Math.round(shape.pivot[2])],
      generator: shape.generator ? { ...shape.generator } : undefined,
      usedParametric: Boolean(shape.generator && mode !== 'blocky'),
    };
  }

  const anchorPivot = options?.anchorPivot;
  const outMinX = anchorPivot ? Math.round(anchorPivot[0]) - Math.floor(tw / 2) : 0;
  const outMinY = anchorPivot ? sourceBounds.min[1] : 0;
  const outMinZ = anchorPivot ? Math.round(anchorPivot[2]) - Math.floor(td / 2) : 0;

  // Tier 1: Exact Live Parametric Regeneration (matches + New Shape 100%!)
  if (shape.generator && mode !== 'blocky') {
    const scaleGenAxis = (origGen: number, origBound: number, targetBound: number): number => {
      if (targetBound === origBound) return origGen;
      const scaled = Math.round(origGen * (targetBound / Math.max(1, origBound)));
      if (scaled === origGen) {
        return Math.max(1, origGen + (targetBound > origBound ? 1 : -1));
      }
      return Math.max(1, scaled);
    };

    const nextGen: ShapeGeneratorParams = {
      ...shape.generator,
      width: scaleGenAxis(shape.generator.width, W, tw),
      height: scaleGenAxis(shape.generator.height, H, th),
      depth: scaleGenAxis(shape.generator.depth, D, td),
    };

    const rawGenerated = generateShapeVoxels(nextGen);
    const rawBounds = getShapeBounds(rawGenerated);

    // Transfer user's painted colors if they painted over the parametric shape
    const coloredRaw = shape.generatorPainted
      ? transferPaintedColors(rawGenerated, rawBounds, shape.voxels, sourceBounds)
      : rawGenerated;

    // Shift voxels if anchoring around an existing gizmo pivot so the shape never jumps during drag
    if (anchorPivot && rawBounds.count > 0) {
      const shifted: Record<string, string> = {};
      const genCenterX = Math.floor((rawBounds.min[0] + rawBounds.max[0] + 1) / 2);
      const genCenterZ = Math.floor((rawBounds.min[2] + rawBounds.max[2] + 1) / 2);
      const dx = Math.round(anchorPivot[0]) - genCenterX;
      const dy = sourceBounds.min[1] - rawBounds.min[1];
      const dz = Math.round(anchorPivot[2]) - genCenterZ;
      for (const k in coloredRaw) {
        const col = coloredRaw[k];
        const [x, y, z] = parseVoxelKey(k);
        shifted[`${x + dx},${y + dy},${z + dz}`] = col;
      }
      return {
        voxels: shifted,
        pivot: [Math.round(anchorPivot[0]), Math.round(anchorPivot[1]), Math.round(anchorPivot[2])],
        generator: nextGen,
        usedParametric: true,
      };
    }

    return {
      voxels: coloredRaw,
      pivot: integerPivotForBounds(rawBounds, 'bottom'),
      generator: nextGen,
      usedParametric: true,
    };
  }

  // Tier 2 / 3: Smooth Trilinear Occupancy vs Blocky Nearest-Neighbor
  const totalSrcCells = W * H * D;
  const useSmooth = mode !== 'blocky' && totalSrcCells <= 8_000_000;

  let nextVoxels = useSmooth
    ? resampleVoxelsTrilinearSmooth(
        shape.voxels,
        sourceBounds,
        tw,
        th,
        td,
        outMinX,
        outMinY,
        outMinZ,
        maxVoxels
      )
    : resampleVoxelsBlocky(
        shape.voxels,
        sourceBounds,
        tw,
        th,
        td,
        outMinX,
        outMinY,
        outMinZ,
        maxVoxels
      );

  // Fallback safeguard if extreme downscaling emptied a sparse shape
  if (Object.keys(nextVoxels).length === 0) {
    nextVoxels = resampleVoxelsBlocky(
      shape.voxels,
      sourceBounds,
      tw,
      th,
      td,
      outMinX,
      outMinY,
      outMinZ,
      maxVoxels
    );
  }

  const nextBounds = getShapeBounds(nextVoxels);
  const pivot: Vec3 = anchorPivot
    ? [Math.round(anchorPivot[0]), Math.round(anchorPivot[1]), Math.round(anchorPivot[2])]
    : integerPivotForBounds(nextBounds, 'bottom');

  return {
    voxels: nextVoxels,
    pivot,
    generator: mode === 'blocky' ? undefined : shape.generator,
    usedParametric: false,
  };
}

/**
 * Smart resize of a VoxelShape to exact integer dimensions (W × H × D)
 */
export function resizeShapeVoxelsSmart(
  shape: VoxelShape,
  targetW: number,
  targetH: number,
  targetD: number,
  mode: VoxelScaleMode = 'auto'
): VoxelShape {
  const bounds = getShapeBounds(shape.voxels);
  if (bounds.count === 0) return shape;

  const res = computeSmartScaledVoxels(shape, bounds, targetW, targetH, targetD, { mode });
  return {
    ...shape,
    position: [
      Math.round(shape.position[0]),
      Math.round(shape.position[1]),
      Math.round(shape.position[2]),
    ],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pivot: res.pivot,
    voxels: res.voxels,
    generator: res.generator,
    generatorPainted: res.generator ? shape.generatorPainted : false,
  };
}

/**
 * Smart uniform scale (e.g. ÷2, ×2, ×3) of a VoxelShape
 */
export function scaleShapeVoxelsSmart(
  shape: VoxelShape,
  factor: number,
  mode: VoxelScaleMode = 'auto'
): VoxelShape {
  const bounds = getShapeBounds(shape.voxels);
  if (bounds.count === 0) return shape;
  const tw = Math.max(1, Math.round(bounds.size[0] * factor));
  const th = Math.max(1, Math.round(bounds.size[1] * factor));
  const td = Math.max(1, Math.round(bounds.size[2] * factor));
  return resizeShapeVoxelsSmart(shape, tw, th, td, mode);
}

/** Helper to check if a voxel key exists (re-export convenience) */
export { voxelKey };
