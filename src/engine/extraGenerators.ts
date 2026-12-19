import {
  FenceGeneratorOptions,
  FenceKind,
  PropGeneratorOptions,
  PropKind,
  ShapeGeneratorParams,
  TextGeneratorOptions,
  WaterGeneratorOptions,
  WaterKind,
} from '../types/voxel';

// Cache decoded image dataURLs synchronously so preview updates don't flicker
const imagePixelCache = new Map<string, HTMLCanvasElement>();

export function cacheImageDataUrlForVoxelizer(dataUrl: string, onReady?: () => void): void {
  if (!dataUrl || imagePixelCache.has(dataUrl)) {
    onReady?.();
    return;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0);
      imagePixelCache.set(dataUrl, c);
    }
    onReady?.();
  };
  img.src = dataUrl;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    clamp(r).toString(16).padStart(2, '0') +
    clamp(g).toString(16).padStart(2, '0') +
    clamp(b).toString(16).padStart(2, '0')
  );
}

function hash3(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1597334677) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function shadeHex(hex: string, factor: number): string {
  const c = hex.replace('#', '');
  if (c.length !== 6) return hex;
  const r = parseInt(c.slice(0, 2), 16) * factor;
  const g = parseInt(c.slice(2, 4), 16) * factor;
  const b = parseInt(c.slice(4, 6), 16) * factor;
  return rgbToHex(r, g, b);
}

// ============================================================
// 1. 3D Voxel Text & Image-to-Voxel Extruder / Heightmap
// ============================================================

export const DEFAULT_TEXT_OPTIONS: TextGeneratorOptions = {
  sourceMode: 'text',
  text: 'VXL',
  fontFamily: 'Inter, system-ui, sans-serif',
  bold: true,
  extrudeMode: 'extrude',
  bevelFront: true,
  imageDataUrl: undefined,
  imageThreshold: 0.2,
  frontColor: '#60a5fa',
  sideColor: '#254273',
};

