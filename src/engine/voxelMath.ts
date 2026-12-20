import * as THREE from 'three';
import { BrushTip, Vec3, VoxelShape } from '../types/voxel';

export function voxelKey(x: number, y: number, z: number): string {
  return `${Math.round(x)},${Math.round(y)},${Math.round(z)}`;
}

export function parseVoxelKey(key: string): Vec3 {
  const c1 = key.indexOf(',');
  const c2 = key.indexOf(',', c1 + 1);
  return [
    Number(key.slice(0, c1)),
    Number(key.slice(c1 + 1, c2)),
    Number(key.slice(c2 + 1)),
  ];
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

export interface VoxelBounds {
  min: Vec3;
  max: Vec3;
  size: Vec3;
  center: Vec3;
  count: number;
}

const boundsCache = new WeakMap<Record<string, string>, VoxelBounds>();

export function invalidateVoxelBoundsCache(voxels: Record<string, string>): void {
  boundsCache.delete(voxels);
}

export function seedVoxelBoundsCache(voxels: Record<string, string>, bounds: VoxelBounds): void {
  boundsCache.set(voxels, bounds);
}

export function getShapeBounds(voxels: Record<string, string>): VoxelBounds {
  const cached = boundsCache.get(voxels);
  if (cached) return cached;

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let count = 0;

  for (const key in voxels) {
    const len = key.length;
    let i = 0;

    // Parse x
    let neg = false;
    if (key.charCodeAt(i) === 45) {
      neg = true;
      i++;
    }
    let x = 0;
    while (i < len) {
      const c = key.charCodeAt(i++);
      if (c === 44) break;
      x = x * 10 + (c - 48);
    }
    if (neg) x = -x;

    // Parse y
    neg = false;
    if (key.charCodeAt(i) === 45) {
      neg = true;
      i++;
    }
    let y = 0;
    while (i < len) {
      const c = key.charCodeAt(i++);
      if (c === 44) break;
      y = y * 10 + (c - 48);
    }
    if (neg) y = -y;

    // Parse z
    neg = false;
    if (key.charCodeAt(i) === 45) {
      neg = true;
      i++;
    }
    let z = 0;
    while (i < len) {
      const c = key.charCodeAt(i++);
      z = z * 10 + (c - 48);
    }
    if (neg) z = -z;

    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
    count++;
  }

  const result: VoxelBounds =
    count === 0
      ? {
          min: [0, 0, 0],
          max: [0, 0, 0],
          size: [0, 0, 0],
          center: [0, 0, 0],
          count: 0,
        }
      : {
          min: [minX, minY, minZ],
          max: [maxX, maxY, maxZ],
          size: [maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1],
          center: [(minX + maxX + 1) / 2, (minY + maxY + 1) / 2, (minZ + maxZ + 1) / 2],
          count,
        };

  boundsCache.set(voxels, result);
  return result;
}

const countCache = new WeakMap<Record<string, string>, number>();

export function getVoxelCount(voxels: Record<string, string>): number {
  const b = boundsCache.get(voxels);
  if (b) return b.count;
  const cached = countCache.get(voxels);
  if (cached !== undefined) return cached;
  let count = 0;
  for (const _k in voxels) count++;
  countCache.set(voxels, count);
  return count;
}

export function hasAnyVoxel(voxels: Record<string, string>): boolean {
  for (const _k in voxels) return true;
  return false;
}

/**
 * Fast integer key parser writing into caller-owned `[x, y, z]` tuple (zero heap allocations).
 */
export function parseVoxelKeyInto(key: string, out: [number, number, number]): void {
  const len = key.length;
  let i = 0;

  let neg = false;
  if (key.charCodeAt(i) === 45) {
    neg = true;
    i++;
  }
  let x = 0;
  while (i < len) {
    const c = key.charCodeAt(i++);
    if (c === 44) break;
    x = x * 10 + (c - 48);
  }
  out[0] = neg ? -x : x;

  neg = false;
  if (key.charCodeAt(i) === 45) {
    neg = true;
    i++;
  }
  let y = 0;
  while (i < len) {
    const c = key.charCodeAt(i++);
    if (c === 44) break;
    y = y * 10 + (c - 48);
  }
  out[1] = neg ? -y : y;

  neg = false;
  if (key.charCodeAt(i) === 45) {
    neg = true;
    i++;
  }
  let z = 0;
  while (i < len) {
    const c = key.charCodeAt(i++);
    z = z * 10 + (c - 48);
  }
  out[2] = neg ? -z : z;
}

/**
 * Deterministically stride-downsample a giant voxel dictionary to keep live 3D previews instant
 * and crash-free while preserving the silhouette and exact colors.
 */
export function downsampleVoxelsForPreview(
  voxels: Record<string, string>,
  maxVoxels = 45000
): { voxels: Record<string, string>; stride: number; originalCount: number } {
  const count = getVoxelCount(voxels);
  if (count <= maxVoxels) {
    return { voxels, stride: 1, originalCount: count };
  }
  const stride = Math.max(2, Math.ceil(Math.cbrt(count / maxVoxels)));
  const sampled: Record<string, string> = {};
  const xyz: [number, number, number] = [0, 0, 0];

  for (const key in voxels) {
    parseVoxelKeyInto(key, xyz);
    const gx = Math.floor(xyz[0] / stride);
    const gy = Math.floor(xyz[1] / stride);
    const gz = Math.floor(xyz[2] / stride);
    const sk = `${gx},${gy},${gz}`;
    if (sampled[sk] === undefined) {
      sampled[sk] = voxels[key];
    }
  }
  return { voxels: sampled, stride, originalCount: count };
}

/**
 * Combine multiple shapes directly into a compact downsampled preview shape WITHOUT
 * ever allocating the full merged multi-million-voxel dictionary.
 */
export function downsampleMultiShapesForPreview(
  shapes: VoxelShape[],
  maxTotalVoxels = 45000
): { shape: VoxelShape; stride: number; originalCount: number } {
  let totalCount = 0;
  for (let i = 0; i < shapes.length; i++) {
    totalCount += getVoxelCount(shapes[i].voxels);
  }
  const stride = totalCount <= maxTotalVoxels ? 1 : Math.max(2, Math.ceil(Math.cbrt(totalCount / maxTotalVoxels)));
  const sampled: Record<string, string> = {};
  const xyz: [number, number, number] = [0, 0, 0];

  for (let i = 0; i < shapes.length; i++) {
    const s = shapes[i];
    const px = Math.round(s.position[0]);
    const py = Math.round(s.position[1]);
    const pz = Math.round(s.position[2]);
    const pivX = Math.round(s.pivot[0]);
    const pivY = Math.round(s.pivot[1]);
    const pivZ = Math.round(s.pivot[2]);
    const ox = px - pivX;
    const oy = py - pivY;
    const oz = pz - pivZ;
    const vox = s.voxels;

    for (const key in vox) {
      parseVoxelKeyInto(key, xyz);
      const wx = xyz[0] + ox;
      const wy = xyz[1] + oy;
      const wz = xyz[2] + oz;
      if (stride === 1) {
        sampled[`${wx},${wy},${wz}`] = vox[key];
      } else {
        const sk = `${Math.floor(wx / stride)},${Math.floor(wy / stride)},${Math.floor(wz / stride)}`;
        if (sampled[sk] === undefined) {
          sampled[sk] = vox[key];
        }
      }
    }
  }

  const bounds = getShapeBounds(sampled);
  const ox = bounds.min[0];
  const oy = bounds.min[1];
  const oz = bounds.min[2];
  const recentered: Record<string, string> = {};
  for (const key in sampled) {
    parseVoxelKeyInto(key, xyz);
    recentered[`${xyz[0] - ox},${xyz[1] - oy},${xyz[2] - oz}`] = sampled[key];
  }
  const newBounds = getShapeBounds(recentered);
  const pivot = integerPivotForBounds(newBounds, 'bottom');

  return {
    shape: {
      id: '__preview_combined__',
      name: `${shapes.length} Shapes Combined`,
      visible: true,
      locked: false,
      position: [(ox + pivot[0]) * stride, (oy + pivot[1]) * stride, (oz + pivot[2]) * stride],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      pivot,
      finish: shapes[0]?.finish ?? 'matte',
      voxels: recentered,
    },
    stride,
    originalCount: totalCount,
  };
}

export function integerPivotForBounds(bounds: VoxelBounds, mode: 'bottom' | 'center' = 'bottom'): Vec3 {
  if (bounds.count === 0) return [0, 0, 0];
  return [
    Math.floor((bounds.min[0] + bounds.max[0] + 1) / 2),
    mode === 'bottom' ? bounds.min[1] : Math.floor((bounds.min[1] + bounds.max[1] + 1) / 2),
    Math.floor((bounds.min[2] + bounds.max[2] + 1) / 2),
  ];
}

export function cloneShape(shape: VoxelShape, offset?: Vec3, newName?: string): VoxelShape {
  return {
    ...shape,
    id: generateId('shape'),
    name: newName ?? `${shape.name} Copy`,
    position: offset
      ? [
          Math.round(shape.position[0] + offset[0]),
          Math.round(shape.position[1] + offset[1]),
          Math.round(shape.position[2] + offset[2]),
        ]
      : [Math.round(shape.position[0]), Math.round(shape.position[1]), Math.round(shape.position[2])],
    rotation: [shape.rotation[0], shape.rotation[1], shape.rotation[2]],
    scale: [shape.scale[0], shape.scale[1], shape.scale[2]],
    pivot: [Math.round(shape.pivot[0]), Math.round(shape.pivot[1]), Math.round(shape.pivot[2])],
    voxels: { ...shape.voxels },
    generator: shape.generator ? { ...shape.generator } : undefined,
    generatorPainted: shape.generatorPainted,
    tags: shape.tags ? [...shape.tags] : undefined,
    props: shape.props ? { ...shape.props } : undefined,
  };
}

export function getBrushOffsets(size: number, tip: BrushTip): Vec3[] {
  if (size <= 1) return [[0, 0, 0]];
  const r = Math.floor(size / 2);
  const offsets: Vec3[] = [];
  const radiusSq = (size / 2) * (size / 2);

  for (let x = -r; x <= r; x++) {
    for (let y = -r; y <= r; y++) {
      for (let z = -r; z <= r; z++) {
        if (tip === 'cube') {
          offsets.push([x, y, z]);
        } else if (tip === 'sphere') {
          if (x * x + y * y + z * z <= radiusSq + 0.25) {
            offsets.push([x, y, z]);
          }
        } else if (tip === 'diamond') {
          if (Math.abs(x) + Math.abs(y) + Math.abs(z) <= r) {
            offsets.push([x, y, z]);
          }
        } else if (tip === 'disk') {
          if (y === 0 && x * x + z * z <= radiusSq + 0.25) {
            offsets.push([x, y, z]);
          }
        }
      }
    }
  }
  return offsets;
}

export function getSymmetricCoords(
  coord: Vec3,
  pivot: Vec3,
  symmetry: { x: boolean; y: boolean; z: boolean },
  radialFolds = 1
): Vec3[] {
  const results: Vec3[] = [coord];
  const px = Math.round(pivot[0] * 2) / 2;
  const py = Math.round(pivot[1] * 2) / 2;
  const pz = Math.round(pivot[2] * 2) / 2;

  const mirrorVal = (v: number, axisCenter: number) => Math.round(2 * axisCenter - v - 1);

  if (symmetry.x) {
    const len = results.length;
    for (let i = 0; i < len; i++) {
      const [x, y, z] = results[i];
      results.push([mirrorVal(x, px), y, z]);
    }
  }
  if (symmetry.y) {
    const len = results.length;
    for (let i = 0; i < len; i++) {
      const [x, y, z] = results[i];
      results.push([x, mirrorVal(y, py), z]);
    }
  }
  if (symmetry.z) {
    const len = results.length;
    for (let i = 0; i < len; i++) {
      const [x, y, z] = results[i];
      results.push([x, y, mirrorVal(z, pz)]);
    }
  }

  // Optional rotational/radial symmetry around pivot Y axis (e.g. 2, 3, 4, 6, 8 folds)
  if (radialFolds >= 2) {
    const cx = px - 0.5;
    const cz = pz - 0.5;
    const baseLen = results.length;
    for (let k = 1; k < radialFolds; k++) {
      const ang = (k / radialFolds) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      for (let i = 0; i < baseLen; i++) {
        const [x, y, z] = results[i];
        const dx = x - cx;
        const dz = z - cz;
        results.push([Math.round(cx + dx * cos - dz * sin), y, Math.round(cz + dx * sin + dz * cos)]);
      }
    }
  }

  // Deduplicate
  const seen = new Set<string>();
  const unique: Vec3[] = [];
  for (const c of results) {
    const k = voxelKey(c[0], c[1], c[2]);
    if (!seen.has(k)) {
      seen.add(k);
      unique.push(c);
    }
  }
  return unique;
}

/**
 * 3D Flood Fill on connected voxels of the same color inside a shape
 */
export function floodFillVoxels(
  voxels: Record<string, string>,
  start: Vec3,
  newColor: string,
  maxCount = 25000
): Record<string, string> {
  const startKey = voxelKey(start[0], start[1], start[2]);
  const targetColor = voxels[startKey];
  if (!targetColor || targetColor.toLowerCase() === newColor.toLowerCase()) {
    return voxels;
  }

  const next = { ...voxels };
  const visited = new Set<string>([startKey]);
  const queue: Vec3[] = [start];
  const dirs: Vec3[] = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1],
  ];

  let count = 0;
  while (queue.length > 0 && count < maxCount) {
    const [cx, cy, cz] = queue.shift()!;
    const ck = voxelKey(cx, cy, cz);
    next[ck] = newColor;
    count++;

    for (const [dx, dy, dz] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      const nz = cz + dz;
      const nk = voxelKey(nx, ny, nz);
      if (!visited.has(nk) && voxels[nk] === targetColor) {
        visited.add(nk);
        queue.push([nx, ny, nz]);
      }
    }
  }

  return next;
}

