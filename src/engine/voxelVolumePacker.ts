import * as THREE from 'three';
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
  /** Coarse 4x4x4 occupancy brickmap (length = brickDims[0]*brickDims[1]*brickDims[2]): 0=empty, 255=non-empty */
  brickDims: [number, number, number];
  brickData: Uint8Array;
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

const DEFAULT_MAX_DIM = 192;
const MAX_TOTAL_CELLS = 192 * 192 * 160; // ~23 MB RGBA8 VRAM max
export const BRICK_SIZE = 4;

function isIdentityTransform(s: VoxelShape): boolean {
  return (
    Math.abs(s.rotation[0]) < 1e-4 &&
    Math.abs(s.rotation[1]) < 1e-4 &&
    Math.abs(s.rotation[2]) < 1e-4 &&
    Math.abs(s.scale[0] - 1) < 1e-4 &&
    Math.abs(s.scale[1] - 1) < 1e-4 &&
    Math.abs(s.scale[2] - 1) < 1e-4
  );
}

function buildShapeMatrices(s: VoxelShape): { worldMat: THREE.Matrix4; invMat: THREE.Matrix4 } {
  const worldMat = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(s.rotation[0], s.rotation[1], s.rotation[2], 'XYZ')
  );
  const pos = new THREE.Vector3(s.position[0], s.position[1], s.position[2]);
  const scl = new THREE.Vector3(
    Math.abs(s.scale[0]) > 1e-4 ? s.scale[0] : 1,
    Math.abs(s.scale[1]) > 1e-4 ? s.scale[1] : 1,
    Math.abs(s.scale[2]) > 1e-4 ? s.scale[2] : 1
  );
  worldMat.compose(pos, q, scl);
  const pivotMat = new THREE.Matrix4().makeTranslation(-s.pivot[0], -s.pivot[1], -s.pivot[2]);
  worldMat.multiply(pivotMat);
  const invMat = worldMat.clone().invert();
  return { worldMat, invMat };
}

function parseHexFast(hex: string): [number, number, number] {
  const hStart = hex.charCodeAt(0) === 35 ? 1 : 0;
  return [
    parseInt(hex.slice(hStart, hStart + 2), 16) || 0,
    parseInt(hex.slice(hStart + 2, hStart + 4), 16) || 0,
    parseInt(hex.slice(hStart + 4, hStart + 6), 16) || 0,
  ];
}