function renderTightTextCanvas(opts: TextGeneratorOptions): HTMLCanvasElement | null {
  const label = (opts.text || 'VXL').trim() || 'VXL';
  const hiSize = 128;
  const weight = opts.bold ? '800' : '500';
  const font = `${weight} ${hiSize}px ${opts.fontFamily || 'sans-serif'}`;

  const scratch = document.createElement('canvas');
  scratch.width = Math.max(256, label.length * hiSize * 1.2);
  scratch.height = Math.round(hiSize * 1.8);
  const sctx = scratch.getContext('2d', { willReadFrequently: true });
  if (!sctx) return null;

  sctx.font = font;
  const metrics = sctx.measureText(label);
  const neededW = Math.ceil(Math.max(metrics.width, hiSize) + hiSize * 0.4);
  if (neededW > scratch.width) {
    scratch.width = neededW;
    sctx.font = font;
  }

  sctx.clearRect(0, 0, scratch.width, scratch.height);
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillStyle = opts.frontColor || '#60a5fa';
  sctx.fillText(label, scratch.width * 0.5, scratch.height * 0.5);

  const img = sctx.getImageData(0, 0, scratch.width, scratch.height);
  const d = img.data;
  let minX = scratch.width;
  let maxX = -1;
  let minY = scratch.height;
  let maxY = -1;

  for (let y = 0; y < scratch.height; y++) {
    const row = y * scratch.width * 4;
    for (let x = 0; x < scratch.width; x++) {
      if (d[row + x * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const cropped = document.createElement('canvas');
  cropped.width = cropW;
  cropped.height = cropH;
  const cctx = cropped.getContext('2d');
  if (!cctx) return null;
  cctx.drawImage(scratch, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
  return cropped;
}

export function measureNaturalTextAspect(opts: TextGeneratorOptions): number {
  if (typeof document === 'undefined') return 2.4;
  if (opts.sourceMode === 'image' && opts.imageDataUrl) {
    const cached = imagePixelCache.get(opts.imageDataUrl);
    if (cached && cached.height > 0) {
      return Math.max(0.25, cached.width / cached.height);
    }
  }
  const tight = renderTightTextCanvas(opts);
  if (!tight || tight.height === 0) return 2.4;
  return Math.max(0.25, tight.width / tight.height);
}

export function generateTextOrImageVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const opts: TextGeneratorOptions = params.text || DEFAULT_TEXT_OPTIONS;
  const W = Math.max(2, Math.round(params.width));
  const H = Math.max(2, Math.round(params.height));
  const D = Math.max(1, Math.round(params.depth));
  const voxels: Record<string, string> = {};

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return voxels;

  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const isImage = opts.sourceMode === 'image' && opts.imageDataUrl;
  if (isImage) {
    const cached = imagePixelCache.get(opts.imageDataUrl!);
    if (cached) {
      const imgAspect = cached.width / Math.max(1, cached.height);
      const boxAspect = W / H;
      let drawW = W;
      let drawH = H;
      if (imgAspect > boxAspect) {
        drawH = Math.max(1, Math.round(W / imgAspect));
      } else {
        drawW = Math.max(1, Math.round(H * imgAspect));
      }
      const ox = Math.floor((W - drawW) / 2);
      const oy = Math.floor((H - drawH) / 2);
      ctx.drawImage(cached, ox, oy, drawW, drawH);
    } else {
      cacheImageDataUrlForVoxelizer(opts.imageDataUrl!);
      ctx.fillStyle = opts.frontColor;
      ctx.fillRect(1, 1, Math.max(1, W - 2), Math.max(1, H - 2));
    }
  } else {
    const tight = renderTightTextCanvas(opts);
    if (tight) {
      const textAspect = tight.width / Math.max(1, tight.height);
      const boxAspect = W / H;
      let drawW = W;
      let drawH = H;
      if (textAspect > boxAspect) {
        drawH = Math.max(1, Math.round(W / textAspect));
      } else {
        drawW = Math.max(1, Math.round(H * textAspect));
      }
      const ox = Math.floor((W - drawW) / 2);
      const oy = Math.floor((H - drawH) / 2);
      ctx.drawImage(tight, ox, oy, drawW, drawH);
    }
  }

  const data = ctx.getImageData(0, 0, W, H).data;
  const alphaCut = isImage
    ? Math.max(10, Math.round(opts.imageThreshold * 255))
    : 85;

  // Build 2D mask first for optional bevel calculation
  const mask = new Uint8Array(W * H);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const idx = (py * W + px) * 4;
      if (data[idx + 3] >= alphaCut) {
        mask[py * W + px] = 1;
      }
    }
  }

  for (let py = 0; py < H; py++) {
    const vy = H - 1 - py; // Flip Y so canvas top maps to +Y
    for (let px = 0; px < W; px++) {
      const mIdx = py * W + px;
      if (!mask[mIdx]) continue;
      const idx = mIdx * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const colFront = isImage ? rgbToHex(r, g, b) : opts.frontColor;
      const colSide = isImage ? shadeHex(colFront, 0.72) : opts.sideColor;

      if (opts.extrudeMode === 'heightmap') {
        const colH = Math.max(1, Math.min(D, Math.round(lum * D)));
        for (let z = 0; z < colH; z++) {
          voxels[`${px},${vy},${z}`] = z === colH - 1 ? colFront : shadeHex(colFront, 0.78 + 0.22 * (z / colH));
        }
      } else {
        // Optional subtle front bevel removes outer silhouette corners on the front z layer
        let isOuterEdge = false;
        if (opts.bevelFront && D >= 2) {
          const left = px > 0 ? mask[mIdx - 1] : 0;
          const right = px < W - 1 ? mask[mIdx + 1] : 0;
          const up = py > 0 ? mask[mIdx - W] : 0;
          const down = py < H - 1 ? mask[mIdx + W] : 0;
          isOuterEdge = !(left && right && up && down);
        }
        const maxZ = isOuterEdge ? Math.max(0, D - 2) : D - 1;
        for (let z = 0; z <= maxZ; z++) {
          voxels[`${px},${vy},${z}`] = z === maxZ ? colFront : colSide;
        }
      }
    }
  }

  return voxels;
}

// ============================================================
// 2. Fences, Walls, Hedges & Paths Generator
// ============================================================

export const FENCE_PRESETS: Record<
  FenceKind,
  { label: string; defaultSize: [number, number, number]; options: FenceGeneratorOptions }
> = {
  picket: {
    label: 'Picket Fence',
    defaultSize: [22, 6, 3],
    options: {
      kind: 'picket',
      postSpacing: 6,
      gateGap: 0,
      addCaps: true,
      primaryColor: '#e9ecef',
      secondaryColor: '#cfd6de',
      accentColor: '#98a4b3',
    },
  },
  ranch: {
    label: 'Ranch Rail',
    defaultSize: [24, 6, 3],
    options: {
      kind: 'ranch',
      postSpacing: 6,
      gateGap: 4,
      addCaps: true,
      primaryColor: '#8c6239',
      secondaryColor: '#694726',
      accentColor: '#4f351c',
    },
  },
  stone_wall: {
    label: 'Stone Wall',
    defaultSize: [22, 7, 4],
    options: {
      kind: 'stone_wall',
      postSpacing: 7,
      gateGap: 0,
      addCaps: true,
      primaryColor: '#8e95a1',
      secondaryColor: '#6e7582',
      accentColor: '#b3bac4',
    },
  },
  curtain_wall: {
    label: 'Castle Wall',
    defaultSize: [26, 12, 6],
    options: {
      kind: 'curtain_wall',
      postSpacing: 6,
      gateGap: 6,
      addCaps: true,
      primaryColor: '#848b96',
      secondaryColor: '#646b75',
      accentColor: '#a6aeb8',
    },
  },
  hedge: {
    label: 'Trimmed Hedge',
    defaultSize: [20, 6, 4],
    options: {
      kind: 'hedge',
      postSpacing: 5,
      gateGap: 0,
      addCaps: true,
      primaryColor: '#36753b',
      secondaryColor: '#4f994a',
      accentColor: '#f57ba2',
    },
  },
  cobble_path: {
    label: 'Cobble Path',
    defaultSize: [24, 2, 7],
    options: {
      kind: 'cobble_path',
      postSpacing: 4,
      gateGap: 0,
      addCaps: true,
      primaryColor: '#989ea8',
      secondaryColor: '#757c87',
      accentColor: '#4f7a44',
    },
  },
};

export function generateFenceVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const opts: FenceGeneratorOptions = params.fence || FENCE_PRESETS.picket.options;
  const W = Math.max(4, Math.round(params.width));
  const H = Math.max(2, Math.round(params.height));
  const D = Math.max(1, Math.round(params.depth));
  const seed = params.seed || 42;
  const voxels: Record<string, string> = {};

  const cz = Math.floor(D / 2);
  const midX = (W - 1) * 0.5;
  const spacing = Math.max(2, Math.round(opts.postSpacing));
  const gateHalf = opts.gateGap > 0 ? opts.gateGap * 0.5 : 0;

  const isInGate = (x: number) => gateHalf > 0 && Math.abs(x - midX) < gateHalf;
  const isPost = (x: number) =>
    x === 0 ||
    x === W - 1 ||
    x % spacing === 0 ||
    (gateHalf > 0 && Math.abs(Math.abs(x - midX) - gateHalf) <= 0.6);

  if (opts.kind === 'cobble_path') {
    for (let x = 0; x < W; x++) {
      for (let z = 0; z < D; z++) {
        const rnd = hash3(x, 0, z, seed);
        const isBorder = z === 0 || z === D - 1;
        if (isBorder && opts.addCaps) {
          voxels[`${x},0,${z}`] = rnd > 0.35 ? opts.secondaryColor : opts.accentColor;
          continue;
        }
        const stonePatch = ((x + (z % 2) * 2) % 3 === 0) || rnd > 0.62;
        const col = stonePatch
          ? rnd > 0.45
            ? opts.primaryColor
            : opts.secondaryColor
          : opts.accentColor;
        voxels[`${x},0,${z}`] = col;
        if (H >= 2 && stonePatch && rnd > 0.72) {
          voxels[`${x},1,${z}`] = shadeHex(opts.primaryColor, 1.06);
        }
      }
    }
    return voxels;
  }

  for (let x = 0; x < W; x++) {
    const gate = isInGate(x);
    const post = isPost(x);

    if (opts.kind === 'picket') {
      if (gate) continue;
      if (post) {
        for (let y = 0; y < H; y++) {
          voxels[`${x},${y},${cz}`] = y === H - 1 && opts.addCaps ? opts.accentColor : opts.secondaryColor;
        }
      } else {
        // Horizontal rails
        if (H >= 3) {
          voxels[`${x},1,${cz}`] = opts.secondaryColor;
          voxels[`${x},${Math.max(1, H - 3)},${cz}`] = opts.secondaryColor;
        }
        // Pickets every 2 voxels
        if (x % 2 === 0) {
          const picketTop = opts.addCaps ? H - 1 : H - 2;
          for (let y = 0; y < picketTop; y++) {
            voxels[`${x},${y},${cz}`] = opts.primaryColor;
          }
        }
      }
    } else if (opts.kind === 'ranch') {
      if (gate) continue;
      if (post) {
        for (let y = 0; y < H; y++) {
          voxels[`${x},${y},${cz}`] = y === H - 1 && opts.addCaps ? opts.accentColor : opts.secondaryColor;
        }
      } else {
        // Double or triple horizontal rails
        const railYs = H >= 6 ? [1, Math.floor(H * 0.5), H - 2] : [1, Math.max(1, H - 2)];
        for (const ry of railYs) {
          voxels[`${x},${ry},${cz}`] = opts.primaryColor;
        }
      }
    } else if (opts.kind === 'stone_wall') {
      if (gate) continue;
      const wallTop = post ? H : Math.max(2, H - 1);
      for (let y = 0; y < wallTop; y++) {
        for (let z = 0; z < D; z++) {
          if (post || (z > 0 && z < D - 1) || D <= 2) {
            const rnd = hash3(x, y, z, seed);
            const isCap = opts.addCaps && y === wallTop - 1;
            const col = isCap
              ? opts.accentColor
              : rnd > 0.45
              ? opts.primaryColor
              : opts.secondaryColor;
            voxels[`${x},${y},${z}`] = col;
          }
        }
      }
    } else if (opts.kind === 'curtain_wall') {
      const gateArchY = Math.max(3, Math.floor(H * 0.52));
      for (let y = 0; y < H; y++) {
        // Arched gate cutout in center
        if (gate && y < gateArchY) {
          const dGate = Math.abs(x - midX) / Math.max(1, gateHalf);
          if (y < gateArchY - 1 || dGate < 0.72) continue;
        }
        const isMerlon = x % 2 === 0 || post;
        for (let z = 0; z < D; z++) {
          const onRim = z === 0 || z === D - 1;
          if (y >= H - 2 && !onRim) continue; // Walkway recessed behind battlements
          if (y === H - 1 && !isMerlon) continue;
          const rnd = hash3(x, y, z, seed);
          const col =
            y === H - 2 && onRim && opts.addCaps
              ? opts.accentColor
              : rnd > 0.48
              ? opts.primaryColor
              : opts.secondaryColor;
          voxels[`${x},${y},${z}`] = col;
        }
      }
    } else if (opts.kind === 'hedge') {
      if (gate) continue;
      for (let y = 0; y < H; y++) {
        for (let z = 0; z < D; z++) {
          const rnd = hash3(x, y, z, seed);
          if (y === H - 1 && (z === 0 || z === D - 1) && rnd > 0.55) continue;
          const isFlower = opts.addCaps && y >= Math.floor(H * 0.4) && (z === 0 || z === D - 1 || y === H - 1) && rnd > 0.89;
          voxels[`${x},${y},${z}`] = isFlower
            ? opts.accentColor
            : rnd > 0.5
            ? opts.primaryColor
            : opts.secondaryColor;
        }
      }
    }
  }

  return voxels;
}

// ============================================================
// 3. Waterfalls, Rivers, Campfire & Smoke Plume Generator
// ============================================================

export const WATER_PRESETS: Record<
  WaterKind,
  { label: string; defaultSize: [number, number, number]; options: WaterGeneratorOptions }
> = {
  waterfall: {
    label: 'Waterfall',
    defaultSize: [14, 18, 12],
    options: {
      kind: 'waterfall',
      flowWidth: 0.65,
      foamAmount: 0.6,
      primaryColor: '#2d91db',
      secondaryColor: '#69c2ff',
      accentColor: '#eef7ff',
    },
  },
  river: {
    label: 'Winding River',
    defaultSize: [24, 3, 14],
    options: {
      kind: 'river',
      flowWidth: 0.45,
      foamAmount: 0.35,
      primaryColor: '#2687d1',
      secondaryColor: '#56b5f5',
      accentColor: '#d9d2b0',
    },
  },
  campfire: {
    label: 'Campfire',
    defaultSize: [11, 11, 11],
    options: {
      kind: 'campfire',
      flowWidth: 0.6,
      foamAmount: 0.55,
      primaryColor: '#ff6b1a',
      secondaryColor: '#ffd447',
      accentColor: '#6b472b',
    },
  },
  smoke: {
    label: 'Smoke Plume',
    defaultSize: [10, 18, 10],
    options: {
      kind: 'smoke',
      flowWidth: 0.55,
      foamAmount: 0.5,
      primaryColor: '#6b7280',
      secondaryColor: '#9ca3af',
      accentColor: '#e5e7eb',
    },
  },
};

export function generateWaterVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const opts: WaterGeneratorOptions = params.water || WATER_PRESETS.waterfall.options;
  const W = Math.max(4, Math.round(params.width));
  const H = Math.max(3, Math.round(params.height));
  const D = Math.max(4, Math.round(params.depth));
  const seed = params.seed || 42;
  const voxels: Record<string, string> = {};

  const cx = (W - 1) * 0.5;
  const cz = (D - 1) * 0.5;

  if (opts.kind === 'waterfall') {
    const streamHalf = Math.max(1, W * opts.flowWidth * 0.45);
    const lipZ = Math.floor(D * 0.36);

    // Top flat stream feeding edge
    for (let x = 0; x < W; x++) {
      if (Math.abs(x - cx) > streamHalf) continue;
      for (let z = 0; z <= lipZ; z++) {
        const rnd = hash3(x, H - 1, z, seed);
        const isFoam = z === lipZ && rnd < opts.foamAmount;
        voxels[`${x},${H - 1},${z}`] = isFoam ? opts.accentColor : rnd > 0.5 ? opts.primaryColor : opts.secondaryColor;
      }
    }

    // Falling vertical sheet with parabolic forward curve & frothy streaks
    for (let y = 1; y < H - 1; y++) {
      const fallT = 1 - y / (H - 1);
      const curZ = Math.min(D - 2, Math.round(lipZ + fallT * fallT * (D * 0.25)));
      for (let x = 0; x < W; x++) {
        if (Math.abs(x - cx) > streamHalf + (hash3(x, y, 0, seed) - 0.5) * 0.6) continue;
        const streak = hash3(x, Math.floor(y * 0.5), curZ, seed + 17);
        const isEdge = Math.abs(x - cx) >= streamHalf - 0.9;
        const isFoam = (isEdge || streak > 1 - opts.foamAmount * 0.55) && y < H - 2;
        voxels[`${x},${y},${curZ}`] = isFoam
          ? opts.accentColor
          : streak > 0.45
          ? opts.primaryColor
          : opts.secondaryColor;
        if (curZ + 1 < D - 1 && streak > 0.65) {
          voxels[`${x},${y},${curZ + 1}`] = opts.secondaryColor;
        }
      }
    }

    // Splash pool & billowing foam ring at bottom
    const poolY = 0;
    const impactZ = Math.min(D - 2, Math.round(lipZ + D * 0.25));
    for (let x = 0; x < W; x++) {
      for (let z = Math.max(0, lipZ - 1); z < D; z++) {
        const dist = Math.sqrt(((x - cx) / (streamHalf * 1.45)) ** 2 + ((z - impactZ) / (D * 0.42)) ** 2);
        if (dist > 1.0) continue;
        const rnd = hash3(x, 0, z, seed + 99);
        const foam = dist < 0.48 && rnd < opts.foamAmount * 1.1;
        voxels[`${x},${poolY},${z}`] = foam ? opts.accentColor : rnd > 0.4 ? opts.primaryColor : opts.secondaryColor;
        if (foam && rnd > 0.45 && H >= 4) {
          voxels[`${x},1,${z}`] = opts.accentColor;
        }
      }
    }
  } else if (opts.kind === 'river') {
    const halfW = Math.max(1.2, D * opts.flowWidth * 0.48);
    for (let x = 0; x < W; x++) {
      const meander = Math.sin((x / Math.max(1, W - 1)) * Math.PI * 2 + seed) * (D * 0.22);
      const bankCenter = cz + meander;
      for (let z = 0; z < D; z++) {
        const d = Math.abs(z - bankCenter);
        const rnd = hash3(x, 0, z, seed);
        if (d <= halfW) {
          const isEdgeFoam = d >= halfW - 1.1 && rnd < opts.foamAmount;
          voxels[`${x},0,${z}`] = isEdgeFoam
            ? '#eef7ff'
            : rnd > 0.5
            ? opts.primaryColor
            : opts.secondaryColor;
        } else if (d <= halfW + 1.8) {
          voxels[`${x},0,${z}`] = opts.accentColor;
          if (H >= 2 && rnd > 0.45) {
            voxels[`${x},1,${z}`] = shadeHex(opts.accentColor, 0.94);
          }
        }
      }
    }
  } else if (opts.kind === 'campfire') {
    // Stone ring around perimeter
    const ringR = Math.max(2.5, Math.min(W, D) * 0.42);
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const sx = Math.round(cx + Math.cos(ang) * ringR);
      const sz = Math.round(cz + Math.sin(ang) * ringR);
      voxels[`${sx},0,${sz}`] = a % 2 === 0 ? '#6e7582' : '#585f6b';
    }
    // Crossed wooden logs
    const logHalf = Math.max(2, Math.floor(ringR * 0.72));
    for (let i = -logHalf; i <= logHalf; i++) {
      voxels[`${Math.round(cx + i)},0,${Math.round(cz)}`] = opts.accentColor;
      voxels[`${Math.round(cx)},0,${Math.round(cz + i)}`] = opts.accentColor;
      if (Math.abs(i) <= logHalf - 1) {
        voxels[`${Math.round(cx + i)},1,${Math.round(cz + i * 0.6)}`] = shadeHex(opts.accentColor, 0.85);
      }
    }
    // Layered rising voxel flames
    const maxFlameR = Math.max(1.5, ringR * 0.55 * opts.flowWidth * 1.4);
    for (let y = 1; y < H; y++) {
      const t = (y - 1) / Math.max(1, H - 2);
      const r = maxFlameR * (1 - t * 0.88);
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          const dist = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2);
          const flicker = (hash3(x, y, z, seed) - 0.5) * opts.foamAmount * 1.1;
          if (dist <= r + flicker) {
            const isCore = dist < r * 0.5 && y < H * 0.65;
            voxels[`${x},${y},${z}`] = isCore ? opts.secondaryColor : opts.primaryColor;
          }
        }
      }
    }
  } else {
    // Rising stylized smoke plume
    const puffs = Math.max(4, Math.round(H * 0.5));
    for (let i = 0; i < puffs; i++) {
      const t = i / Math.max(1, puffs - 1);
      const py = 1 + t * (H - 3);
      const px = cx + Math.sin(t * Math.PI * 2 + seed) * (W * 0.16 * t);
      const pz = cz + Math.cos(t * Math.PI * 1.5 + seed) * (D * 0.14 * t);
      const r = Math.max(1.2, Math.min(W, D) * (0.2 + t * 0.28) * opts.flowWidth * 1.3);
      const col = t < 0.35 ? opts.primaryColor : t < 0.72 ? opts.secondaryColor : opts.accentColor;
      const r2 = r * r;
      for (let x = Math.floor(px - r); x <= Math.ceil(px + r); x++) {
        for (let y = Math.floor(py - r); y <= Math.ceil(py + r); y++) {
          for (let z = Math.floor(pz - r); z <= Math.ceil(pz + r); z++) {
            if ((x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2 <= r2) {
              voxels[`${x},${y},${z}`] = col;
            }
          }
        }
      }
    }
  }

  return voxels;
}

