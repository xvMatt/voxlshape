import { VoxelMaterial, VoxelShape } from '../types/voxel';
import { materialKey, resolveVoxelMaterial } from './voxelMaterials';
import { parseVoxelKey } from './voxelMath';

export interface PackedVoxelVolume {
  /** Tight world-space minimum corner of the packed volume (in voxel units) */
  origin: [number, number, number];
  /** Volume voxel dimensions along X, Y, Z (each >= 1, <= maxDim) */
  dims: [number, number, number];
  /** Scale factor converting 1 volume cell -> world voxel units (>= 1 if downsampled) */
  cellSize: number;
  /** Packed RGBA8 data (length = dims[0]*dims[1]*dims[2]*4): RGB = sRGB color, A = matSlot (0=air, 1..255=material) */
  voxelData: Uint8Array;
  /** 256 x 2 RGBA8 material lookup table:
   *  Row 0 (y=0): R=roughness, G=metalness, B=opacity, A=emission (mapped 0..4 -> 0..255)
   *  Row 1 (y=1): R=clearcoat, G=ior ((ior-1)/1.5 -> 0..255), B=0, A=0
   */
  materialLut: Uint8Array;
  /** Number of unique materials packed (max 255) */
  materialCount: number;
  /** Number of occupied cells */
  filledCells: number;
  /** Total source voxels */
  sourceVoxels: number;
  /** True if the scene exceeded maxDim and was stride-downsampled to stay GPU-fast */
  downsampled: boolean;
}

const DEFAULT_MAX_DIM = 160;
const MAX_TOTAL_CELLS = 160 * 160 * 128; // ~13 MB RGBA8 VRAM max

/**
 * Packs all visible shapes (respecting integer position, pivot, per-voxel PBR materials,
 * and shape-level PBR overrides) into a compact RGBA8 3D volume suitable for WebGL2
 * Amanatides-Woo DDA GPU path tracing.
 */