/**
 * Coplanar face extrude (MagicaVoxel Face Mode style):
 * Finds all contiguous exposed voxels on the same plane facing `normal` with matching color,
 * and adds 1 voxel layer along `normal`!
 */
export function extrudeFaceVoxels(
  voxels: Record<string, string>,
  start: Vec3,
  normal: Vec3,
  overrideColor?: string,
  maxCount = 8000
): Record<string, string> {
  const startKey = voxelKey(start[0], start[1], start[2]);
  const targetColor = voxels[startKey];
  if (!targetColor) return voxels;

  const nx = Math.round(normal[0]);
  const ny = Math.round(normal[1]);
  const nz = Math.round(normal[2]);

  // Tangent directions perpendicular to normal
  const tangents: Vec3[] = [];
  if (nx === 0) tangents.push([1, 0, 0], [-1, 0, 0]);
  if (ny === 0) tangents.push([0, 1, 0], [0, -1, 0]);
  if (nz === 0) tangents.push([0, 0, 1], [0, 0, -1]);

  const visited = new Set<string>([startKey]);
  const queue: Vec3[] = [start];
  const region: Vec3[] = [];

  while (queue.length > 0 && region.length < maxCount) {
    const [cx, cy, cz] = queue.shift()!;
    // Must be exposed on the normal side
    const frontKey = voxelKey(cx + nx, cy + ny, cz + nz);
    if (voxels[frontKey]) continue;

    region.push([cx, cy, cz]);

    for (const [tx, ty, tz] of tangents) {
      const ax = cx + tx;
      const ay = cy + ty;
      const az = cz + tz;
      const ak = voxelKey(ax, ay, az);
      if (!visited.has(ak) && voxels[ak] === targetColor) {
        visited.add(ak);
        queue.push([ax, ay, az]);
      }
    }
  }

  if (region.length === 0) return voxels;
  const next = { ...voxels };
  const fillCol = overrideColor || targetColor;
  for (const [rx, ry, rz] of region) {
    next[voxelKey(rx + nx, ry + ny, rz + nz)] = fillCol;
  }
  return next;
}

