import { parseVoxelKey } from './voxelMath';

/**
 * Compact typed-array voxel storage for low-GC processing and zero-copy
 * transferable Web Worker messages on large (1M+) voxel shapes.
 */
export interface PackedVoxelBuffer {
  /** Interleaved [x, y, z, x, y, z, ...] local integer coordinates */
  coords: Int32Array;
  /** Palette index per voxel into `palette` */
  colorIndices: Uint32Array;
  /** Unique #rrggbb strings referenced by colorIndices */
  palette: string[];
  count: number;
}

export function packVoxelRecord(voxels: Record<string, string>): PackedVoxelBuffer {
  const keys = Object.keys(voxels);
  const count = keys.length;
  const coords = new Int32Array(count * 3);
  const colorIndices = new Uint32Array(count);
  const palette: string[] = [];
  const colorToIdx = new Map<string, number>();

  for (let i = 0; i < count; i++) {
    const k = keys[i];
    const [x, y, z] = parseVoxelKey(k);
    const o = i * 3;
    coords[o] = x;
    coords[o + 1] = y;
    coords[o + 2] = z;

    const hex = voxels[k];
    let idx = colorToIdx.get(hex);
    if (idx === undefined) {
      idx = palette.length;
      palette.push(hex);
      colorToIdx.set(hex, idx);
    }
    colorIndices[i] = idx;
  }

  return { coords, colorIndices, palette, count };
}

export function unpackVoxelBuffer(buf: PackedVoxelBuffer): Record<string, string> {
  const out: Record<string, string> = {};
  const { coords, colorIndices, palette, count } = buf;
  for (let i = 0; i < count; i++) {
    const o = i * 3;
    out[`${coords[o]},${coords[o + 1]},${coords[o + 2]}`] = palette[colorIndices[i]] || '#808080';
  }
  return out;
}

export interface VoxelBufferStats {
  count: number;
  uniqueColors: number;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export function computePackedBufferStats(buf: PackedVoxelBuffer): VoxelBufferStats {
  if (buf.count === 0) {
    return {
      count: 0,
      uniqueColors: 0,
      minX: 0,
      minY: 0,
      minZ: 0,
      maxX: 0,
      maxY: 0,
      maxZ: 0,
    };
  }
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const c = buf.coords;
  for (let i = 0; i < buf.count; i++) {
    const o = i * 3;
    const x = c[o], y = c[o + 1], z = c[o + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  return {
    count: buf.count,
    uniqueColors: buf.palette.length,
    minX,
    minY,
    minZ,
    maxX,
    maxY,
    maxZ,
  };
}