// ============================================================
// 4. Everyday Props Generator (Furniture, Crate, Lantern, Boat, Wheel)
// ============================================================

export const PROP_PRESETS: Record<
  PropKind,
  { label: string; defaultSize: [number, number, number]; options: PropGeneratorOptions }
> = {
  table: {
    label: 'Table',
    defaultSize: [12, 6, 8],
    options: { kind: 'table', primaryColor: '#9c6e44', secondaryColor: '#694726', accentColor: '#c9a675' },
  },
  chair: {
    label: 'Chair',
    defaultSize: [6, 9, 6],
    options: { kind: 'chair', primaryColor: '#8c6239', secondaryColor: '#5c3f28', accentColor: '#b53f4f' },
  },
  bed: {
    label: 'Bed',
    defaultSize: [10, 6, 14],
    options: { kind: 'bed', primaryColor: '#b83c4b', secondaryColor: '#f0f2f5', accentColor: '#7a5230' },
  },
  bookshelf: {
    label: 'Bookshelf',
    defaultSize: [10, 14, 5],
    options: { kind: 'bookshelf', primaryColor: '#785032', secondaryColor: '#523520', accentColor: '#d9534f' },
  },
  crate: {
    label: 'Crate',
    defaultSize: [8, 8, 8],
    options: { kind: 'crate', primaryColor: '#b3824c', secondaryColor: '#694726', accentColor: '#4e5561' },
  },
  lantern: {
    label: 'Streetlamp',
    defaultSize: [5, 16, 5],
    options: { kind: 'lantern', primaryColor: '#363c47', secondaryColor: '#ffda66', accentColor: '#555d6e' },
  },
  boat: {
    label: 'Rowboat',
    defaultSize: [10, 5, 20],
    options: { kind: 'boat', primaryColor: '#8c5e35', secondaryColor: '#5e3c20', accentColor: '#d4b483' },
  },
  wheel: {
    label: 'Wheel / Tire',
    defaultSize: [12, 12, 4],
    options: { kind: 'wheel', primaryColor: '#2d323b', secondaryColor: '#a6aeb8', accentColor: '#5e6673' },
  },
};

