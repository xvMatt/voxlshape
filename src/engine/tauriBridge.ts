import { ShapeGeneratorParams, VoxelModel } from '../types/voxel';
import { parseVoxelKey } from './voxelMath';

type TauriInvokeFn = <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

interface TauriGlobalWindow {
  __TAURI__?: {
    core?: {
      invoke?: TauriInvokeFn;
    };
  };
  __TAURI_INTERNALS__?: {
    invoke?: TauriInvokeFn;
  };
}

function getTauriInvoke(): TauriInvokeFn | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as TauriGlobalWindow;
  if (typeof w.__TAURI__?.core?.invoke === 'function') {
    return w.__TAURI__.core.invoke;
  }
  if (typeof w.__TAURI_INTERNALS__?.invoke === 'function') {
    return w.__TAURI_INTERNALS__.invoke;
  }
  return null;
}

/** True only when running inside the compiled voxlshape desktop .exe (Tauri v2). */
export function isTauriDesktop(): boolean {
  return getTauriInvoke() !== null;
}

function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const sub = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    let s = '';
    for (let j = 0; j < sub.length; j++) {
      s += String.fromCharCode(sub[j]);
    }
    parts.push(s);
  }
  return btoa(parts.join(''));
}

function inferFilterForFilename(filename: string): { filterName: string; extensions: string[] } {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.vox')) return { filterName: 'MagicaVoxel Model', extensions: ['vox'] };
  if (lower.endsWith('.zip')) return { filterName: 'ZIP Archive', extensions: ['zip'] };
  if (lower.endsWith('.obj')) return { filterName: 'Wavefront OBJ Mesh', extensions: ['obj'] };
  if (lower.endsWith('.png')) return { filterName: 'PNG Image', extensions: ['png'] };
  if (lower.endsWith('.json')) return { filterName: 'voxlshape Project', extensions: ['json'] };
  return { filterName: 'All Files', extensions: [] };
}

export async function saveBlobNative(
  blob: Blob,
  filename: string
): Promise<'saved' | 'cancelled' | 'unsupported'> {
  const invoke = getTauriInvoke();
  if (!invoke) return 'unsupported';
  try {
    const buffer = await blob.arrayBuffer();
    const dataBase64 = bytesToBase64(new Uint8Array(buffer));
    const { filterName, extensions } = inferFilterForFilename(filename);
    const res = await invoke<{ saved: boolean; path?: string | null }>('rust_save_binary_file', {
      defaultName: filename,
      filterName,
      extensions,
      dataBase64,
    });
    return res?.saved ? 'saved' : 'cancelled';
  } catch {
    return 'unsupported';
  }
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    r.toString(16).padStart(2, '0') +
    g.toString(16).padStart(2, '0') +
    b.toString(16).padStart(2, '0')
  );
}

/**
 * Generates a parametric shape using the multi-threaded Rust (`rayon`) core
 * when running inside the desktop `.exe`. Returns `null` on web or on error so
 * the TypeScript generator can run as a seamless fallback.
 */
export async function generateShapeInRust(
  params: ShapeGeneratorParams
): Promise<Record<string, string> | null> {
  const invoke = getTauriInvoke();
  if (!invoke) return null;
  try {
    const raw = await invoke<ArrayBuffer | Uint8Array | number[]>('rust_generate_shape', {
      params,
    });
    let bytes: Uint8Array;
    if (raw instanceof ArrayBuffer) {
      bytes = new Uint8Array(raw);
    } else if (raw instanceof Uint8Array) {
      bytes = raw;
    } else if (Array.isArray(raw)) {
      bytes = new Uint8Array(raw);
    } else {
      return null;
    }
    if (bytes.byteLength < 8) return null;

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const voxelCount = view.getUint32(0, true);
    const paletteLen = view.getUint32(4, true);

    const paletteOffset = 8;
    const voxelsOffset = paletteOffset + paletteLen * 4;
    if (bytes.byteLength < voxelsOffset + voxelCount * 16) return null;

    const palette: string[] = new Array(paletteLen);
    for (let i = 0; i < paletteLen; i++) {
      const off = paletteOffset + i * 4;
      palette[i] = rgbToHex(bytes[off], bytes[off + 1], bytes[off + 2]);
    }

    const voxels: Record<string, string> = {};
    for (let i = 0; i < voxelCount; i++) {
      const off = voxelsOffset + i * 16;
      const x = view.getInt32(off, true);
      const y = view.getInt32(off + 4, true);
      const z = view.getInt32(off + 8, true);
      const ci = view.getUint32(off + 12, true);
      voxels[`${x},${y},${z}`] = palette[ci] ?? params.color;
    }
    return voxels;
  } catch {
    return null;
  }
}

function hexToRgb24(hex: string): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const parsed = Number.parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed & 0xffffff : 0x4f86f7;
}

/**
 * Multi-threaded Rust parallel export of every visible shape into separate `.vox`
 * files packed into a `.zip` and saved via the native OS Save dialog.
 */
export async function exportSeparateVoxZipInRust(
  model: VoxelModel,
  defaultFilename: string
): Promise<'saved' | 'cancelled' | 'unsupported'> {
  const invoke = getTauriInvoke();
  if (!invoke) return 'unsupported';
  try {
    const shapesPayload: Array<{ name: string; voxels: Array<[number, number, number, number]> }> =
      [];
    for (const shape of model.shapes) {
      if (!shape.visible) continue;
      const entries = Object.entries(shape.voxels);
      if (entries.length === 0) continue;
      const list: Array<[number, number, number, number]> = new Array(entries.length);
      for (let i = 0; i < entries.length; i++) {
        const [x, y, z] = parseVoxelKey(entries[i][0]);
        list[i] = [x, y, z, hexToRgb24(entries[i][1])];
      }
      shapesPayload.push({ name: shape.name, voxels: list });
    }
    if (shapesPayload.length === 0) return 'cancelled';

    const res = await invoke<{ saved: boolean; path?: string | null }>(
      'rust_export_separate_vox_zip_to_disk',
      {
        defaultName: defaultFilename,
        shapes: shapesPayload,
      }
    );
    return res?.saved ? 'saved' : 'cancelled';
  } catch {
    return 'unsupported';
  }
}
