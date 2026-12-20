import * as THREE from 'three';
import { BooleanOperation, VoxelShape } from '../types/voxel';
import { generateId, integerPivotForBounds, parseVoxelKey } from './voxelMath';
import { PackedVoxelBuffer, packVoxelRecord, unpackVoxelBuffer } from './voxelBuffer';
import type { WorkerResponse } from './voxelWorker';

let sharedWorker: Worker | null = null;
let workerFailed = false;
let reqSeq = 1;
const pending = new Map<number, (resp: WorkerResponse) => void>();

function getWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (sharedWorker) return sharedWorker;
  try {
    const w = new Worker(new URL('./voxelWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const fn = pending.get(e.data.id);
      if (fn) {
        pending.delete(e.data.id);
        fn(e.data);
      }
    };
    w.onerror = () => {
      workerFailed = true;
      sharedWorker = null;
    };
    sharedWorker = w;
    return w;
  } catch {
    workerFailed = true;
    return null;
  }
}

function shapeToWorldVoxelMap(shape: VoxelShape): Record<string, string> {
  const isIdent =
    Math.abs(shape.rotation[0]) < 1e-4 &&
    Math.abs(shape.rotation[1]) < 1e-4 &&
    Math.abs(shape.rotation[2]) < 1e-4 &&
    Math.abs(shape.scale[0] - 1) < 1e-4 &&
    Math.abs(shape.scale[1] - 1) < 1e-4 &&
    Math.abs(shape.scale[2] - 1) < 1e-4;

  const out: Record<string, string> = {};
  const vox = shape.voxels;

  if (isIdent) {
    const ox = Math.round(shape.position[0] - shape.pivot[0]);
    const oy = Math.round(shape.position[1] - shape.pivot[1]);
    const oz = Math.round(shape.position[2] - shape.pivot[2]);
    for (const k in vox) {
      const [lx, ly, lz] = parseVoxelKey(k);
      out[`${lx + ox},${ly + oy},${lz + oz}`] = vox[k];
    }
    return out;
  }

  const worldMat = new THREE.Matrix4().compose(
    new THREE.Vector3(...shape.position),
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(shape.rotation[0], shape.rotation[1], shape.rotation[2], 'XYZ')
    ),
    new THREE.Vector3(
      Math.abs(shape.scale[0]) > 1e-4 ? shape.scale[0] : 1,
      Math.abs(shape.scale[1]) > 1e-4 ? shape.scale[1] : 1,
      Math.abs(shape.scale[2]) > 1e-4 ? shape.scale[2] : 1
    )
  );
  worldMat.multiply(new THREE.Matrix4().makeTranslation(-shape.pivot[0], -shape.pivot[1], -shape.pivot[2]));
  const inv = worldMat.clone().invert();
  const tmp = new THREE.Vector3();

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const k in vox) {
    const [lx, ly, lz] = parseVoxelKey(k);
    tmp.set(lx + 0.5, ly + 0.5, lz + 0.5).applyMatrix4(worldMat);
    if (tmp.x < minX) minX = tmp.x;
    if (tmp.y < minY) minY = tmp.y;
    if (tmp.z < minZ) minZ = tmp.z;
    if (tmp.x > maxX) maxX = tmp.x;
    if (tmp.y > maxY) maxY = tmp.y;
    if (tmp.z > maxZ) maxZ = tmp.z;
  }
  if (!Number.isFinite(minX)) return out;

  const e = inv.elements;
  const x0 = Math.floor(minX) - 1, x1 = Math.ceil(maxX) + 1;
  const y0 = Math.floor(minY) - 1, y1 = Math.ceil(maxY) + 1;
  const z0 = Math.floor(minZ) - 1, z1 = Math.ceil(maxZ) + 1;
  for (let z = z0; z <= z1; z++) {
    const wz = z + 0.5;
    for (let y = y0; y <= y1; y++) {
      const wy = y + 0.5;
      for (let x = x0; x <= x1; x++) {
        const wx = x + 0.5;
        const lx = Math.floor(e[0] * wx + e[4] * wy + e[8] * wz + e[12]);
        const ly = Math.floor(e[1] * wx + e[5] * wy + e[9] * wz + e[13]);
        const lz = Math.floor(e[2] * wx + e[6] * wy + e[10] * wz + e[14]);
        const hex = vox[`${lx},${ly},${lz}`];
        if (hex) out[`${x},${y},${z}`] = hex;
      }
    }
  }
  return out;
}