/**
 * Flip a shape's voxels along an axis around its center
 */
export function flipShapeVoxels(shape: VoxelShape, axis: 'x' | 'y' | 'z'): VoxelShape {
  const bounds = getShapeBounds(shape.voxels);
  if (bounds.count === 0) return shape;
  const next: Record<string, string> = {};
  for (const [k, color] of Object.entries(shape.voxels)) {
    const [x, y, z] = parseVoxelKey(k);
    const fx = axis === 'x' ? bounds.min[0] + bounds.max[0] - x : x;
    const fy = axis === 'y' ? bounds.min[1] + bounds.max[1] - y : y;
    const fz = axis === 'z' ? bounds.min[2] + bounds.max[2] - z : z;
    next[voxelKey(fx, fy, fz)] = color;
  }
  return { ...shape, rotation: [0, 0, 0], voxels: next, generator: undefined, generatorPainted: false };
}

/**
 * Exact WorldEdit-style (//rotate) 90° / 180° / -90° orthogonal voxel grid rotation.
 * Permutes voxel integer coordinates losslessly so every voxel remains 100% axis-aligned.
 * dir: 1 = +90° clockwise looking along +axis (WorldEdit //rotate 90 on Y),
 *     -1 = -90° counter-clockwise,
 *      2 = 180°
 */