export function packSceneToVoxelVolume(
  shapes: VoxelShape[],
  modelMaterials?: VoxelMaterial[],
  maxDim = DEFAULT_MAX_DIM
): PackedVoxelVolume {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  let sourceVoxels = 0;

  const visibleShapes = shapes.filter((s) => s.visible);

  // Pass 1: Compute tight world-space integer bounds
  for (let si = 0; si < visibleShapes.length; si++) {
    const s = visibleShapes[si];
    const ox = s.position[0] - s.pivot[0];
    const oy = s.position[1] - s.pivot[1];
    const oz = s.position[2] - s.pivot[2];
    const vox = s.voxels;
    for (const key in vox) {
      const [lx, ly, lz] = parseVoxelKey(key);
      const wx = lx + ox;
      const wy = ly + oy;
      const wz = lz + oz;
      if (wx < minX) minX = wx;
      if (wy < minY) minY = wy;
      if (wz < minZ) minZ = wz;
      if (wx > maxX) maxX = wx;
      if (wy > maxY) maxY = wy;
      if (wz > maxZ) maxZ = wz;
      sourceVoxels++;
    }
  }

  // Empty scene fallback: 1x1x1 empty volume
  const materialLut = new Uint8Array(256 * 2 * 4);
  if (sourceVoxels === 0 || !Number.isFinite(minX)) {
    return {
      origin: [0, 0, 0],
      dims: [1, 1, 1],
      cellSize: 1,
      voxelData: new Uint8Array(4),
      materialLut,
      materialCount: 0,
      filledCells: 0,
      sourceVoxels: 0,
      downsampled: false,
    };
  }

  // 1-cell border margin helps safe boundary DDA checks
  const spanX = Math.max(1, Math.floor(maxX - minX) + 1);
  const spanY = Math.max(1, Math.floor(maxY - minY) + 1);
  const spanZ = Math.max(1, Math.floor(maxZ - minZ) + 1);

  let cellSize = 1;
  while (
    Math.ceil(spanX / cellSize) > maxDim ||
    Math.ceil(spanY / cellSize) > maxDim ||
    Math.ceil(spanZ / cellSize) > maxDim ||
    Math.ceil(spanX / cellSize) * Math.ceil(spanY / cellSize) * Math.ceil(spanZ / cellSize) > MAX_TOTAL_CELLS
  ) {
    cellSize += 1;
  }

  const dx = Math.max(1, Math.ceil(spanX / cellSize));
  const dy = Math.max(1, Math.ceil(spanY / cellSize));
  const dz = Math.max(1, Math.ceil(spanZ / cellSize));
  const voxelData = new Uint8Array(dx * dy * dz * 4);

  const matSlotByKey = new Map<string, number>();
  let nextSlot = 1;

  const getMatSlot = (spec: VoxelMaterial): number => {
    const k = materialKey(spec);
    const existing = matSlotByKey.get(k);
    if (existing !== undefined) return existing;
    const slot = nextSlot < 256 ? nextSlot++ : 255;
    matSlotByKey.set(k, slot);

    const row0 = slot * 4;
    materialLut[row0] = Math.max(0, Math.min(255, Math.round(spec.roughness * 255)));
    materialLut[row0 + 1] = Math.max(0, Math.min(255, Math.round(spec.metalness * 255)));
    materialLut[row0 + 2] = Math.max(0, Math.min(255, Math.round(spec.opacity * 255)));
    materialLut[row0 + 3] = Math.max(0, Math.min(255, Math.round((spec.emissionStrength / 4.0) * 255)));

    const row1 = (256 + slot) * 4;
    materialLut[row1] = Math.max(0, Math.min(255, Math.round((spec.clearcoat ?? 0) * 255)));
    materialLut[row1 + 1] = Math.max(0, Math.min(255, Math.round((((spec.ior ?? 1.5) - 1.0) / 1.5) * 255)));
    materialLut[row1 + 2] = 0;
    materialLut[row1 + 3] = 0;
    return slot;
  };

  let filledCells = 0;
  const invCell = 1 / cellSize;

  // Pass 2: Populate RGBA8 volume (direct hex RGB + material LUT index in Alpha)
  for (let si = 0; si < visibleShapes.length; si++) {
    const s = visibleShapes[si];
    const ox = s.position[0] - s.pivot[0];
    const oy = s.position[1] - s.pivot[1];
    const oz = s.position[2] - s.pivot[2];
    const vox = s.voxels;
    const matMap = s.voxelMaterials;
    const hasMatMap = Boolean(matMap && Object.keys(matMap).length > 0);
    const defaultSlot = getMatSlot(
      resolveVoxelMaterial(null, modelMaterials, s.finish, s.materialOverrides)
    );

    for (const key in vox) {
      const hex = vox[key];
      const [lx, ly, lz] = parseVoxelKey(key);
      const ix = Math.floor((lx + ox - minX) * invCell);
      const iy = Math.floor((ly + oy - minY) * invCell);
      const iz = Math.floor((lz + oz - minZ) * invCell);
      if (ix < 0 || ix >= dx || iy < 0 || iy >= dy || iz < 0 || iz >= dz) continue;

      const offset = (ix + iy * dx + iz * dx * dy) * 4;
      if (voxelData[offset + 3] === 0) filledCells++;

      // Fast ASCII hex parse (no regex / no allocation)
      const hStart = hex.charCodeAt(0) === 35 ? 1 : 0;
      const r = parseInt(hex.slice(hStart, hStart + 2), 16) || 0;
      const g = parseInt(hex.slice(hStart + 2, hStart + 4), 16) || 0;
      const b = parseInt(hex.slice(hStart + 4, hStart + 6), 16) || 0;

      let slot = defaultSlot;
      if (hasMatMap) {
        const mId = matMap![key];
        if (mId) {
          slot = getMatSlot(
            resolveVoxelMaterial(mId, modelMaterials, s.finish, s.materialOverrides)
          );
        }
      }

      voxelData[offset] = r;
      voxelData[offset + 1] = g;
      voxelData[offset + 2] = b;
      voxelData[offset + 3] = slot;
    }
  }

  return {
    origin: [Math.floor(minX), Math.floor(minY), Math.floor(minZ)],
    dims: [dx, dy, dz],
    cellSize,
    voxelData,
    materialLut,
    materialCount: nextSlot - 1,
    filledCells,
    sourceVoxels,
    downsampled: cellSize > 1,
  };
}

