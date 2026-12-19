import { PaletteSwatch, VoxelShape } from '../types/voxel';
import { colorDistance01 } from './sculptGeometry';

export interface PaletteAuditEntry {
  swatch: PaletteSwatch;
  count: number;
  used: boolean;
}

export interface SceneColorUsage {
  hex: string;
  count: number;
}

export function auditPaletteUsage(
  palette: PaletteSwatch[],
  shapes: VoxelShape[]
): {
  swatchAudit: PaletteAuditEntry[];
  sceneColors: SceneColorUsage[];
  totalVoxels: number;
  unusedCount: number;
} {
  const counts = new Map<string, number>();
  let totalVoxels = 0;

  for (const s of shapes) {
    for (const c of Object.values(s.voxels)) {
      const hex = c.toLowerCase();
      counts.set(hex, (counts.get(hex) || 0) + 1);
      totalVoxels++;
    }
  }

  const swatchAudit: PaletteAuditEntry[] = palette.map((sw) => {
    const count = counts.get(sw.hex.toLowerCase()) || 0;
    return { swatch: sw, count, used: count > 0 };
  });

  const sceneColors: SceneColorUsage[] = Array.from(counts.entries())
    .map(([hex, count]) => ({ hex, count }))
    .sort((a, b) => b.count - a.count);

  const unusedCount = swatchAudit.filter((e) => !e.used).length;
  return { swatchAudit, sceneColors, totalVoxels, unusedCount };
}

export function mergeDuplicatePaletteSwatches(
  palette: PaletteSwatch[],
  threshold = 0.06
): { nextPalette: PaletteSwatch[]; removedCount: number } {
  const kept: PaletteSwatch[] = [];
  let removedCount = 0;
  for (const sw of palette) {
    const dup = kept.some((k) => colorDistance01(k.hex, sw.hex) <= threshold);
    if (dup && !sw.locked) {
      removedCount++;
    } else {
      kept.push(sw);
    }
  }
  return { nextPalette: kept, removedCount };
}

export function snapColorToPalette(hex: string, paletteHexes: string[]): string {
  if (paletteHexes.length === 0) return hex;
  let best = paletteHexes[0];
  let bestDist = Infinity;
  for (const p of paletteHexes) {
    const d = colorDistance01(hex, p);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

export function snapVoxelsToPalette(
  voxels: Record<string, string>,
  paletteHexes: string[]
): Record<string, string> {
  if (paletteHexes.length === 0) return voxels;
  const cache = new Map<string, string>();
  const next: Record<string, string> = {};
  for (const [k, c] of Object.entries(voxels)) {
    const key = c.toLowerCase();
    let mapped = cache.get(key);
    if (!mapped) {
      mapped = snapColorToPalette(key, paletteHexes);
      cache.set(key, mapped);
    }
    next[k] = mapped;
  }
  return next;
}
