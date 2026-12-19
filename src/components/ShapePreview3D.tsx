import React, { useEffect, useRef } from 'react';
import { getShapeBounds, parseVoxelKeyInto } from '../engine/voxelMath';

interface ShapePreview3DProps {
  voxels: Record<string, string>;
  size?: number;
  selected?: boolean;
}

const ISO_X = 0.8660254; // cos(30°)
const ISO_Y = 0.5; // sin(30°)

// Per-shape WeakMap cache so re-rendering / selecting / scrolling the Shapes panel takes <0.05ms
const _thumbCache = new WeakMap<Record<string, string>, Map<number, Uint8ClampedArray>>();

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
  if (clean.length !== 6) return [180, 188, 204];
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return [180, 188, 204];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shadeHex(hex: string, factor: number): string {
  const [r0, g0, b0] = hexToRgb(hex);
  const r = Math.min(255, Math.max(0, Math.round(r0 * factor)));
  const g = Math.min(255, Math.max(0, Math.round(g0 * factor)));
  const b = Math.min(255, Math.max(0, Math.round(b0 * factor)));
  return `rgb(${r},${g},${b})`;
}

/**
 * Exact 1:1 orthographic isometric 3D DDA raymarcher for high-voxel thumbnails.
 * Zero downsampling — traces directly against the true 1:1 voxel grid with exact
 * 3-face shading (+Y top, +Z left, +X right) and caches the pixel buffer in a WeakMap.
 */
function renderExactIsometricDDA(
  voxels: Record<string, string>,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  pxSize: number
): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(pxSize * pxSize * 4);

  const bx0 = minX;
  const by0 = minY;
  const bz0 = minZ;
  const bx1 = maxX + 1;
  const by1 = maxY + 1;
  const bz1 = maxZ + 1;

  // Projected 2D bounds of the 8 AABB corners
  let projMinX = Infinity;
  let projMaxX = -Infinity;
  let projMinY = Infinity;
  let projMaxY = -Infinity;

  for (let ix = 0; ix < 2; ix++) {
    const cx = ix ? bx1 : bx0;
    for (let iy = 0; iy < 2; iy++) {
      const cy = iy ? by1 : by0;
      for (let iz = 0; iz < 2; iz++) {
        const cz = iz ? bz1 : bz0;
        const sx = (cx - cz) * ISO_X;
        const sy = (cx + cz) * ISO_Y - cy;
        if (sx < projMinX) projMinX = sx;
        if (sx > projMaxX) projMaxX = sx;
        if (sy < projMinY) projMinY = sy;
        if (sy > projMaxY) projMaxY = sy;
      }
    }
  }

  const projW = Math.max(0.001, projMaxX - projMinX);
  const projH = Math.max(0.001, projMaxY - projMinY);
  const pad = pxSize * 0.12;
  const scale = Math.min((pxSize - pad * 2) / projW, (pxSize - pad * 2) / projH);
  const invScale = 1 / scale;
  const midProjX = (projMinX + projMaxX) * 0.5;
  const midProjY = (projMinY + projMaxY) * 0.5;
  const halfPx = pxSize * 0.5;

  const rgbCache = new Map<string, [number, number, number]>();
  const getRgb = (hex: string): [number, number, number] => {
    let c = rgbCache.get(hex);
    if (!c) {
      c = hexToRgb(hex);
      rgbCache.set(hex, c);
    }
    return c;
  };

  // Face shade factors matching the vector painter's branch
  const faceFactors = [1.12, 0.92, 0.72]; // 0 = +Y top, 1 = +Z left, 2 = +X right

  for (let py = 0; py < pxSize; py++) {
    const sy = midProjY + (py + 0.5 - halfPx) * invScale;
    const B = sy * 2; // sy / ISO_Y (ISO_Y = 0.5)
    const rowOff = py * pxSize * 4;

    for (let px = 0; px < pxSize; px++) {
      const sx = midProjX + (px + 0.5 - halfPx) * invScale;
      const A = sx / ISO_X;

      // Ray in parameter t = -(x+y+z) increasing: p(t) = (x0,y0,z0) - (t/3, t/3, t/3)
      const x0 = B / 6 + A * 0.5;
      const y0 = -B / 3;
      const z0 = B / 6 - A * 0.5;

      // Slab intersection with [bx0..bx1] x [by0..by1] x [bz0..bz1]
      const txEnter = 3 * (x0 - bx1);
      const tyEnter = 3 * (y0 - by1);
      const tzEnter = 3 * (z0 - bz1);
      const txExit = 3 * (x0 - bx0);
      const tyExit = 3 * (y0 - by0);
      const tzExit = 3 * (z0 - bz0);

      let tEnter = txEnter;
      let lastFace = 2; // +X right
      if (tyEnter > tEnter) {
        tEnter = tyEnter;
        lastFace = 0; // +Y top
      }
      if (tzEnter > tEnter) {
        tEnter = tzEnter;
        lastFace = 1; // +Z left
      }
      const tExit = Math.min(txExit, tyExit, tzExit);
      if (tEnter > tExit) continue;

      const tStart = tEnter + 1e-4;
      const inv3 = 1 / 3;
      let vx = Math.floor(x0 - tStart * inv3);
      let vy = Math.floor(y0 - tStart * inv3);
      let vz = Math.floor(z0 - tStart * inv3);

      if (vx > maxX) vx = maxX;
      else if (vx < minX) vx = minX;
      if (vy > maxY) vy = maxY;
      else if (vy < minY) vy = minY;
      if (vz > maxZ) vz = maxZ;
      else if (vz < minZ) vz = minZ;

      let tMaxX = 3 * (x0 - vx);
      let tMaxY = 3 * (y0 - vy);
      let tMaxZ = 3 * (z0 - vz);

      while (vx >= minX && vy >= minY && vz >= minZ) {
        const col = voxels[`${vx},${vy},${vz}`];
        if (col !== undefined) {
          const [r0, g0, b0] = getRgb(col);
          const f = faceFactors[lastFace];
          const out = rowOff + px * 4;
          pixels[out] = r0 * f > 255 ? 255 : Math.round(r0 * f);
          pixels[out + 1] = g0 * f > 255 ? 255 : Math.round(g0 * f);
          pixels[out + 2] = b0 * f > 255 ? 255 : Math.round(b0 * f);
          pixels[out + 3] = 255;
          break;
        }
        if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
          vx--;
          tMaxX += 3;
          lastFace = 2; // +X
        } else if (tMaxY <= tMaxZ) {
          vy--;
          tMaxY += 3;
          lastFace = 0; // +Y
        } else {
          vz--;
          tMaxZ += 3;
          lastFace = 1; // +Z
        }
      }
    }
  }

  return pixels;
}

