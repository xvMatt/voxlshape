import { Vec3 } from '../types/voxel';
import { parseVoxelKey, voxelKey } from './voxelMath';

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
  const n = parseInt(full, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function colorDistance01(hexA: string, hexB: string): number {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  // Weighted perceptual RGB distance normalized to 0..1
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  const d = Math.sqrt(
    (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db
  );
  return d / 765;
}

/**
 * 3D Bresenham line between two integer voxel coordinates
 */
export function generateLineVoxels(start: Vec3, end: Vec3, maxCount = 20000): Vec3[] {
  let x1 = Math.round(start[0]);
  let y1 = Math.round(start[1]);
  let z1 = Math.round(start[2]);
  const x2 = Math.round(end[0]);
  const y2 = Math.round(end[1]);
  const z2 = Math.round(end[2]);

  const points: Vec3[] = [[x1, y1, z1]];
  const dx = Math.abs(x2 - x1);
  const dy = Math.abs(y2 - y1);
  const dz = Math.abs(z2 - z1);
  const xs = x2 > x1 ? 1 : -1;
  const ys = y2 > y1 ? 1 : -1;
  const zs = z2 > z1 ? 1 : -1;

  if (dx >= dy && dx >= dz) {
    let p1 = 2 * dy - dx;
    let p2 = 2 * dz - dx;
    while (x1 !== x2 && points.length < maxCount) {
      x1 += xs;
      if (p1 >= 0) {
        y1 += ys;
        p1 -= 2 * dx;
      }
      if (p2 >= 0) {
        z1 += zs;
        p2 -= 2 * dx;
      }
      p1 += 2 * dy;
      p2 += 2 * dz;
      points.push([x1, y1, z1]);
    }
  } else if (dy >= dx && dy >= dz) {
    let p1 = 2 * dx - dy;
    let p2 = 2 * dz - dy;
    while (y1 !== y2 && points.length < maxCount) {
      y1 += ys;
      if (p1 >= 0) {
        x1 += xs;
        p1 -= 2 * dy;
      }
      if (p2 >= 0) {
        z1 += zs;
        p2 -= 2 * dy;
      }
      p1 += 2 * dx;
      p2 += 2 * dz;
      points.push([x1, y1, z1]);
    }
  } else {
    let p1 = 2 * dy - dz;
    let p2 = 2 * dx - dz;
    while (z1 !== z2 && points.length < maxCount) {
      z1 += zs;
      if (p1 >= 0) {
        y1 += ys;
        p1 -= 2 * dz;
      }
      if (p2 >= 0) {
        x1 += xs;
        p2 -= 2 * dz;
      }
      p1 += 2 * dy;
      p2 += 2 * dx;
      points.push([x1, y1, z1]);
    }
  }
  return points;
}

/**
 * Axis-aligned elliptical cylinder fitted between two opposite drag corners
 */
export function generateCylinderDragVoxels(
  start: Vec3,
  end: Vec3,
  hollow = false,
  maxCount = 24000
): Vec3[] {
  const minX = Math.min(start[0], end[0]);
  const maxX = Math.max(start[0], end[0]);
  const minY = Math.min(start[1], end[1]);
  const maxY = Math.max(start[1], end[1]);
  const minZ = Math.min(start[2], end[2]);
  const maxZ = Math.max(start[2], end[2]);

  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const rx = Math.max(0.5, (maxX - minX + 1) * 0.5);
  const rz = Math.max(0.5, (maxZ - minZ + 1) * 0.5);
  const innerRx = Math.max(0, rx - 1);
  const innerRz = Math.max(0, rz - 1);

  const out: Vec3[] = [];
  for (let y = minY; y <= maxY && out.length < maxCount; y++) {
    for (let x = minX; x <= maxX && out.length < maxCount; x++) {
      const nx = (x - cx) / rx;
      for (let z = minZ; z <= maxZ && out.length < maxCount; z++) {
        const nz = (z - cz) / rz;
        if (nx * nx + nz * nz <= 1.02) {
          if (hollow && innerRx > 0 && innerRz > 0) {
            const inx = (x - cx) / innerRx;
            const inz = (z - cz) / innerRz;
            if (inx * inx + inz * inz < 0.96) continue;
          }
          out.push([x, y, z]);
        }
      }
    }
  }
  return out;
}

/**
 * Axis-aligned ellipsoid/sphere fitted inside the drag box
 */
export function generateSphereDragVoxels(
  start: Vec3,
  end: Vec3,
  hollow = false,
  maxCount = 24000
): Vec3[] {
  const minX = Math.min(start[0], end[0]);
  const maxX = Math.max(start[0], end[0]);
  const minY = Math.min(start[1], end[1]);
  const maxY = Math.max(start[1], end[1]);
  const minZ = Math.min(start[2], end[2]);
  const maxZ = Math.max(start[2], end[2]);

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const rx = Math.max(0.5, (maxX - minX + 1) * 0.5);
  const ry = Math.max(0.5, (maxY - minY + 1) * 0.5);
  const rz = Math.max(0.5, (maxZ - minZ + 1) * 0.5);

  const out: Vec3[] = [];
  for (let x = minX; x <= maxX && out.length < maxCount; x++) {
    const nx = (x - cx) / rx;
    for (let y = minY; y <= maxY && out.length < maxCount; y++) {
      const ny = (y - cy) / ry;
      for (let z = minZ; z <= maxZ && out.length < maxCount; z++) {
        const nz = (z - cz) / rz;
        const dist = nx * nx + ny * ny + nz * nz;
        if (dist <= 1.02) {
          if (hollow && dist < 0.62) continue;
          out.push([x, y, z]);
        }
      }
    }
  }
  return out;
}

/**
 * Magic-wand or Select-by-Color voxel selection inside a shape
 */
export function selectVoxelsByColor(
  voxels: Record<string, string>,
  seedCoord: Vec3,
  mode: 'connected' | 'all_matching',
  tolerance = 0.08,
  maxSelect = 40000
): string[] {
  const seedKey = voxelKey(seedCoord[0], seedCoord[1], seedCoord[2]);
  const targetColor = voxels[seedKey];
  if (!targetColor) return [];

  if (mode === 'all_matching') {
    const out: string[] = [];
    for (const [k, c] of Object.entries(voxels)) {
      if (colorDistance01(c, targetColor) <= tolerance) {
        out.push(k);
        if (out.length >= maxSelect) break;
      }
    }
    return out;
  }

  // 6-connected BFS flood selection
  const visited = new Set<string>([seedKey]);
  const queue: Vec3[] = [seedCoord];
  const out: string[] = [];
  const dirs: Vec3[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];

  let head = 0;
  while (head < queue.length && out.length < maxSelect) {
    const [x, y, z] = queue[head++];
    const k = voxelKey(x, y, z);
    const col = voxels[k];
    if (!col || colorDistance01(col, targetColor) > tolerance) continue;
    out.push(k);

    for (const [dx, dy, dz] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      const nk = voxelKey(nx, ny, nz);
      if (!visited.has(nk) && voxels[nk] !== undefined) {
        visited.add(nk);
        queue.push([nx, ny, nz]);
      }
    }
  }
  return out;
}

/**
 * Replace all voxels matching fromHex (within tolerance) with toHex
 */
export function replaceColorInVoxels(
  voxels: Record<string, string>,
  fromHex: string,
  toHex: string,
  tolerance = 0.06
): { next: Record<string, string>; changedCount: number } {
  const next: Record<string, string> = {};
  let changedCount = 0;
  const target = toHex.toLowerCase();
  for (const [k, c] of Object.entries(voxels)) {
    if (colorDistance01(c, fromHex) <= tolerance && c.toLowerCase() !== target) {
      next[k] = target;
      changedCount++;
    } else {
      next[k] = c;
    }
  }
  return { next, changedCount };
}

/**
 * Extract selected keys from a voxel map into a new standalone voxel dictionary
 */
export function extractVoxelsByKeys(
  voxels: Record<string, string>,
  keys: string[]
): { remaining: Record<string, string>; extracted: Record<string, string> } {
  const keySet = new Set(keys);
  const remaining: Record<string, string> = {};
  const extracted: Record<string, string> = {};
  for (const [k, c] of Object.entries(voxels)) {
    if (keySet.has(k)) {
      extracted[k] = c;
    } else {
      remaining[k] = c;
    }
  }
  return { remaining, extracted };
}

export function stampVoxelsAtSurface(
  targetVoxels: Record<string, string>,
  stampVoxels: Record<string, string>,
  anchor: Vec3,
  normal: Vec3,
  maxStampVoxels = 12000
): Record<string, string> {
  const keys = Object.keys(stampVoxels);
  if (keys.length === 0) return targetVoxels;

  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  const parsed: Array<[Vec3, string]> = [];
  for (let i = 0; i < keys.length && i < maxStampVoxels; i++) {
    const k = keys[i];
    const c = parseVoxelKey(k);
    if (c[0] < minX) minX = c[0];
    if (c[1] < minY) minY = c[1];
    if (c[2] < minZ) minZ = c[2];
    if (c[0] > maxX) maxX = c[0];
    if (c[1] > maxY) maxY = c[1];
    if (c[2] > maxZ) maxZ = c[2];
    parsed.push([c, stampVoxels[k]]);
  }

  const cx = Math.floor((minX + maxX) * 0.5);
  const cy = Math.floor((minY + maxY) * 0.5);
  const cz = Math.floor((minZ + maxZ) * 0.5);

  const next = { ...targetVoxels };
  for (const [[sx, sy, sz], col] of parsed) {
    let ox = sx - cx;
    let oy = sy - minY;
    let oz = sz - cz;
    if (normal[1] < 0) {
      oy = sy - maxY;
    } else if (normal[0] > 0) {
      ox = sx - minX;
      oy = sy - cy;
    } else if (normal[0] < 0) {
      ox = sx - maxX;
      oy = sy - cy;
    } else if (normal[2] > 0) {
      oz = sz - minZ;
      oy = sy - cy;
    } else if (normal[2] < 0) {
      oz = sz - maxZ;
      oy = sy - cy;
    }
    next[voxelKey(anchor[0] + ox, anchor[1] + oy, anchor[2] + oz)] = col;
  }
  return next;
}