export function rotateShapeVoxels90(
  shape: VoxelShape,
  axis: 'x' | 'y' | 'z',
  dir: 1 | -1 | 2
): VoxelShape {
  const bounds = getShapeBounds(shape.voxels);
  if (bounds.count === 0) return shape;

  const [minX, minY, minZ] = bounds.min;
  const [W, H, D] = bounds.size;

  const next: Record<string, string> = {};

  for (const [k, color] of Object.entries(shape.voxels)) {
    const [x, y, z] = parseVoxelKey(k);
    const lx = x - minX;
    const ly = y - minY;
    const lz = z - minZ;

    let nx = lx;
    let ny = ly;
    let nz = lz;

    if (axis === 'y') {
      if (dir === 1) {
        // +90° (WorldEdit //rotate 90 around Y)
        nx = D - 1 - lz;
        ny = ly;
        nz = lx;
      } else if (dir === -1) {
        // -90° (WorldEdit //rotate -90 around Y)
        nx = lz;
        ny = ly;
        nz = W - 1 - lx;
      } else {
        // 180°
        nx = W - 1 - lx;
        ny = ly;
        nz = D - 1 - lz;
      }
    } else if (axis === 'x') {
      if (dir === 1) {
        nx = lx;
        ny = D - 1 - lz;
        nz = ly;
      } else if (dir === -1) {
        nx = lx;
        ny = lz;
        nz = H - 1 - ly;
      } else {
        nx = lx;
        ny = H - 1 - ly;
        nz = D - 1 - lz;
      }
    } else {
      // axis === 'z'
      if (dir === 1) {
        nx = ly;
        ny = W - 1 - lx;
        nz = lz;
      } else if (dir === -1) {
        nx = H - 1 - ly;
        ny = lx;
        nz = lz;
      } else {
        nx = W - 1 - lx;
        ny = H - 1 - ly;
        nz = lz;
      }
    }

    next[voxelKey(nx, ny, nz)] = color;
  }

  const nextBounds = getShapeBounds(next);
  return {
    ...shape,
    position: [Math.round(shape.position[0]), Math.round(shape.position[1]), Math.round(shape.position[2])],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pivot: integerPivotForBounds(nextBounds, 'bottom'),
    voxels: next,
    generator: undefined,
    generatorPainted: false,
  };
}

/**
 * Arbitrary-angle WorldEdit-style voxel-grid rotation (e.g. //rotate 27 on Y, or any X/Y/Z Euler angles).
 * Uses inverse (backward) nearest-voxel sampling around the shape's integer pivot so every resulting
 * cube sits strictly on the integer 1×1×1 voxel grid with zero holes and zero tilted geometry.
 * Exact 90° multiples use the fast lossless permutation path.
 */
export function rotateVoxelsByEuler(
  voxels: Record<string, string>,
  pivot: Vec3,
  degX: number,
  degY: number,
  degZ: number,
  maxVoxels = 140000
): Record<string, string> {
  const keys = Object.keys(voxels);
  if (keys.length === 0) return {};

  const normDeg = (d: number) => {
    const m = ((d % 360) + 360) % 360;
    return m > 180 ? m - 360 : m;
  };
  const rx = normDeg(degX);
  const ry = normDeg(degY);
  const rz = normDeg(degZ);

  if (Math.abs(rx) < 0.01 && Math.abs(ry) < 0.01 && Math.abs(rz) < 0.01) {
    return { ...voxels };
  }

  const euler = new THREE.Euler(
    THREE.MathUtils.degToRad(rx),
    THREE.MathUtils.degToRad(ry),
    THREE.MathUtils.degToRad(rz),
    'XYZ'
  );
  const quat = new THREE.Quaternion().setFromEuler(euler);
  return rotateVoxelsByQuaternion(voxels, pivot, quat, maxVoxels);
}