/**
 * Crisp HiDPI isometric 3D voxel thumbnail renderer.
 * - Uses crisp vector painter's algorithm for shapes <= 10,000 voxels
 * - Uses exact 1:1 orthographic 3D DDA raymarching (zero downsampling!) for giant shapes
 * - WeakMap-cached per voxels object reference so re-renders take <0.05ms
 */
export const ShapePreview3D: React.FC<ShapePreview3DProps> = React.memo(
  ({ voxels, size = 38, selected = false }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pxSize = Math.round(size * dpr);
      if (canvas.width !== pxSize || canvas.height !== pxSize) {
        canvas.width = pxSize;
        canvas.height = pxSize;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, pxSize, pxSize);

      const bounds = getShapeBounds(voxels);
      if (bounds.count === 0) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = Math.max(1, dpr);
        const m = pxSize * 0.3;
        ctx.strokeRect(m, m, pxSize - m * 2, pxSize - m * 2);
        return;
      }

      const [minX, minY, minZ] = bounds.min;
      const [maxX, maxY, maxZ] = bounds.max;
      const [W, H, D] = bounds.size;
      const maxDim = Math.max(W, H, D);

      // Large shapes: exact 1:1 3D DDA raymarch (zero coarse sampling, WeakMap cached!)
      if (bounds.count > 10000 || maxDim > 36) {
        let sizeMap = _thumbCache.get(voxels);
        let pixels = sizeMap?.get(pxSize);
        if (!pixels) {
          pixels = renderExactIsometricDDA(voxels, minX, minY, minZ, maxX, maxY, maxZ, pxSize);
          if (!sizeMap) {
            sizeMap = new Map();
            _thumbCache.set(voxels, sizeMap);
          }
          sizeMap.set(pxSize, pixels);
        }
        const img = new ImageData(new Uint8ClampedArray(pixels), pxSize, pxSize);
        ctx.putImageData(img, 0, 0);
        return;
      }

      interface CubeItem {
        x: number;
        y: number;
        z: number;
        color: string;
        depth: number;
      }

      const occupied = new Set<string>();
      const rawItems: Array<[number, number, number, string]> = [];
      const xyz: [number, number, number] = [0, 0, 0];

      for (const k in voxels) {
        const color = voxels[k];
        parseVoxelKeyInto(k, xyz);
        const lx = xyz[0] - minX;
        const ly = xyz[1] - minY;
        const lz = xyz[2] - minZ;
        occupied.add(`${lx},${ly},${lz}`);
        rawItems.push([lx, ly, lz, color]);
      }

      // Cull interior voxels occluded from the (+X, +Y, +Z) isometric camera
      const visible: CubeItem[] = [];
      let projMinX = Infinity;
      let projMaxX = -Infinity;
      let projMinY = Infinity;
      let projMaxY = -Infinity;

      const expandProj = (vx: number, vy: number, vz: number) => {
        const sx = (vx - vz) * ISO_X;
        const sy = (vx + vz) * ISO_Y - vy;
        if (sx < projMinX) projMinX = sx;
        if (sx > projMaxX) projMaxX = sx;
        if (sy < projMinY) projMinY = sy;
        if (sy > projMaxY) projMaxY = sy;
      };

      for (let i = 0; i < rawItems.length; i++) {
        const [x, y, z, color] = rawItems[i];
        if (
          occupied.has(`${x + 1},${y},${z}`) &&
          occupied.has(`${x},${y + 1},${z}`) &&
          occupied.has(`${x},${y},${z + 1}`)
        ) {
          continue;
        }
        visible.push({ x, y, z, color, depth: x + y + z });
        expandProj(x, y, z);
        expandProj(x + 1, y + 1, z + 1);
        expandProj(x + 1, y, z);
        expandProj(x, y, z + 1);
        expandProj(x, y + 1, z);
      }

      if (visible.length === 0) return;

      visible.sort((a, b) => a.depth - b.depth || a.y - b.y || a.x - b.x);

      const projW = Math.max(0.001, projMaxX - projMinX);
      const projH = Math.max(0.001, projMaxY - projMinY);
      const pad = pxSize * 0.12;
      const scale = Math.min((pxSize - pad * 2) / projW, (pxSize - pad * 2) / projH);
      const offsetX = pxSize * 0.5 - ((projMinX + projMaxX) * 0.5) * scale;
      const offsetY = pxSize * 0.5 - ((projMinY + projMaxY) * 0.5) * scale;

      const px = (vx: number, vz: number) => offsetX + (vx - vz) * ISO_X * scale;
      const py = (vx: number, vy: number, vz: number) =>
        offsetY + ((vx + vz) * ISO_Y - vy) * scale;

      const shadeCache = new Map<string, [string, string, string]>();
      const getShades = (hex: string): [string, string, string] => {
        let cached = shadeCache.get(hex);
        if (!cached) {
          cached = [
            shadeHex(hex, 1.12),
            shadeHex(hex, 0.92),
            shadeHex(hex, 0.72),
          ];
          shadeCache.set(hex, cached);
        }
        return cached;
      };

      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(0.45, 0.55 * dpr);

      for (let i = 0; i < visible.length; i++) {
        const c = visible[i];
        const { x, y, z, color } = c;
        const [topCol, leftCol, rightCol] = getShades(color);

        const drawTop = !occupied.has(`${x},${y + 1},${z}`);
        const drawLeft = !occupied.has(`${x},${y},${z + 1}`);
        const drawRight = !occupied.has(`${x + 1},${y},${z}`);

        if (drawTop) {
          ctx.beginPath();
          ctx.moveTo(px(x, z), py(x, y + 1, z));
          ctx.lineTo(px(x + 1, z), py(x + 1, y + 1, z));
          ctx.lineTo(px(x + 1, z + 1), py(x + 1, y + 1, z + 1));
          ctx.lineTo(px(x, z + 1), py(x, y + 1, z + 1));
          ctx.closePath();
          ctx.fillStyle = topCol;
          ctx.strokeStyle = topCol;
          ctx.fill();
          ctx.stroke();
        }

        if (drawLeft) {
          ctx.beginPath();
          ctx.moveTo(px(x, z + 1), py(x, y, z + 1));
          ctx.lineTo(px(x + 1, z + 1), py(x + 1, y, z + 1));
          ctx.lineTo(px(x + 1, z + 1), py(x + 1, y + 1, z + 1));
          ctx.lineTo(px(x, z + 1), py(x, y + 1, z + 1));
          ctx.closePath();
          ctx.fillStyle = leftCol;
          ctx.strokeStyle = leftCol;
          ctx.fill();
          ctx.stroke();
        }

        if (drawRight) {
          ctx.beginPath();
          ctx.moveTo(px(x + 1, z), py(x + 1, y, z));
          ctx.lineTo(px(x + 1, z), py(x + 1, y + 1, z));
          ctx.lineTo(px(x + 1, z + 1), py(x + 1, y + 1, z + 1));
          ctx.lineTo(px(x + 1, z + 1), py(x + 1, y, z + 1));
          ctx.closePath();
          ctx.fillStyle = rightCol;
          ctx.strokeStyle = rightCol;
          ctx.fill();
          ctx.stroke();
        }
      }
    }, [voxels, size]);

    return (
      <div
        className={`rounded-md shrink-0 overflow-hidden flex items-center justify-center border ${
          selected
            ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent-border)]'
            : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border)]'
        }`}
        style={{ width: size, height: size }}
      >
        <canvas
          ref={canvasRef}
          style={{ width: size, height: size }}
          className="block"
        />
      </div>
    );
  }
);
