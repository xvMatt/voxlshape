import { getShapeBounds, parseVoxelKey, voxelKey } from './voxelMath';

export interface ScriptArgDef {
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

export interface VoxelScriptPreset {
  id: string;
  name: string;
  description: string;
  mode: 'per_voxel' | 'generate';
  args: ScriptArgDef[];
  code: string;
}

export const VOXEL_SCRIPT_PRESETS: VoxelScriptPreset[] = [
  {
    id: 'height_gradient',
    name: 'Height Gradient',
    description: 'Smoothly blend voxels vertically from bottom color to top highlight.',
    mode: 'per_voxel',
    args: [
      { name: 'mix', label: 'Blend Strength', min: 0.1, max: 1, step: 0.05, defaultValue: 0.85 },
      { name: 'steps', label: 'Quantize Steps', min: 0, max: 16, step: 1, defaultValue: 0 },
    ],
    code: `// Normalized height ny is 0 (bottom) .. 1 (top)
let t = args.steps > 1 ? Math.round(ny * args.steps) / args.steps : ny;
const target = mixHex('#243b55', '#f6d365', t);
set(x, y, z, mixHex(hex, target, args.mix));`,
  },
  {
    id: 'checker_patina',
    name: '3D Checkerboard',
    description: 'Apply an alternating architectural checker pattern.',
    mode: 'per_voxel',
    args: [
      { name: 'scale', label: 'Tile Size', min: 1, max: 8, step: 1, defaultValue: 2 },
      { name: 'contrast', label: 'Darken', min: 0.1, max: 0.6, step: 0.05, defaultValue: 0.25 },
    ],
    code: `const s = Math.max(1, Math.round(args.scale));
const odd = (Math.floor(x / s) + Math.floor(y / s) + Math.floor(z / s)) & 1;
if (odd) set(x, y, z, mixHex(hex, '#0f172a', args.contrast));`,
  },
  {
    id: 'noise_moss',
    name: 'Procedural Moss',
    description: 'Grow organic moss patches across upward-facing surfaces.',
    mode: 'per_voxel',
    args: [
      { name: 'threshold', label: 'Coverage', min: 0.2, max: 0.9, step: 0.05, defaultValue: 0.55 },
      { name: 'freq', label: 'Patch Freq', min: 0.08, max: 0.45, step: 0.02, defaultValue: 0.18 },
    ],
    code: `// Only expose top faces with open air above
if (!get(x, y + 1, z)) {
  const n = noise(x * args.freq, y * args.freq, z * args.freq);
  if (n > 1.0 - args.threshold) {
    set(x, y, z, mixHex('#3f6212', '#84cc16', n));
  }
}`,
  },
  {
    id: 'hollow_glow_core',
    name: 'Glass Shell + Glow Core',
    description: 'Turn outer surface voxels into frosted glass and inner layer into neon glow.',
    mode: 'per_voxel',
    args: [
      { name: 'density', label: 'Core Glow Chance', min: 0.1, max: 1, step: 0.05, defaultValue: 0.35 },
    ],
    code: `const exposed = !get(x+1,y,z) || !get(x-1,y,z) || !get(x,y+1,z) || !get(x,y-1,z) || !get(x,y,z+1) || !get(x,y,z-1);
if (exposed) {
  setMat(x, y, z, 'glass');
} else if (hash(x, y, z) < args.density) {
  set(x, y, z, '#38bdf8');
  setMat(x, y, z, 'neon_glow');
} else {
  erase(x, y, z);
}`,
  },
  {
    id: 'sphere_carve',
    name: 'Sphere Carve',
    description: 'Carve a spherical crater out of the center of the shape.',
    mode: 'per_voxel',
    args: [
      { name: 'radius', label: 'Radius Fraction', min: 0.1, max: 0.9, step: 0.05, defaultValue: 0.42 },
    ],
    code: `const dx = (nx - 0.5) * 2;
const dy = (ny - 0.5) * 2;
const dz = (nz - 0.5) * 2;
if (dx*dx + dy*dy + dz*dz < args.radius * args.radius * 4) {
  erase(x, y, z);
}`,
  },
  {
    id: 'wave_sculpt',
    name: 'Wave Ripples (Gen)',
    description: 'Generate a rippled voxel terrain slab across the shape bounds.',
    mode: 'generate',
    args: [
      { name: 'freq', label: 'Frequency', min: 0.1, max: 0.6, step: 0.02, defaultValue: 0.25 },
      { name: 'amp', label: 'Amplitude', min: 2, max: 12, step: 1, defaultValue: 6 },
    ],
    code: `// Runs once for the whole shape; loop x/z to generate geometry
const size = 28;
for (let ix = 0; ix < size; ix++) {
  for (let iz = 0; iz < size; iz++) {
    const wave = Math.sin(ix * args.freq) * Math.cos(iz * args.freq);
    const top = Math.max(1, Math.round(args.amp + wave * args.amp * 0.7));
    const col = mixHex('#1e3a8a', '#67e8f9', top / (args.amp * 1.8));
    for (let iy = 0; iy <= top; iy++) {
      set(ix, iy, iz, iy === top ? '#e0f2fe' : col);
    }
  }
}`,
  },
  {
    id: 'metal_trim',
    name: 'Edge Metal Trim',
    description: 'Automatically assign brushed metal material to outer exposed corner voxels.',
    mode: 'per_voxel',
    args: [
      { name: 'minOpen', label: 'Exposed Faces', min: 2, max: 5, step: 1, defaultValue: 3 },
    ],
    code: `let open = 0;
if (!get(x+1,y,z)) open++;
if (!get(x-1,y,z)) open++;
if (!get(x,y+1,z)) open++;
if (!get(x,y-1,z)) open++;
if (!get(x,y,z+1)) open++;
if (!get(x,y,z-1)) open++;
if (open >= args.minOpen) {
  setMat(x, y, z, 'chrome');
  set(x, y, z, mixHex(hex, '#cbd5e1', 0.45));
}`,
  },
];

function hash3(x: number, y: number, z: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);