/**
 * Inverse-mapped arbitrary 3D quaternion voxel rotation around an integer pivot.
 * Keeps every voxel 100% axis-aligned on the integer grid (WorldEdit //rotate style).
 */
export function rotateVoxelsByQuaternion(
  voxels: Record<string, string>,
  pivot: Vec3,
  quat: THREE.Quaternion,
  maxVoxels = 140000
): Record<string, string> {
  const bounds = getShapeBounds(voxels);
  if (bounds.count === 0) return {};

  const px = Math.round(pivot[0]);
  const py = Math.round(pivot[1]);
  const pz = Math.round(pivot[2]);

  // Compute tight rotated integer AABB from the 8 corners of the voxel bounds
  const minX = bounds.min[0] - px;
  const minY = bounds.min[1] - py;
  const minZ = bounds.min[2] - pz;
  const maxX = bounds.max[0] + 1 - px;
  const maxY = bounds.max[1] + 1 - py;
  const maxZ = bounds.max[2] + 1 - pz;

  const v = new THREE.Vector3();
  let dMinX = Infinity, dMinY = Infinity, dMinZ = Infinity;
  let dMaxX = -Infinity, dMaxY = -Infinity, dMaxZ = -Infinity;

  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      for (let iz = 0; iz < 2; iz++) {
        v.set(ix ? maxX : minX, iy ? maxY : minY, iz ? maxZ : minZ).applyQuaternion(quat);
        if (v.x < dMinX) dMinX = v.x;
        if (v.y < dMinY) dMinY = v.y;
        if (v.z < dMinZ) dMinZ = v.z;
        if (v.x > dMaxX) dMaxX = v.x;
        if (v.y > dMaxY) dMaxY = v.y;
        if (v.z > dMaxZ) dMaxZ = v.z;
      }
    }
  }

  const startX = Math.floor(dMinX + px) - 1;
  const endX = Math.ceil(dMaxX + px) + 1;
  const startY = Math.floor(dMinY + py) - 1;
  const endY = Math.ceil(dMaxY + py) + 1;
  const startZ = Math.floor(dMinZ + pz) - 1;
  const endZ = Math.ceil(dMaxZ + pz) + 1;

  // Use inverse rotation matrix directly (3×3 dot products) for blazing fast sampling
  const invQuat = quat.clone().invert();
  const invMat = new THREE.Matrix4().makeRotationFromQuaternion(invQuat);
  const e = invMat.elements;
  const m00 = e[0], m01 = e[4], m02 = e[8];
  const m10 = e[1], m11 = e[5], m12 = e[9];
  const m20 = e[2], m21 = e[6], m22 = e[10];

  const next: Record<string, string> = {};
  let count = 0;

  // Estimate volume; if huge (> 2.5M cells), fall back to forward splat for responsiveness
  const totalCells = (endX - startX + 1) * (endY - startY + 1) * (endZ - startZ + 1);
  if (totalCells <= 2500000) {
    for (let dx = startX; dx <= endX && count < maxVoxels; dx++) {
      const cx = dx + 0.5 - px;
      const rx0 = m00 * cx;
      const ry0 = m10 * cx;
      const rz0 = m20 * cx;
      for (let dy = startY; dy <= endY && count < maxVoxels; dy++) {
        const cy = dy + 0.5 - py;
        const rx1 = rx0 + m01 * cy;
        const ry1 = ry0 + m11 * cy;
        const rz1 = rz0 + m21 * cy;
        for (let dz = startZ; dz <= endZ && count < maxVoxels; dz++) {
          const cz = dz + 0.5 - pz;
          const sx = Math.floor(rx1 + m02 * cz + px);
          const sy = Math.floor(ry1 + m12 * cz + py);
          const sz = Math.floor(rz1 + m22 * cz + pz);
          const col = voxels[`${sx},${sy},${sz}`];
          if (col) {
            next[`${dx},${dy},${dz}`] = col;
            count++;
          }
        }
      }
    }
  } else {
    for (const [k, color] of Object.entries(voxels)) {
      if (count >= maxVoxels) break;
      const [x, y, z] = parseVoxelKey(k);
      v.set(x + 0.5 - px, y + 0.5 - py, z + 0.5 - pz).applyQuaternion(quat);
      const nx = Math.floor(v.x + px);
      const ny = Math.floor(v.y + py);
      const nz = Math.floor(v.z + pz);
      next[`${nx},${ny},${nz}`] = color;
      count++;
    }
  }

  // Guarantee single-voxel or ultra-thin shapes never vanish
  if (count === 0) {
    for (const [k, color] of Object.entries(voxels)) {
      const [x, y, z] = parseVoxelKey(k);
      v.set(x + 0.5 - px, y + 0.5 - py, z + 0.5 - pz).applyQuaternion(quat);
      next[`${Math.floor(v.x + px)},${Math.floor(v.y + py)},${Math.floor(v.z + pz)}`] = color;
    }
  }

  return next;
}