export function generatePropVoxels(params: ShapeGeneratorParams): Record<string, string> {
  const opts: PropGeneratorOptions = params.prop || PROP_PRESETS.table.options;
  const W = Math.max(4, Math.round(params.width));
  const H = Math.max(4, Math.round(params.height));
  const D = Math.max(4, Math.round(params.depth));
  const voxels: Record<string, string> = {};
  const setV = (x: number, y: number, z: number, c: string) => {
    voxels[`${Math.round(x)},${Math.round(y)},${Math.round(z)}`] = c;
  };

  const cx = (W - 1) * 0.5;
  const cz = (D - 1) * 0.5;

  switch (opts.kind) {
    case 'table': {
      // Tabletop
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          const isTrim = x === 0 || x === W - 1 || z === 0 || z === D - 1;
          setV(x, H - 1, z, isTrim ? opts.accentColor : opts.primaryColor);
        }
      }
      // Four legs inset 1 voxel
      const xs = W >= 5 ? [1, W - 2] : [0, W - 1];
      const zs = D >= 5 ? [1, D - 2] : [0, D - 1];
      for (const lx of xs) {
        for (const lz of zs) {
          for (let y = 0; y < H - 1; y++) {
            setV(lx, y, lz, opts.secondaryColor);
          }
        }
      }
      break;
    }

    case 'chair': {
      const seatY = Math.max(2, Math.floor(H * 0.45));
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          setV(x, seatY, z, opts.accentColor);
        }
      }
      for (const lx of [0, W - 1]) {
        for (const lz of [0, D - 1]) {
          for (let y = 0; y < seatY; y++) setV(lx, y, lz, opts.secondaryColor);
        }
      }
      // Backrest on -Z side
      for (let x = 0; x < W; x++) {
        for (let y = seatY + 1; y < H; y++) {
          const isRail = x === 0 || x === W - 1 || y === H - 1 || x % 2 === 0;
          if (isRail) setV(x, y, 0, opts.primaryColor);
        }
      }
      break;
    }

    case 'bed': {
      const legH = 1;
      const matY = 2;
      // Legs & frame
      for (let x = 0; x < W; x++) {
        for (let z = 0; z < D; z++) {
          setV(x, legH, z, opts.accentColor);
          if ((x === 0 || x === W - 1) && (z === 0 || z === D - 1)) {
            setV(x, 0, z, opts.accentColor);
          }
        }
      }
      // Headboard (-Z) & footboard (+Z)
      for (let x = 0; x < W; x++) {
        for (let y = 1; y < H; y++) setV(x, y, 0, opts.accentColor);
        for (let y = 1; y < Math.max(3, H - 2); y++) setV(x, y, D - 1, opts.accentColor);
      }
      // Mattress, blanket & pillow
      for (let x = 1; x < W - 1; x++) {
        for (let z = 1; z < D - 1; z++) {
          const isPillow = z <= Math.max(2, Math.floor(D * 0.28));
          const isSheet = z === Math.max(3, Math.floor(D * 0.34));
          setV(x, matY, z, isPillow ? opts.secondaryColor : opts.primaryColor);
          if (isPillow || !isSheet) {
            setV(x, matY + 1, z, isPillow ? opts.secondaryColor : opts.primaryColor);
          } else {
            setV(x, matY + 1, z, opts.secondaryColor);
          }
        }
      }
      break;
    }

    case 'bookshelf': {
      const bookPalette = [opts.accentColor, '#3b82f6', '#eab308', '#22c55e', '#a855f7', '#e9ecef'];
      for (let y = 0; y < H; y++) {
        const isShelf = y === 0 || y === H - 1 || y % 4 === 0;
        for (let x = 0; x < W; x++) {
          for (let z = 0; z < D; z++) {
            const isFrame = x === 0 || x === W - 1 || z === 0 || isShelf;
            if (isFrame) {
              setV(x, y, z, z === 0 ? opts.secondaryColor : opts.primaryColor);
            } else if (z < D - 1) {
              const rnd = hash3(x, Math.floor(y / 4), z, params.seed || 7);
              const bookH = (y % 4) <= (rnd > 0.7 ? 2 : 3);
              if (bookH && rnd > 0.1) {
                setV(x, y, z, bookPalette[Math.floor(rnd * bookPalette.length) % bookPalette.length]);
              }
            }
          }
        }
      }
      break;
    }

    case 'crate': {
      for (let x = 0; x < W; x++) {
        for (let y = 0; y < H; y++) {
          for (let z = 0; z < D; z++) {
            const bx = x === 0 || x === W - 1;
            const by = y === 0 || y === H - 1;
            const bz = z === 0 || z === D - 1;
            if (!bx && !by && !bz) continue;
            const isEdge = (bx && by) || (by && bz) || (bx && bz);
            const isCorner = bx && by && bz;
            const isDiag =
              (bx && Math.abs(y - z) <= 0) ||
              (bz && Math.abs(x - y) <= 0) ||
              (by && Math.abs(x - z) <= 0);
            const col = isCorner
              ? opts.accentColor
              : isEdge || isDiag
              ? opts.secondaryColor
              : opts.primaryColor;
            setV(x, y, z, col);
          }
        }
      }
      break;
    }

    case 'lantern': {
      const ix = Math.round(cx);
      const iz = Math.round(cz);
      // Base pedestal
      for (let x = ix - 1; x <= ix + 1; x++) {
        for (let z = iz - 1; z <= iz + 1; z++) {
          setV(x, 0, z, opts.accentColor);
        }
      }
      // Post
      const lanternBot = Math.max(3, H - 5);
      for (let y = 1; y < lanternBot; y++) {
        setV(ix, y, iz, opts.primaryColor);
      }
      // Glass glowing head + cap
      for (let x = ix - 1; x <= ix + 1; x++) {
        for (let z = iz - 1; z <= iz + 1; z++) {
          setV(x, lanternBot, z, opts.primaryColor);
          setV(x, H - 2, z, opts.primaryColor);
          for (let y = lanternBot + 1; y < H - 2; y++) {
            const corner = x !== ix && z !== iz;
            setV(x, y, z, corner ? opts.primaryColor : opts.secondaryColor);
          }
        }
      }
      setV(ix, H - 1, iz, opts.accentColor);
      break;
    }

    case 'boat': {
      const rx = Math.max(2, W * 0.5);
      const rz = Math.max(4, D * 0.5);
      for (let z = 0; z < D; z++) {
        const nz = (z - cz) / rz; // -1..1
        // Tapered pointed bow & stern
        const hullW = Math.max(0.8, Math.sqrt(Math.max(0, 1 - nz * nz * nz * nz)) * rx);
        for (let x = 0; x < W; x++) {
          const dx = Math.abs(x - cx);
          if (dx > hullW) continue;
          const isRim = dx >= hullW - 1.1 || z === 0 || z === D - 1;
          // Floor
          setV(x, 0, z, opts.secondaryColor);
          // Raised sides
          if (isRim) {
            for (let y = 1; y < H; y++) {
              setV(x, y, z, y === H - 1 ? opts.accentColor : opts.primaryColor);
            }
          }
          // Benches inside hull
          if (H >= 3 && (z === Math.floor(D * 0.35) || z === Math.floor(D * 0.65))) {
            setV(x, Math.min(H - 2, 2), z, opts.accentColor);
          }
        }
      }
      break;
    }

    case 'wheel': {
      const cy = (H - 1) * 0.5;
      const outerR = Math.min(W, H) * 0.5;
      const rimR = outerR * 0.64;
      const hubR = outerR * 0.25;
      for (let x = 0; x < W; x++) {
        for (let y = 0; y < H; y++) {
          const dx = x - cx;
          const dy = y - cy;
          const r = Math.sqrt(dx * dx + dy * dy);
          if (r > outerR) continue;
          const ang = Math.atan2(dy, dx);
          const isSpoke = Math.abs(Math.sin(ang * 2.5)) < 0.22;
          for (let z = 0; z < D; z++) {
            if (r >= rimR) {
              setV(x, y, z, opts.primaryColor);
            } else if (r <= hubR) {
              setV(x, y, z, opts.secondaryColor);
            } else if (isSpoke && z > 0 && z < D - 1) {
              setV(x, y, z, opts.accentColor);
            }
          }
        }
      }
      break;
    }
  }

  return voxels;
}