  const c000 = hash3(xi, yi, zi);
  const c100 = hash3(xi + 1, yi, zi);
  const c010 = hash3(xi, yi + 1, zi);
  const c110 = hash3(xi + 1, yi + 1, zi);
  const c001 = hash3(xi, yi, zi + 1);
  const c101 = hash3(xi + 1, yi, zi + 1);
  const c011 = hash3(xi, yi + 1, zi + 1);
  const c111 = hash3(xi + 1, yi + 1, zi + 1);

  const x00 = c000 + (c100 - c000) * u;
  const x10 = c010 + (c110 - c010) * u;
  const x01 = c001 + (c101 - c001) * u;
  const x11 = c011 + (c111 - c011) * u;
  const y0 = x00 + (x10 - x00) * v;
  const y1 = x01 + (x11 - x01) * v;
  return y0 + (y1 - y0) * w;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length !== 6) return [180, 180, 180];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function mixHex(a: string, b: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * k, ag + (bg - ag) * k, ab + (bb - ab) * k);
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

export interface RunVoxelScriptResult {
  nextVoxels: Record<string, string>;
  nextVoxelMaterials?: Record<string, string>;
  changedCount: number;
  elapsedMs: number;
  error?: string;
}

const MAX_SCRIPT_OPS = 450_000;