/**
 * Packs all visible shapes (respecting position, pivot, Euler rotation, scale,
 * per-voxel PBR materials, and shape-level PBR overrides) into an RGBA8 3D volume
 * plus a coarse 4x4x4 occupancy brickmap for fast GPU empty-space skipping.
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
  const shapeMeta = visibleShapes.map((s) => {
    const identity = isIdentityTransform(s);
    const mats = identity ? null : buildShapeMatrices(s);
    let lMinX = Infinity;
    let lMinY = Infinity;
    let lMinZ = Infinity;
    let lMaxX = -Infinity;
    let lMaxY = -Infinity;
    let lMaxZ = -Infinity;
    const ox = s.position[0] - s.pivot[0];
    const oy = s.position[1] - s.pivot[1];
    const oz = s.position[2] - s.pivot[2];
    const vox = s.voxels;

    for (const key in vox) {
      const [lx, ly, lz] = parseVoxelKey(key);
      if (identity) {
        const wx = lx + ox;
        const wy = ly + oy;
        const wz = lz + oz;
        if (wx < minX) minX = wx;
        if (wy < minY) minY = wy;
        if (wz < minZ) minZ = wz;
        if (wx > maxX) maxX = wx;
        if (wy > maxY) maxY = wy;
        if (wz > maxZ) maxZ = wz;
      } else {
        if (lx < lMinX) lMinX = lx;
        if (ly < lMinY) lMinY = ly;
        if (lz < lMinZ) lMinZ = lz;
        if (lx > lMaxX) lMaxX = lx;
        if (ly > lMaxY) lMaxY = ly;
        if (lz > lMaxZ) lMaxZ = lz;
      }
      sourceVoxels++;
    }

    let worldBox: THREE.Box3 | null = null;
    if (!identity && mats && Number.isFinite(lMinX)) {
      const tmp = new THREE.Vector3();
      let bMinX = Infinity, bMinY = Infinity, bMinZ = Infinity;
      let bMaxX = -Infinity, bMaxY = -Infinity, bMaxZ = -Infinity;
      const xs = [lMinX, lMaxX + 1];
      const ys = [lMinY, lMaxY + 1];
      const zs = [lMinZ, lMaxZ + 1];
      for (let xi = 0; xi < 2; xi++) {
        for (let yi = 0; yi < 2; yi++) {
          for (let zi = 0; zi < 2; zi++) {
            tmp.set(xs[xi], ys[yi], zs[zi]).applyMatrix4(mats.worldMat);
            if (tmp.x < bMinX) bMinX = tmp.x;
            if (tmp.y < bMinY) bMinY = tmp.y;
            if (tmp.z < bMinZ) bMinZ = tmp.z;
            if (tmp.x > bMaxX) bMaxX = tmp.x;
            if (tmp.y > bMaxY) bMaxY = tmp.y;
            if (tmp.z > bMaxZ) bMaxZ = tmp.z;
          }
        }
      }
      const fMinX = Math.floor(bMinX);
      const fMinY = Math.floor(bMinY);
      const fMinZ = Math.floor(bMinZ);
      const fMaxX = Math.ceil(bMaxX) - 1;
      const fMaxY = Math.ceil(bMaxY) - 1;
      const fMaxZ = Math.ceil(bMaxZ) - 1;
      if (fMinX < minX) minX = fMinX;
      if (fMinY < minY) minY = fMinY;
      if (fMinZ < minZ) minZ = fMinZ;
      if (fMaxX > maxX) maxX = fMaxX;
      if (fMaxY > maxY) maxY = fMaxY;
      if (fMaxZ > maxZ) maxZ = fMaxZ;
      worldBox = new THREE.Box3(
        new THREE.Vector3(fMinX, fMinY, fMinZ),
        new THREE.Vector3(fMaxX + 1, fMaxY + 1, fMaxZ + 1)
      );
    }

    return { shape: s, identity, mats, worldBox };
  });

  // Empty scene fallback: 1x1x1 empty volume
  const materialLut = new Uint8Array(256 * 2 * 4);
  if (sourceVoxels === 0 || !Number.isFinite(minX)) {
    return {
      origin: [0, 0, 0],
      dims: [1, 1, 1],
      cellSize: 1,
      voxelData: new Uint8Array(4),
      brickDims: [1, 1, 1],
      brickData: new Uint8Array(1),
      materialLut,
      materialCount: 0,
      filledCells: 0,
      sourceVoxels: 0,
      downsampled: false,
    };
  }

  const originX = Math.floor(minX);
  const originY = Math.floor(minY);
  const originZ = Math.floor(minZ);
  const spanX = Math.max(1, Math.ceil(maxX - originX) + 1);
  const spanY = Math.max(1, Math.ceil(maxY - originY) + 1);
  const spanZ = Math.max(1, Math.ceil(maxZ - originZ) + 1);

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

  const bx = Math.max(1, Math.ceil(dx / BRICK_SIZE));
  const by = Math.max(1, Math.ceil(dy / BRICK_SIZE));
  const bz = Math.max(1, Math.ceil(dz / BRICK_SIZE));
  const brickData = new Uint8Array(bx * by * bz);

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

  const writeCell = (ix: number, iy: number, iz: number, r: number, g: number, b: number, slot: number) => {
    if (ix < 0 || ix >= dx || iy < 0 || iy >= dy || iz < 0 || iz >= dz) return;
    const offset = (ix + iy * dx + iz * dx * dy) * 4;
    if (voxelData[offset + 3] === 0) {
      filledCells++;
      const bix = ix >> 2;
      const biy = iy >> 2;
      const biz = iz >> 2;
      brickData[bix + biy * bx + biz * bx * by] = 255;
    }
    voxelData[offset] = r;
    voxelData[offset + 1] = g;
    voxelData[offset + 2] = b;
    voxelData[offset + 3] = slot;
  };

  // Pass 2: Populate RGBA8 volume
  const samplePt = new THREE.Vector3();
  for (let si = 0; si < shapeMeta.length; si++) {
    const { shape: s, identity, mats, worldBox } = shapeMeta[si];
    const vox = s.voxels;
    const matMap = s.voxelMaterials;
    const hasMatMap = Boolean(matMap && Object.keys(matMap).length > 0);
    const defaultSlot = getMatSlot(
      resolveVoxelMaterial(null, modelMaterials, s.finish, s.materialOverrides)
    );

    if (identity) {
      const ox = s.position[0] - s.pivot[0];
      const oy = s.position[1] - s.pivot[1];
      const oz = s.position[2] - s.pivot[2];
      for (const key in vox) {
        const [lx, ly, lz] = parseVoxelKey(key);
        const ix = Math.floor((lx + ox - originX) * invCell);
        const iy = Math.floor((ly + oy - originY) * invCell);
        const iz = Math.floor((lz + oz - originZ) * invCell);
        const [r, g, b] = parseHexFast(vox[key]);
        let slot = defaultSlot;
        if (hasMatMap) {
          const mId = matMap![key];
          if (mId) {
            slot = getMatSlot(
              resolveVoxelMaterial(mId, modelMaterials, s.finish, s.materialOverrides)
            );
          }
        }
        writeCell(ix, iy, iz, r, g, b, slot);
      }
    } else if (mats && worldBox) {
      // Inverse-map the world-aligned sub-box so rotated/scaled shapes stay completely watertight (zero holes)
      const ix0 = Math.max(0, Math.floor((worldBox.min.x - originX) * invCell));
      const iy0 = Math.max(0, Math.floor((worldBox.min.y - originY) * invCell));
      const iz0 = Math.max(0, Math.floor((worldBox.min.z - originZ) * invCell));
      const ix1 = Math.min(dx - 1, Math.ceil((worldBox.max.x - originX) * invCell));
      const iy1 = Math.min(dy - 1, Math.ceil((worldBox.max.y - originY) * invCell));
      const iz1 = Math.min(dz - 1, Math.ceil((worldBox.max.z - originZ) * invCell));
      const e = mats.invMat.elements;

      for (let iz = iz0; iz <= iz1; iz++) {
        const wz = originZ + (iz + 0.5) * cellSize;
        for (let iy = iy0; iy <= iy1; iy++) {
          const wy = originY + (iy + 0.5) * cellSize;
          for (let ix = ix0; ix <= ix1; ix++) {
            const wx = originX + (ix + 0.5) * cellSize;
            const lx = Math.floor(e[0] * wx + e[4] * wy + e[8] * wz + e[12]);
            const ly = Math.floor(e[1] * wx + e[5] * wy + e[9] * wz + e[13]);
            const lz = Math.floor(e[2] * wx + e[6] * wy + e[10] * wz + e[14]);
            const key = `${lx},${ly},${lz}`;
            const hex = vox[key];
            if (!hex) continue;
            const [r, g, b] = parseHexFast(hex);
            let slot = defaultSlot;
            if (hasMatMap) {
              const mId = matMap![key];
              if (mId) {
                slot = getMatSlot(
                  resolveVoxelMaterial(mId, modelMaterials, s.finish, s.materialOverrides)
                );
              }
            }
            writeCell(ix, iy, iz, r, g, b, slot);
          }
        }
      }
      void samplePt;
    }
  }

  return {
    origin: [originX, originY, originZ],
    dims: [dx, dy, dz],
    cellSize,
    voxelData,
    brickDims: [bx, by, bz],
    brickData,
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

  const gx = (ro[0] - ox) / cs;
  const gy = (ro[1] - oy) / cs;
  const gz = (ro[2] - oz) / cs;
  const rx = rd[0];
  const ry = rd[1];
  const rz = rd[2];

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

  const maxSteps = dx + dy + dz + 16;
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