/**
 * Rotate a VoxelShape by arbitrary Euler degrees (WorldEdit //rotate style).
 * Preserves world anchor around its integer pivot so the shape stays in place while its voxels re-grid.
 */
export function rotateShapeVoxelsEuler(
  shape: VoxelShape,
  degX: number,
  degY: number,
  degZ: number
): VoxelShape {
  const bounds = getShapeBounds(shape.voxels);
  if (bounds.count === 0) return shape;

  // Check if it's a single-axis exact 90/180/-90 rotation for the lossless fast path
  const norm = (d: number) => ((Math.round(d) % 360) + 360) % 360;
  const nx = norm(degX);
  const ny = norm(degY);
  const nz = norm(degZ);
  const isOrtho =
    Math.abs(degX - Math.round(degX)) < 0.001 &&
    Math.abs(degY - Math.round(degY)) < 0.001 &&
    Math.abs(degZ - Math.round(degZ)) < 0.001 &&
    nx % 90 === 0 &&
    ny % 90 === 0 &&
    nz % 90 === 0;

  if (isOrtho) {
    const nonZeroAxes = [nx !== 0, ny !== 0, nz !== 0].filter(Boolean).length;
    if (nonZeroAxes === 0) return shape;
    if (nonZeroAxes === 1) {
      const axis = nx !== 0 ? 'x' : ny !== 0 ? 'y' : 'z';
      const angle = nx !== 0 ? nx : ny !== 0 ? ny : nz;
      const dir: 1 | -1 | 2 = angle === 180 ? 2 : angle === 90 ? 1 : -1;
      return rotateShapeVoxels90(shape, axis, dir);
    }
  }

  const pivot: Vec3 = [Math.round(shape.pivot[0]), Math.round(shape.pivot[1]), Math.round(shape.pivot[2])];
  const next = rotateVoxelsByEuler(shape.voxels, pivot, degX, degY, degZ);

  return {
    ...shape,
    position: [Math.round(shape.position[0]), Math.round(shape.position[1]), Math.round(shape.position[2])],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pivot,
    voxels: next,
    generator: undefined,
    generatorPainted: false,
  };
}

/**
 * Resample raw voxels around an integer pivot to exact target integer dimensions (W × H × D),
 * keeping the bottom-center anchored at the shape's pivot so live scale gizmo drags stay grounded!
 */
export function resampleVoxelsAroundPivot(
  voxels: Record<string, string>,
  sourceBounds: VoxelBounds,
  pivot: Vec3,
  targetW: number,
  targetH: number,
  targetD: number,
  maxVoxels = 120000
): Record<string, string> {
  if (sourceBounds.count === 0) return {};

  const [minX, minY, minZ] = sourceBounds.min;
  const [W, H, D] = sourceBounds.size;
  const tw = Math.max(1, Math.min(256, Math.round(targetW)));
  const th = Math.max(1, Math.min(256, Math.round(targetH)));
  const td = Math.max(1, Math.min(256, Math.round(targetD)));

  if (tw === W && th === H && td === D) return { ...voxels };

  // Keep shape anchored smoothly around its existing integer pivot
  const px = Math.round(pivot[0]);
  const py = Math.round(pivot[1]);
  const pz = Math.round(pivot[2]);
  const outMinX = px - Math.floor(tw / 2);
  const outMinY = minY; // Keep base resting at original Y elevation relative to pivot
  const outMinZ = pz - Math.floor(td / 2);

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

  // Keep pivot valid in Y if pivot wasn't at minY
  void py;
  return next;
}

/**
 * Voxel-perfect integer resampling / resizing:
 * Resizes a shape to exact integer dimensions (targetW × targetH × targetD)
 * using nearest-neighbor voxel subdivision/downsampling so every voxel stays a real 1×1×1 cube.
 */
export function resizeShapeVoxels(
  shape: VoxelShape,
  targetW: number,
  targetH: number,
  targetD: number
): VoxelShape {
  const bounds = getShapeBounds(shape.voxels);
  if (bounds.count === 0) return shape;

  const [minX, minY, minZ] = bounds.min;
  const [W, H, D] = bounds.size;
  const tw = Math.max(1, Math.min(256, Math.round(targetW)));
  const th = Math.max(1, Math.min(256, Math.round(targetH)));
  const td = Math.max(1, Math.min(256, Math.round(targetD)));

  if (tw === W && th === H && td === D) return shape;

  const next: Record<string, string> = {};
  const maxVoxels = 120000;
  let count = 0;

  for (let tx = 0; tx < tw && count < maxVoxels; tx++) {
    const sx = minX + Math.min(W - 1, Math.floor((tx / tw) * W));
    for (let ty = 0; ty < th && count < maxVoxels; ty++) {
      const sy = minY + Math.min(H - 1, Math.floor((ty / th) * H));
      for (let tz = 0; tz < td && count < maxVoxels; tz++) {
        const sz = minZ + Math.min(D - 1, Math.floor((tz / td) * D));
        const col = shape.voxels[voxelKey(sx, sy, sz)];
        if (col) {
          next[voxelKey(tx, ty, tz)] = col;
          count++;
        }
      }
    }
  }

  const nextBounds = getShapeBounds(next);
  return {
    ...shape,
    position: [Math.round(shape.position[0]), Math.round(shape.position[1]), Math.round(shape.position[2])],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pivot: integerPivotForBounds(nextBounds, 'bottom'),
    voxels: next,
  };
}