export function runVoxelScript(
  code: string,
  mode: 'per_voxel' | 'generate',
  voxels: Record<string, string>,
  voxelMaterials: Record<string, string> | undefined,
  args: Record<string, number>,
  subsetKeys?: string[]
): RunVoxelScriptResult {
  const t0 = performance.now();
  const nextVoxels: Record<string, string> = mode === 'generate' ? {} : { ...voxels };
  const nextMats: Record<string, string> =
    mode === 'generate' ? {} : voxelMaterials ? { ...voxelMaterials } : {};

  let changedCount = 0;
  let ops = 0;

  const bounds = getShapeBounds(voxels);
  const w = Math.max(1, bounds.size[0]);
  const h = Math.max(1, bounds.size[1]);
  const d = Math.max(1, bounds.size[2]);
  const minX = bounds.min[0];
  const minY = bounds.min[1];
  const minZ = bounds.min[2];
  const maxX = bounds.max[0];
  const maxY = bounds.max[1];
  const maxZ = bounds.max[2];

  const get = (x: number, y: number, z: number): string | undefined =>
    voxels[voxelKey(Math.round(x), Math.round(y), Math.round(z))];

  const set = (x: number, y: number, z: number, hex: string) => {
    if (++ops > MAX_SCRIPT_OPS) throw new Error('Script op limit exceeded (450k ops)');
    const k = voxelKey(Math.round(x), Math.round(y), Math.round(z));
    if (nextVoxels[k] !== hex) {
      nextVoxels[k] = hex;
      changedCount++;
    }
  };

  const erase = (x: number, y: number, z: number) => {
    if (++ops > MAX_SCRIPT_OPS) throw new Error('Script op limit exceeded (450k ops)');
    const k = voxelKey(Math.round(x), Math.round(y), Math.round(z));
    if (k in nextVoxels) {
      delete nextVoxels[k];
      delete nextMats[k];
      changedCount++;
    }
  };

  const setMat = (x: number, y: number, z: number, matId: string | null) => {
    if (++ops > MAX_SCRIPT_OPS) throw new Error('Script op limit exceeded (450k ops)');
    const k = voxelKey(Math.round(x), Math.round(y), Math.round(z));
    if (!matId) {
      if (k in nextMats) {
        delete nextMats[k];
        changedCount++;
      }
    } else if (nextMats[k] !== matId) {
      nextMats[k] = matId;
      changedCount++;
    }
  };

  try {
    if (mode === 'generate') {
      const fn = new Function(
        'args',
        'w',
        'h',
        'd',
        'minX',
        'minY',
        'minZ',
        'maxX',
        'maxY',
        'maxZ',
        'get',
        'set',
        'erase',
        'setMat',
        'hash',
        'noise',
        'mixHex',
        'hslToHex',
        `"use strict";\n${code}`
      );
      fn(
        args,
        w,
        h,
        d,
        minX,
        minY,
        minZ,
        maxX,
        maxY,
        maxZ,
        get,
        set,
        erase,
        setMat,
        hash3,
        smoothNoise3,
        mixHex,
        hslToHex
      );
    } else {
      const fn = new Function(
        'x',
        'y',
        'z',
        'hex',
        'mat',
        'nx',
        'ny',
        'nz',
        'r',
        'g',
        'b',
        'args',
        'w',
        'h',
        'd',
        'minX',
        'minY',
        'minZ',
        'maxX',
        'maxY',
        'maxZ',
        'get',
        'set',
        'erase',
        'setMat',
        'hash',
        'noise',
        'mixHex',
        'hslToHex',
        `"use strict";\n${code}`
      );

      const keys = subsetKeys && subsetKeys.length > 0 ? subsetKeys : Object.keys(voxels);
      const invW = w > 1 ? 1 / (w - 1) : 0;
      const invH = h > 1 ? 1 / (h - 1) : 0;
      const invD = d > 1 ? 1 / (d - 1) : 0;

      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const hex = voxels[k];
        if (!hex) continue;
        const [x, y, z] = parseVoxelKey(k);
        const [r, g, b] = hexToRgb(hex);
        fn(
          x,
          y,
          z,
          hex,
          voxelMaterials?.[k] ?? null,
          (x - minX) * invW,
          (y - minY) * invH,
          (z - minZ) * invD,
          r,
          g,
          b,
          args,
          w,
          h,
          d,
          minX,
          minY,
          minZ,
          maxX,
          maxY,
          maxZ,
          get,
          set,
          erase,
          setMat,
          hash3,
          smoothNoise3,
          mixHex,
          hslToHex
        );
      }
    }

    const hasMats = Object.keys(nextMats).length > 0;
    return {
      nextVoxels,
      nextVoxelMaterials: hasMats ? nextMats : undefined,
      changedCount,
      elapsedMs: Math.round(performance.now() - t0),
    };
  } catch (err) {
    return {
      nextVoxels: voxels,
      nextVoxelMaterials: voxelMaterials,
      changedCount: 0,
      elapsedMs: Math.round(performance.now() - t0),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