function runBooleanSync(
  op: BooleanOperation,
  a: Record<string, string>,
  b: Record<string, string>
): Record<string, string> {
  const out: Record<string, string> = {};
  if (op === 'union') {
    for (const k in a) out[k] = a[k];
    for (const k in b) out[k] = b[k];
  } else if (op === 'subtract') {
    for (const k in a) {
      if (!b[k]) out[k] = a[k];
    }
  } else {
    for (const k in a) {
      if (b[k]) out[k] = a[k];
    }
  }
  return out;
}

async function runBooleanPackedAsync(
  op: BooleanOperation,
  a: Record<string, string>,
  b: Record<string, string>
): Promise<Record<string, string>> {
  const w = getWorker();
  if (!w) return runBooleanSync(op, a, b);
  const pa: PackedVoxelBuffer = packVoxelRecord(a);
  const pb: PackedVoxelBuffer = packVoxelRecord(b);
  const id = reqSeq++;
  const resp = await new Promise<WorkerResponse>((resolve) => {
    pending.set(id, resolve);
    w.postMessage(
      {
        id,
        type: 'boolean',
        op,
        aCoords: pa.coords,
        aColors: pa.colorIndices,
        aPalette: pa.palette,
        bCoords: pb.coords,
        bColors: pb.colorIndices,
        bPalette: pb.palette,
      },
      [pa.coords.buffer, pa.colorIndices.buffer, pb.coords.buffer, pb.colorIndices.buffer]
    );
  });
  if (resp.type !== 'boolean') return runBooleanSync(op, a, b);
  return unpackVoxelBuffer({
    coords: resp.coords,
    colorIndices: resp.colors,
    palette: resp.palette,
    count: resp.count,
  });
}

/**
 * Performs a multi-shape boolean CSG operation (Union, Subtract, Intersect)
 * with the first selected shape as the base and remaining selected shapes as operands.
 * Uses the transferable Web Worker off-thread for large shapes.
 */
export async function performMultiShapeBoolean(
  shapes: VoxelShape[],
  op: BooleanOperation
): Promise<VoxelShape | null> {
  if (shapes.length < 2) return null;
  let accumWorld = shapeToWorldVoxelMap(shapes[0]);
  for (let i = 1; i < shapes.length; i++) {
    const operandWorld = shapeToWorldVoxelMap(shapes[i]);
    const total = Object.keys(accumWorld).length + Object.keys(operandWorld).length;
    accumWorld =
      total > 20000
        ? await runBooleanPackedAsync(op, accumWorld, operandWorld)
        : runBooleanSync(op, accumWorld, operandWorld);
  }

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let count = 0;
  for (const k in accumWorld) {
    const [x, y, z] = parseVoxelKey(k);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
    count++;
  }
  if (count === 0 || !Number.isFinite(minX)) return null;

  const localVoxels: Record<string, string> = {};
  for (const k in accumWorld) {
    const [x, y, z] = parseVoxelKey(k);
    localVoxels[`${x - minX},${y - minY},${z - minZ}`] = accumWorld[k];
  }

  const size: [number, number, number] = [maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1];
  const pivot = integerPivotForBounds({
    min: [0, 0, 0],
    max: [size[0] - 1, size[1] - 1, size[2] - 1],
    size,
    center: [(size[0] - 1) / 2, (size[1] - 1) / 2, (size[2] - 1) / 2],
    count,
  });

  const label = op === 'union' ? 'Union' : op === 'subtract' ? 'Cut' : 'Intersect';
  return {
    id: generateId('shape'),
    name: `${shapes[0].name} ${label}`,
    visible: true,
    locked: false,
    groupId: shapes[0].groupId,
    position: [minX + pivot[0], minY + pivot[1], minZ + pivot[2]],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pivot,
    finish: shapes[0].finish,
    voxels: localVoxels,
  };
}