/**
 * Lightweight CPU Amanatides-Woo DDA raycast against the packed volume for
 * click-to-focus Depth of Field inside Render mode.
 */
export function raycastPackedVolume(
  vol: PackedVoxelVolume,
  ro: [number, number, number],
  rd: [number, number, number]
): number | null {
  const [ox, oy, oz] = vol.origin;
  const [dx, dy, dz] = vol.dims;
  const cs = vol.cellSize;

  // Convert ray to volume grid coordinates
  const gx = (ro[0] - ox) / cs;
  const gy = (ro[1] - oy) / cs;
  const gz = (ro[2] - oz) / cs;
  const rx = rd[0];
  const ry = rd[1];
  const rz = rd[2];

  // Ray-AABB intersection against [0,dims]
  const invX = Math.abs(rx) > 1e-6 ? 1 / rx : 1e9;
  const invY = Math.abs(ry) > 1e-6 ? 1 / ry : 1e9;
  const invZ = Math.abs(rz) > 1e-6 ? 1 / rz : 1e9;

  const t1x = (0 - gx) * invX;
  const t2x = (dx - gx) * invX;
  const t1y = (0 - gy) * invY;
  const t2y = (dy - gy) * invY;
  const t1z = (0 - gz) * invZ;
  const t2z = (dz - gz) * invZ;

  const tMin = Math.max(0, Math.min(t1x, t2x), Math.min(t1y, t2y), Math.min(t1z, t2z));
  const tMax = Math.min(Math.max(t1x, t2x), Math.max(t1y, t2y), Math.max(t1z, t2z));
  if (tMin > tMax || tMax < 0) return null;

  const startT = tMin + 1e-4;
  let ix = Math.floor(gx + rx * startT);
  let iy = Math.floor(gy + ry * startT);
  let iz = Math.floor(gz + rz * startT);

  const stepX = rx >= 0 ? 1 : -1;
  const stepY = ry >= 0 ? 1 : -1;
  const stepZ = rz >= 0 ? 1 : -1;

  const tDeltaX = Math.abs(rx) > 1e-6 ? Math.abs(1 / rx) : 1e9;
  const tDeltaY = Math.abs(ry) > 1e-6 ? Math.abs(1 / ry) : 1e9;
  const tDeltaZ = Math.abs(rz) > 1e-6 ? Math.abs(1 / rz) : 1e9;

  let tMaxX =
    Math.abs(rx) > 1e-6
      ? (stepX > 0 ? ix + 1 - (gx + rx * startT) : gx + rx * startT - ix) * tDeltaX
      : 1e9;
  let tMaxY =
    Math.abs(ry) > 1e-6
      ? (stepY > 0 ? iy + 1 - (gy + ry * startT) : gy + ry * startT - iy) * tDeltaY
      : 1e9;
  let tMaxZ =
    Math.abs(rz) > 1e-6
      ? (stepZ > 0 ? iz + 1 - (gz + rz * startT) : gz + rz * startT - iz) * tDeltaZ
      : 1e9;

  const maxSteps = dx + dy + dz + 8;
  for (let i = 0; i < maxSteps; i++) {
    if (ix >= 0 && ix < dx && iy >= 0 && iy < dy && iz >= 0 && iz < dz) {
      const idx = (ix + iy * dx + iz * dx * dy) * 4;
      if (vol.voxelData[idx + 3] > 0) {
        return (startT + Math.min(tMaxX, tMaxY, tMaxZ)) * cs;
      }
    } else if (startT + Math.min(tMaxX, tMaxY, tMaxZ) > tMax) {
      break;
    }

    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        ix += stepX;
        tMaxX += tDeltaX;
      } else {
        iz += stepZ;
        tMaxZ += tDeltaZ;
      }
    } else if (tMaxY < tMaxZ) {
      iy += stepY;
      tMaxY += tDeltaY;
    } else {
      iz += stepZ;
      tMaxZ += tDeltaZ;
    }
  }

  return null;
}