/**
 * Uniform voxel-perfect scale (e.g. factor = 2 doubles each voxel into a 2×2×2 cluster; factor = 0.5 halves resolution)
 */
export function scaleShapeVoxelsUniform(shape: VoxelShape, factor: number): VoxelShape {
  const bounds = getShapeBounds(shape.voxels);
  if (bounds.count === 0) return shape;
  const tw = Math.max(1, Math.round(bounds.size[0] * factor));
  const th = Math.max(1, Math.round(bounds.size[1] * factor));
  const td = Math.max(1, Math.round(bounds.size[2] * factor));
  return resizeShapeVoxels(shape, tw, th, td);
}

/**
 * Bake multiple axis-aligned voxel shapes into one unified VoxelShape with exact integer coordinates
 */
export function mergeShapesIntoOne(shapes: VoxelShape[], name = 'Merged Shape'): VoxelShape {
  const mergedVoxels: Record<string, string> = {};
  const xyz: [number, number, number] = [0, 0, 0];

  for (const shape of shapes) {
    const ox = Math.round(shape.position[0]) - Math.round(shape.pivot[0]);
    const oy = Math.round(shape.position[1]) - Math.round(shape.pivot[1]);
    const oz = Math.round(shape.position[2]) - Math.round(shape.pivot[2]);
    const vox = shape.voxels;

    for (const key in vox) {
      parseVoxelKeyInto(key, xyz);
      mergedVoxels[`${xyz[0] + ox},${xyz[1] + oy},${xyz[2] + oz}`] = vox[key];
    }
  }

  const bounds = getShapeBounds(mergedVoxels);
  const ox = bounds.min[0];
  const oy = bounds.min[1];
  const oz = bounds.min[2];

  const recentered: Record<string, string> = {};
  for (const key in mergedVoxels) {
    parseVoxelKeyInto(key, xyz);
    recentered[`${xyz[0] - ox},${xyz[1] - oy},${xyz[2] - oz}`] = mergedVoxels[key];
  }

  const newBounds = getShapeBounds(recentered);
  const pivot = integerPivotForBounds(newBounds, 'bottom');
  return {
    id: generateId('shape'),
    name,
    visible: true,
    locked: false,
    position: [ox + pivot[0], oy + pivot[1], oz + pivot[2]],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pivot,
    finish: shapes[0]?.finish ?? 'matte',
    voxels: recentered,
  };
}

/**
 * Split a sparse voxel dictionary into 6-connected islands using an iterative DFS stack (O(N)).
 * Returned islands are sorted largest-first.
 */
export function splitVoxelMapIntoIslands(
  voxels: Record<string, string>
): Record<string, string>[] {
  const visited = new Set<string>();
  const islands: Array<{ map: Record<string, string>; size: number }> = [];
  const xyz: [number, number, number] = [0, 0, 0];

  for (const startKey in voxels) {
    if (visited.has(startKey)) continue;
    visited.add(startKey);
    const island: Record<string, string> = {};
    const stack: string[] = [startKey];
    let size = 0;

    while (stack.length > 0) {
      const ck = stack.pop()!;
      island[ck] = voxels[ck];
      size++;

      parseVoxelKeyInto(ck, xyz);
      const x = xyz[0];
      const y = xyz[1];
      const z = xyz[2];

      let nk = `${x + 1},${y},${z}`;
      if (voxels[nk] !== undefined && !visited.has(nk)) {
        visited.add(nk);
        stack.push(nk);
      }
      nk = `${x - 1},${y},${z}`;
      if (voxels[nk] !== undefined && !visited.has(nk)) {
        visited.add(nk);
        stack.push(nk);
      }
      nk = `${x},${y + 1},${z}`;
      if (voxels[nk] !== undefined && !visited.has(nk)) {
        visited.add(nk);
        stack.push(nk);
      }
      nk = `${x},${y - 1},${z}`;
      if (voxels[nk] !== undefined && !visited.has(nk)) {
        visited.add(nk);
        stack.push(nk);
      }
      nk = `${x},${y},${z + 1}`;
      if (voxels[nk] !== undefined && !visited.has(nk)) {
        visited.add(nk);
        stack.push(nk);
      }
      nk = `${x},${y},${z - 1}`;
      if (voxels[nk] !== undefined && !visited.has(nk)) {
        visited.add(nk);
        stack.push(nk);
      }
    }

    islands.push({ map: island, size });
  }

  islands.sort((a, b) => b.size - a.size);
  return islands.map((item) => item.map);
}

/**
 * Create a new VoxelShape for a split piece while preserving its exact world-space voxel position.
 * Unrotated / unscaled pieces are recentered to (0,0,0) with a tight bottom-center pivot so each
 * piece gets its own crisp transform gizmo right on the piece.
 */
export function buildRecenteredPieceShape(
  template: VoxelShape,
  pieceVoxels: Record<string, string>,
  name: string,
  extraOffsetX = 0
): VoxelShape {
  const isAxisAligned =
    template.rotation[0] === 0 &&
    template.rotation[1] === 0 &&
    template.rotation[2] === 0 &&
    template.scale[0] === 1 &&
    template.scale[1] === 1 &&
    template.scale[2] === 1;

  if (!isAxisAligned) {
    return {
      ...template,
      id: generateId('shape'),
      name,
      position: [
        template.position[0] + extraOffsetX,
        template.position[1],
        template.position[2],
      ],
      rotation: [...template.rotation],
      scale: [...template.scale],
      pivot: [...template.pivot],
      voxels: pieceVoxels,
      generator: undefined,
      generatorPainted: false,
      modifierStack: undefined,
      baseVoxels: undefined,
    };
  }

  const rawBounds = getShapeBounds(pieceVoxels);
  if (rawBounds.count === 0) {
    return {
      ...template,
      id: generateId('shape'),
      name,
      voxels: pieceVoxels,
      generator: undefined,
      generatorPainted: false,
      modifierStack: undefined,
      baseVoxels: undefined,
    };
  }

  const minX = rawBounds.min[0];
  const minY = rawBounds.min[1];
  const minZ = rawBounds.min[2];
  const worldOx = Math.round(template.position[0] - template.pivot[0]);
  const worldOy = Math.round(template.position[1] - template.pivot[1]);
  const worldOz = Math.round(template.position[2] - template.pivot[2]);

  let finalVoxels: Record<string, string>;
  let finalBounds: VoxelBounds;

  if (minX === 0 && minY === 0 && minZ === 0) {
    finalVoxels = pieceVoxels;
    finalBounds = rawBounds;
  } else {
    finalVoxels = {};
    const xyz: [number, number, number] = [0, 0, 0];
    for (const k in pieceVoxels) {
      parseVoxelKeyInto(k, xyz);
      finalVoxels[`${xyz[0] - minX},${xyz[1] - minY},${xyz[2] - minZ}`] = pieceVoxels[k];
    }
    finalBounds = getShapeBounds(finalVoxels);
  }

  const pivot = integerPivotForBounds(finalBounds, 'bottom');
  return {
    ...template,
    id: generateId('shape'),
    name,
    visible: true,
    locked: false,
    position: [
      worldOx + minX + pivot[0] + extraOffsetX,
      worldOy + minY + pivot[1],
      worldOz + minZ + pivot[2],
    ],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pivot,
    voxels: finalVoxels,
    generator: undefined,
    generatorPainted: false,
    modifierStack: undefined,
    baseVoxels: undefined,
  };
}

/**
 * Split a VoxelShape into separate shapes by 6-connected islands
 */
export function splitShapeByIslands(shape: VoxelShape): VoxelShape[] {
  const islands = splitVoxelMapIntoIslands(shape.voxels);
  if (islands.length <= 1) return [shape];

  return islands.map((voxels, idx) =>
    buildRecenteredPieceShape(shape, voxels, `${shape.name} #${idx + 1}`)
  );
}

/**
 * Compute world-space bounding box of all visible shapes in a model
 */
export function getModelWorldBounds(shapes: VoxelShape[]): THREE.Box3 {
  const box = new THREE.Box3();
  const euler = new THREE.Euler(0, 0, 0, 'XYZ');
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const mat = new THREE.Matrix4();
  const corners = [
    new THREE.Vector3(), new THREE.Vector3(),
    new THREE.Vector3(), new THREE.Vector3(),
    new THREE.Vector3(), new THREE.Vector3(),
    new THREE.Vector3(), new THREE.Vector3(),
  ];

  for (const shape of shapes) {
    if (!shape.visible) continue;
    const b = getShapeBounds(shape.voxels);
    if (b.count === 0) continue;

    euler.set(
      THREE.MathUtils.degToRad(shape.rotation[0]),
      THREE.MathUtils.degToRad(shape.rotation[1]),
      THREE.MathUtils.degToRad(shape.rotation[2]),
      'XYZ'
    );
    quat.setFromEuler(euler);
    pos.set(shape.position[0], shape.position[1], shape.position[2]);
    scale.set(shape.scale[0], shape.scale[1], shape.scale[2]);
    mat.compose(pos, quat, scale);

    const minX = b.min[0] - shape.pivot[0];
    const minY = b.min[1] - shape.pivot[1];
    const minZ = b.min[2] - shape.pivot[2];
    const maxX = b.max[0] + 1 - shape.pivot[0];
    const maxY = b.max[1] + 1 - shape.pivot[1];
    const maxZ = b.max[2] + 1 - shape.pivot[2];

    corners[0].set(minX, minY, minZ);
    corners[1].set(maxX, minY, minZ);
    corners[2].set(minX, maxY, minZ);
    corners[3].set(maxX, maxY, minZ);
    corners[4].set(minX, minY, maxZ);
    corners[5].set(maxX, minY, maxZ);
    corners[6].set(minX, maxY, maxZ);
    corners[7].set(maxX, maxY, maxZ);

    for (const c of corners) {
      c.applyMatrix4(mat);
      box.expandByPoint(c);
    }
  }

  if (box.isEmpty()) {
    box.set(new THREE.Vector3(-4, 0, -4), new THREE.Vector3(4, 8, 4));
  }
  return box;
}
