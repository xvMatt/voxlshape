import {
  MaterialFinish,
  PaletteSwatch,
  ShapeGroup,
  Vec3,
  VoxelAnimationClip,
  VoxelMaterial,
  VoxelMaterialOverrides,
  VoxelModel,
  VoxelShape,
} from '../types/voxel';
import { getDescendantGroupIds } from './groupUtils';
import {
  getAllAvailableMaterials,
  sanitizeVoxelMaterial,
} from './voxelMaterials';
import {
  generateId,
  getShapeBounds,
  integerPivotForBounds,
  parseVoxelKey,
  voxelKey,
} from './voxelMath';

export const VXLS_MAGIC = [0x56, 0x58, 0x4c, 0x53] as const; // "VXLS"
export const VXLS_VERSION = 1;
export const VXLS_HEADER_BYTES = 16;
export const VXLS_BYTES_PER_VOXEL = 8; // i16 x, i16 y, i16 z, u16 paletteIndex
export const VXLS_FLAG_RAW = 0;
export const VXLS_FLAG_GZIP = 1;

export type VxlsPropValue = string | number | boolean;

export interface VxlsPaletteEntry {
  index: number;
  hex: string;
  r: number;
  g: number;
  b: number;
  a: number;
  /** Optional per-palette surface finish so one shape can mix finishes (e.g. matte + glow) */
  finish?: MaterialFinish;
}

export interface VxlsGroupEntry {
  id: string;
  name: string;
  parentId: string | null;
  pivot: Vec3;
  visible: boolean;
  locked: boolean;
  collapsed: boolean;
  tags: string[];
  props: Record<string, VxlsPropValue>;
}

export interface VxlsPayloadEntry {
  id: string;
  voxelCount: number;
  bounds: {
    min: Vec3;
    max: Vec3;
    size: Vec3;
  };
  byteOffset: number;
  byteLength: number;
  encoding: 'i16_xyz_u16_idx_v1';
  /** Optional sparse per-voxel material index stream (u16 per voxel: 0 = inherit shape finish, 1+ = manifest.materials[i-1]) */
  materialByteOffset?: number;
  materialByteLength?: number;
}

export interface VxlsShapeEntry {
  id: string;
  name: string;
  groupId: string | null;
  payloadId: string;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  pivot: Vec3;
  finish: MaterialFinish;
  materialOverrides?: VoxelMaterialOverrides;
  visible: boolean;
  locked: boolean;
  instanceOfId: string | null;
  tags: string[];
  props: Record<string, VxlsPropValue>;
}

export interface VxlsManifestV1 {
  format: 'vxls';
  version: 1;
  name: string;
  units: 'voxel';
  coordinateSystem: {
    up: 'Y';
    handedness: 'right';
  };
  palette: VxlsPaletteEntry[];
  /** Optional PBR material library referenced by per-voxel material streams */
  materials?: VoxelMaterial[];
  groups: VxlsGroupEntry[];
  payloads: VxlsPayloadEntry[];
  shapes: VxlsShapeEntry[];
  /** Optional keyframe & flipbook animation clips */
  animations?: VoxelAnimationClip[];
  warnings?: string[];
  createdAt: number;
  updatedAt: number;
}

export interface VxlsInspectStats {
  totalBytes: number;
  manifestBytes: number;
  payloadBytes: number;
  rawPayloadBytes: number;
  flags: number;
  compressed: boolean;
  groupCount: number;
  shapeCount: number;
  uniquePayloadCount: number;
  paletteCount: number;
  voxelCount: number;
  taggedCount: number;
  warnings: string[];
}

function normalizeHexAndAlpha(
  hex: string,
  explicitAlpha?: number
): { hex: string; alpha: number } {
  const clean = hex.trim().toLowerCase();
  let rgb = '#cccccc';
  let alpha = 255;

  if (/^#[0-9a-f]{8}$/.test(clean)) {
    rgb = clean.slice(0, 7);
    alpha = parseInt(clean.slice(7, 9), 16);
  } else if (/^[0-9a-f]{8}$/.test(clean)) {
    rgb = `#${clean.slice(0, 6)}`;
    alpha = parseInt(clean.slice(6, 8), 16);
  } else if (/^#[0-9a-f]{6}$/.test(clean)) {
    rgb = clean;
  } else if (/^[0-9a-f]{6}$/.test(clean)) {
    rgb = `#${clean}`;
  } else if (/^#[0-9a-f]{3}$/.test(clean)) {
    rgb = `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
  }

  if (explicitAlpha !== undefined && Number.isFinite(explicitAlpha)) {
    alpha = Math.max(0, Math.min(255, Math.round(explicitAlpha)));
  }

  return { hex: rgb, alpha };
}

function hexToRgb(hex: string): [number, number, number] {
  const { hex: h } = normalizeHexAndAlpha(hex);
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
}

function clampI16(n: number): { value: number; clamped: boolean } {
  const r = Math.round(n);
  if (r < -32768) return { value: -32768, clamped: true };
  if (r > 32767) return { value: 32767, clamped: true };
  return { value: r, clamped: false };
}

function sanitizeFinish(f: unknown): MaterialFinish {
  return f === 'satin' ||
    f === 'ceramic' ||
    f === 'metal' ||
    f === 'emissive' ||
    f === 'glass' ||
    f === 'custom'
    ? f
    : 'matte';
}

function sanitizeOptionalFinish(f: unknown): MaterialFinish | undefined {
  return f === 'matte' ||
    f === 'satin' ||
    f === 'ceramic' ||
    f === 'metal' ||
    f === 'emissive' ||
    f === 'glass' ||
    f === 'custom'
    ? f
    : undefined;
}

function sanitizeProps(raw: unknown): Record<string, VxlsPropValue> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, VxlsPropValue> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = k.trim();
    if (!key) continue;
    if (typeof v === 'string' || typeof v === 'boolean') {
      out[key] = v;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[key] = v;
    }
  }
  return out;
}

function sanitizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const t = item.trim();
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

function computeDefaultGroupPivot(
  group: ShapeGroup,
  allGroups: ShapeGroup[],
  allShapes: VoxelShape[]
): Vec3 {
  if (group.pivot) {
    return [
      Number.isFinite(group.pivot[0]) ? Math.round(group.pivot[0] * 100) / 100 : 0,
      Number.isFinite(group.pivot[1]) ? Math.round(group.pivot[1] * 100) / 100 : 0,
      Number.isFinite(group.pivot[2]) ? Math.round(group.pivot[2] * 100) / 100 : 0,
    ];
  }
  const desc = getDescendantGroupIds(allGroups, group.id);
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxZ = -Infinity;
  let found = false;

  for (const s of allShapes) {
    if (!s.groupId || !desc.has(s.groupId)) continue;
    const b = getShapeBounds(s.voxels);
    if (b.count === 0) continue;
    found = true;
    const ox = s.position[0] - s.pivot[0];
    const oy = s.position[1] - s.pivot[1];
    const oz = s.position[2] - s.pivot[2];
    minX = Math.min(minX, b.min[0] + ox);
    minY = Math.min(minY, b.min[1] + oy);
    minZ = Math.min(minZ, b.min[2] + oz);
    maxX = Math.max(maxX, b.max[0] + ox + 1);
    maxZ = Math.max(maxZ, b.max[2] + oz + 1);
  }

  if (!found) return [0, 0, 0];
  return [
    Math.round(((minX + maxX) / 2) * 10) / 10,
    Math.round(minY * 10) / 10,
    Math.round(((minZ + maxZ) / 2) * 10) / 10,
  ];
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

async function gzipCompress(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('gzip');
    const readPromise = new Response(cs.readable).arrayBuffer();
    const writer = cs.writable.getWriter();
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    const writePromise = (async () => {
      const CHUNK = 256 * 1024;
      for (let off = 0; off < copy.byteLength; off += CHUNK) {
        await writer.write(copy.subarray(off, Math.min(off + CHUNK, copy.byteLength)));
      }
      await writer.close();
    })();
    const [buf] = await Promise.all([readPromise, writePromise]);
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function gzipDecompress(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support gzip decompression (DecompressionStream).');
  }
  const ds = new DecompressionStream('gzip');
  const readPromise = new Response(ds.readable).arrayBuffer();
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const writePromise = (async () => {
    const CHUNK = 256 * 1024;
    for (let off = 0; off < copy.byteLength; off += CHUNK) {
      await writer.write(copy.subarray(off, Math.min(off + CHUNK, copy.byteLength)));
    }
    await writer.close();
  })();
  const [buf] = await Promise.all([readPromise, writePromise]);
  return new Uint8Array(buf);
}

function buildVxlsComponents(model: VoxelModel): {
  manifestBytes: Uint8Array;
  rawPayloadBytes: Uint8Array;
  warnings: string[];
} {
  const groups = model.groups ?? [];
  const palette: VxlsPaletteEntry[] = [];
  const paletteIndexByKey = new Map<string, number>();
  let paletteOverflowCount = 0;
  let clampedCoordsCount = 0;

  const getOrAddColor = (
    rawHex: string,
    explicitAlpha?: number,
    explicitFinish?: MaterialFinish
  ): number => {
    const { hex, alpha } = normalizeHexAndAlpha(rawHex, explicitAlpha);
    const key = `${hex}:${alpha}:${explicitFinish || ''}`;
    const existing = paletteIndexByKey.get(key);
    if (existing !== undefined) return existing;

    // Also allow lookup by hex alone when voxel colors don't specify alpha/finish
    if (explicitAlpha === undefined && !explicitFinish) {
      for (const entry of palette) {
        if (entry.hex === hex) return entry.index;
      }
    }

    if (palette.length >= 65535) {
      paletteOverflowCount++;
      return palette.length - 1;
    }
    const index = palette.length;
    const [r, g, b] = hexToRgb(hex);
    palette.push({
      index,
      hex,
      r,
      g,
      b,
      a: alpha,
      ...(explicitFinish ? { finish: explicitFinish } : {}),
    });
    paletteIndexByKey.set(key, index);
    return index;
  };

  // Seed with the model's authored palette first so palette indices, alpha & finish stay predictable
  for (const sw of model.palette) {
    getOrAddColor(sw.hex, sw.alpha, sw.finish);
  }

  // Collect referenced PBR materials only (keeps manifest tiny when unused!)
  const availableMats = getAllAvailableMaterials(model.materials);
  const availMatById = new Map(availableMats.map((m) => [m.id, m]));
  const usedMaterials: VoxelMaterial[] = [];
  const usedMatSlotById = new Map<string, number>();
  const getOrAddMaterialSlot = (matId: string | undefined): number => {
    if (!matId) return 0;
    const existing = usedMatSlotById.get(matId);
    if (existing !== undefined) return existing;
    const mat = availMatById.get(matId);
    if (!mat) return 0;
    const slot = usedMaterials.length + 1;
    usedMaterials.push(mat);
    usedMatSlotById.set(matId, slot);
    return slot;
  };

  // Deduplicate voxel payloads by instance family root id (or shape id)
  const payloads: VxlsPayloadEntry[] = [];
  const payloadChunks: Uint8Array[] = [];
  const payloadIdByFamily = new Map<string, string>();
  let runningOffset = 0;

  const shapeEntries: VxlsShapeEntry[] = [];
  for (const shape of model.shapes) {
    const familyKey = shape.instanceOfId || shape.id;
    let payloadId = payloadIdByFamily.get(familyKey);

    if (!payloadId) {
      payloadId = `pay_${payloads.length + 1}`;
      payloadIdByFamily.set(familyKey, payloadId);

      const keys = Object.keys(shape.voxels);
      const byteLength = keys.length * VXLS_BYTES_PER_VOXEL;
      const chunk = new Uint8Array(byteLength);
      const view = new DataView(chunk.buffer);

      let minX = Infinity,
        minY = Infinity,
        minZ = Infinity,
        maxX = -Infinity,
        maxY = -Infinity,
        maxZ = -Infinity;

      const hasShapeMats = Boolean(
        shape.voxelMaterials && Object.keys(shape.voxelMaterials).length > 0
      );
      let matChunk: Uint8Array | null = null;
      let matView: DataView | null = null;
      if (hasShapeMats) {
        matChunk = new Uint8Array(keys.length * 2);
        matView = new DataView(matChunk.buffer);
      }

      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const [vx, vy, vz] = parseVoxelKey(k);
        const cx = clampI16(vx);
        const cy = clampI16(vy);
        const cz = clampI16(vz);
        if (cx.clamped || cy.clamped || cz.clamped) clampedCoordsCount++;

        const pIdx = getOrAddColor(shape.voxels[k]);

        const off = i * VXLS_BYTES_PER_VOXEL;
        view.setInt16(off, cx.value, true);
        view.setInt16(off + 2, cy.value, true);
        view.setInt16(off + 4, cz.value, true);
        view.setUint16(off + 6, pIdx, true);

        if (matView && shape.voxelMaterials) {
          const mSlot = getOrAddMaterialSlot(shape.voxelMaterials[k]);
          matView.setUint16(i * 2, mSlot, true);
        }

        if (cx.value < minX) minX = cx.value;
        if (cy.value < minY) minY = cy.value;
        if (cz.value < minZ) minZ = cz.value;
        if (cx.value > maxX) maxX = cx.value;
        if (cy.value > maxY) maxY = cy.value;
        if (cz.value > maxZ) maxZ = cz.value;
      }

      const payloadEntry: VxlsPayloadEntry = {
        id: payloadId,
        voxelCount: keys.length,
        bounds:
          keys.length > 0
            ? {
                min: [minX, minY, minZ],
                max: [maxX, maxY, maxZ],
                size: [maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1],
              }
            : { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0] },
        byteOffset: runningOffset,
        byteLength,
        encoding: 'i16_xyz_u16_idx_v1',
      };
      payloadChunks.push(chunk);
      runningOffset += byteLength;

      if (matChunk) {
        payloadEntry.materialByteOffset = runningOffset;
        payloadEntry.materialByteLength = matChunk.byteLength;
        payloadChunks.push(matChunk);
        runningOffset += matChunk.byteLength;
      }

      payloads.push(payloadEntry);
    }

    shapeEntries.push({
      id: shape.id,
      name: shape.name,
      groupId: shape.groupId ?? null,
      payloadId,
      position: [
        Math.round(shape.position[0]),
        Math.round(shape.position[1]),
        Math.round(shape.position[2]),
      ],
      rotation: [shape.rotation[0], shape.rotation[1], shape.rotation[2]],
      scale: [shape.scale[0], shape.scale[1], shape.scale[2]],
      pivot: [Math.round(shape.pivot[0]), Math.round(shape.pivot[1]), Math.round(shape.pivot[2])],
      finish: sanitizeFinish(shape.finish),
      ...(shape.materialOverrides ? { materialOverrides: shape.materialOverrides } : {}),
      visible: shape.visible !== false,
      locked: Boolean(shape.locked),
      instanceOfId: shape.instanceOfId ?? null,
      tags: sanitizeTags(shape.tags),
      props: sanitizeProps(shape.props),
    });
  }

  const warnings: string[] = [];
  if (clampedCoordsCount > 0) {
    warnings.push(
      `${clampedCoordsCount.toLocaleString()} voxel(s) exceeded int16 range (±32,767) and were clamped.`
    );
  }
  if (paletteOverflowCount > 0) {
    warnings.push(
      `${paletteOverflowCount.toLocaleString()} color reference(s) exceeded the 65,535 palette limit and mapped to the last entry.`
    );
  }

  // Warn about duplicate names inside the same model so Godot users know to use path/id/tags
  const nameCounts = new Map<string, number>();
  for (const s of shapeEntries) {
    nameCounts.set(s.name, (nameCounts.get(s.name) || 0) + 1);
  }
  const dupShapeNames = Array.from(nameCounts.entries())
    .filter(([, c]) => c > 1)
    .map(([n]) => n);
  if (dupShapeNames.length > 0) {
    warnings.push(
      `Duplicate shape name(s) detected (${dupShapeNames.slice(0, 3).join(', ')}${
        dupShapeNames.length > 3 ? '…' : ''
      }). Use get_shape_by_path(), tags, or IDs in Godot.`
    );
  }

  const groupEntries: VxlsGroupEntry[] = groups.map((g) => ({
    id: g.id,
    name: g.name,
    parentId: g.parentId ?? null,
    pivot: computeDefaultGroupPivot(g, groups, model.shapes),
    visible: g.visible !== false,
    locked: Boolean(g.locked),
    collapsed: Boolean(g.collapsed),
    tags: sanitizeTags(g.tags),
    props: sanitizeProps(g.props),
  }));

  const manifest: VxlsManifestV1 = {
    format: 'vxls',
    version: 1,
    name: model.name || 'Untitled Model',
    units: 'voxel',
    coordinateSystem: { up: 'Y', handedness: 'right' },
    palette,
    ...(usedMaterials.length > 0 ? { materials: usedMaterials } : {}),
    groups: groupEntries,
    payloads,
    shapes: shapeEntries,
    ...(model.animations && model.animations.length > 0 ? { animations: model.animations } : {}),
    ...(warnings.length > 0 ? { warnings } : {}),
    createdAt: model.createdAt || Date.now(),
    updatedAt: Date.now(),
  };

  const manifestBytes = new TextEncoder().encode(JSON.stringify(manifest));
  const rawPayloadBytes = concatBytes(payloadChunks);
  return { manifestBytes, rawPayloadBytes, warnings };
}

function packVxlsBuffer(
  manifestBytes: Uint8Array,
  payloadBytes: Uint8Array,
  flags: number
): ArrayBuffer {
  const totalBytes = VXLS_HEADER_BYTES + manifestBytes.byteLength + payloadBytes.byteLength;
  const output = new Uint8Array(totalBytes);
  const headerView = new DataView(output.buffer);

  output[0] = VXLS_MAGIC[0];
  output[1] = VXLS_MAGIC[1];
  output[2] = VXLS_MAGIC[2];
  output[3] = VXLS_MAGIC[3];
  headerView.setUint32(4, VXLS_VERSION, true);
  headerView.setUint32(8, flags, true);
  headerView.setUint32(12, manifestBytes.byteLength, true);

  output.set(manifestBytes, VXLS_HEADER_BYTES);
  output.set(payloadBytes, VXLS_HEADER_BYTES + manifestBytes.byteLength);
  return output.buffer;
}

/**
 * Synchronous uncompressed `.vxls` v1 exporter (`flags = 0`).
 */
export function exportModelToVxls(model: VoxelModel): ArrayBuffer {
  const { manifestBytes, rawPayloadBytes } = buildVxlsComponents(model);
  return packVxlsBuffer(manifestBytes, rawPayloadBytes, VXLS_FLAG_RAW);
}

/**
 * Async `.vxls` v1 exporter supporting native gzip payload compression (`flags = 1`).
 * Header and manifest stay uncompressed so inspection works in O(1) without decompressing voxels.
 */
export async function exportModelToVxlsAsync(
  model: VoxelModel,
  options?: { compress?: boolean; onProgress?: (pct: number, label: string) => void }
): Promise<ArrayBuffer> {
  const report = options?.onProgress;
  report?.(15, 'Packing shapes & materials…');
  await new Promise((r) => setTimeout(r, 0));
  const { manifestBytes, rawPayloadBytes } = buildVxlsComponents(model);
  const wantCompress = options?.compress !== false;
  if (wantCompress && rawPayloadBytes.byteLength > 0) {
    report?.(55, 'Compressing payload…');
    await new Promise((r) => setTimeout(r, 0));
    const gz = await gzipCompress(rawPayloadBytes);
    if (gz && gz.byteLength < rawPayloadBytes.byteLength) {
      report?.(92, 'Finalizing .vxls…');
      return packVxlsBuffer(manifestBytes, gz, VXLS_FLAG_GZIP);
    }
  }
  report?.(92, 'Finalizing .vxls…');
  return packVxlsBuffer(manifestBytes, rawPayloadBytes, VXLS_FLAG_RAW);
}

export function isVxlsCompressed(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < VXLS_HEADER_BYTES) return false;
  const view = new DataView(buffer);
  return (view.getUint32(8, true) & VXLS_FLAG_GZIP) !== 0;
}

/**
 * Inspect a `.vxls` binary buffer (raw or gzip-compressed) without decoding every voxel.
 */
export function inspectVxlsBuffer(buffer: ArrayBuffer): VxlsInspectStats {
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength < VXLS_HEADER_BYTES) {
    throw new Error('Invalid .vxls file: file is too small.');
  }
  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== VXLS_MAGIC[i]) {
      throw new Error('Invalid .vxls file: missing VXLS magic header.');
    }
  }
  const view = new DataView(buffer);
  const version = view.getUint32(4, true);
  if (version !== 1) {
    throw new Error(`Unsupported .vxls version: ${version}.`);
  }
  const flags = view.getUint32(8, true);
  const manifestBytes = view.getUint32(12, true);
  if (VXLS_HEADER_BYTES + manifestBytes > bytes.byteLength) {
    throw new Error('Invalid .vxls file: truncated manifest.');
  }
  const manifestJson = new TextDecoder().decode(
    bytes.subarray(VXLS_HEADER_BYTES, VXLS_HEADER_BYTES + manifestBytes)
  );
  const manifest = JSON.parse(manifestJson) as VxlsManifestV1;
  const payloadBytes = bytes.byteLength - VXLS_HEADER_BYTES - manifestBytes;

  const payloadMap = new Map(manifest.payloads.map((p) => [p.id, p]));
  let voxelCount = 0;
  let rawPayloadBytes = 0;
  for (const p of manifest.payloads) {
    rawPayloadBytes += p.byteLength;
  }
  for (const s of manifest.shapes) {
    voxelCount += payloadMap.get(s.payloadId)?.voxelCount ?? 0;
  }
  const taggedCount =
    manifest.shapes.filter((s) => (s.tags?.length ?? 0) > 0 || Object.keys(s.props ?? {}).length > 0)
      .length +
    manifest.groups.filter((g) => (g.tags?.length ?? 0) > 0 || Object.keys(g.props ?? {}).length > 0)
      .length;

  return {
    totalBytes: bytes.byteLength,
    manifestBytes,
    payloadBytes,
    rawPayloadBytes,
    flags,
    compressed: (flags & VXLS_FLAG_GZIP) !== 0,
    groupCount: manifest.groups.length,
    shapeCount: manifest.shapes.length,
    uniquePayloadCount: manifest.payloads.length,
    paletteCount: manifest.palette.length,
    voxelCount,
    taggedCount,
    warnings: Array.isArray(manifest.warnings) ? manifest.warnings : [],
  };
}

function decodeManifestAndPayload(
  manifest: VxlsManifestV1,
  payloadBytes: Uint8Array
): VoxelModel {
  const payloadView = new DataView(
    payloadBytes.buffer,
    payloadBytes.byteOffset,
    payloadBytes.byteLength
  );

  const paletteHexes = manifest.palette.map((p) => normalizeHexAndAlpha(p.hex).hex);
  const palette: PaletteSwatch[] = manifest.palette.map((p) => {
    const { hex, alpha } = normalizeHexAndAlpha(p.hex, p.a);
    const fin = sanitizeOptionalFinish(p.finish);
    return {
      id: generateId('sw'),
      hex,
      locked: false,
      ...(alpha < 255 ? { alpha } : {}),
      ...(fin ? { finish: fin } : {}),
    };
  });

  const importedMaterials: VoxelMaterial[] = Array.isArray(manifest.materials)
    ? manifest.materials
        .map((m) => sanitizeVoxelMaterial(m))
        .filter((m): m is VoxelMaterial => m !== null)
    : [];

  // Decode each unique payload once (+ optional per-voxel material stream)
  const decodedPayloads = new Map<string, Record<string, string>>();
  const decodedPayloadMats = new Map<string, Record<string, string>>();
  for (const p of manifest.payloads) {
    const start = p.byteOffset;
    const end = start + p.byteLength;
    if (end > payloadBytes.byteLength) {
      throw new Error(`Invalid .vxls payload "${p.id}": out of bounds.`);
    }
    const voxels: Record<string, string> = {};
    const count = Math.floor(p.byteLength / VXLS_BYTES_PER_VOXEL);
    const hasMatStream =
      typeof p.materialByteOffset === 'number' &&
      typeof p.materialByteLength === 'number' &&
      p.materialByteOffset + p.materialByteLength <= payloadBytes.byteLength;
    const matMap: Record<string, string> = {};
    let hasAnyMat = false;

    for (let i = 0; i < count; i++) {
      const off = start + i * VXLS_BYTES_PER_VOXEL;
      const vx = payloadView.getInt16(off, true);
      const vy = payloadView.getInt16(off + 2, true);
      const vz = payloadView.getInt16(off + 4, true);
      const pIdx = payloadView.getUint16(off + 6, true);
      const k = voxelKey(vx, vy, vz);
      voxels[k] = paletteHexes[pIdx] || '#cccccc';

      if (hasMatStream) {
        const mOff = p.materialByteOffset! + i * 2;
        const mSlot = payloadView.getUint16(mOff, true);
        if (mSlot > 0 && mSlot - 1 < importedMaterials.length) {
          matMap[k] = importedMaterials[mSlot - 1].id;
          hasAnyMat = true;
        }
      }
    }
    decodedPayloads.set(p.id, voxels);
    if (hasAnyMat) {
      decodedPayloadMats.set(p.id, matMap);
    }
  }

  // Remap IDs cleanly to prevent collisions when importing into existing scenes
  const groupIdMap = new Map<string, string>();
  for (const g of manifest.groups || []) {
    groupIdMap.set(g.id, generateId('grp'));
  }
  const shapeIdMap = new Map<string, string>();
  for (const s of manifest.shapes) {
    shapeIdMap.set(s.id, generateId('shape'));
  }

  const groups: ShapeGroup[] = (manifest.groups || []).map((g) => ({
    id: groupIdMap.get(g.id)!,
    name: g.name || 'Group',
    parentId: g.parentId ? groupIdMap.get(g.parentId) : undefined,
    pivot:
      Array.isArray(g.pivot) && g.pivot.length === 3
        ? [g.pivot[0], g.pivot[1], g.pivot[2]]
        : undefined,
    collapsed: Boolean(g.collapsed),
    visible: g.visible !== false,
    locked: Boolean(g.locked),
    tags: sanitizeTags(g.tags),
    props: sanitizeProps(g.props),
  }));

  const shapes: VoxelShape[] = manifest.shapes.map((s) => {
    const rawVoxels = decodedPayloads.get(s.payloadId) || {};
    const voxels = { ...rawVoxels };
    const bounds = getShapeBounds(voxels);
    const pivot: Vec3 =
      Array.isArray(s.pivot) && s.pivot.length === 3
        ? [Math.round(s.pivot[0]), Math.round(s.pivot[1]), Math.round(s.pivot[2])]
        : integerPivotForBounds(bounds, 'bottom');

    const rotation: Vec3 =
      Array.isArray(s.rotation) && s.rotation.length === 3
        ? [Number(s.rotation[0]) || 0, Number(s.rotation[1]) || 0, Number(s.rotation[2]) || 0]
        : [0, 0, 0];
    const scale: Vec3 =
      Array.isArray(s.scale) && s.scale.length === 3
        ? [
            Number.isFinite(Number(s.scale[0])) && Number(s.scale[0]) !== 0 ? Number(s.scale[0]) : 1,
            Number.isFinite(Number(s.scale[1])) && Number(s.scale[1]) !== 0 ? Number(s.scale[1]) : 1,
            Number.isFinite(Number(s.scale[2])) && Number(s.scale[2]) !== 0 ? Number(s.scale[2]) : 1,
          ]
        : [1, 1, 1];

    const rawMats = decodedPayloadMats.get(s.payloadId);
    return {
      id: shapeIdMap.get(s.id)!,
      name: s.name || 'Shape',
      groupId: s.groupId ? groupIdMap.get(s.groupId) : undefined,
      visible: s.visible !== false,
      locked: Boolean(s.locked),
      position:
        Array.isArray(s.position) && s.position.length === 3
          ? [Math.round(s.position[0]), Math.round(s.position[1]), Math.round(s.position[2])]
          : [0, 0, 0],
      rotation,
      scale,
      pivot,
      finish: sanitizeFinish(s.finish),
      ...(s.materialOverrides ? { materialOverrides: s.materialOverrides } : {}),
      voxels,
      ...(rawMats ? { voxelMaterials: { ...rawMats } } : {}),
      instanceOfId: s.instanceOfId ? shapeIdMap.get(s.instanceOfId) : undefined,
      tags: sanitizeTags(s.tags),
      props: sanitizeProps(s.props),
    };
  });

  return {
    version: 1,
    id: generateId('model'),
    name: manifest.name || 'Imported VXLS Model',
    shapes,
    groups: groups.length > 0 ? groups : undefined,
    palette,
    ...(importedMaterials.length > 0 ? { materials: importedMaterials } : {}),
    ...(Array.isArray(manifest.animations) && manifest.animations.length > 0
      ? {
          animations: manifest.animations.map((clip) => ({
            ...clip,
            tracks: (clip.tracks || []).map((tr) => ({
              ...tr,
              targetId:
                tr.targetType === 'group'
                  ? groupIdMap.get(tr.targetId) || tr.targetId
                  : shapeIdMap.get(tr.targetId) || tr.targetId,
            })),
          })),
        }
      : {}),
    createdAt: manifest.createdAt || Date.now(),
    updatedAt: Date.now(),
  };
}

function readVxlsHeaderAndManifest(buffer: ArrayBuffer): {
  flags: number;
  manifest: VxlsManifestV1;
  payloadSlice: Uint8Array;
} {
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength < VXLS_HEADER_BYTES) {
    throw new Error('Invalid .vxls file: file is too small.');
  }
  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== VXLS_MAGIC[i]) {
      throw new Error('Invalid .vxls file: missing VXLS magic header.');
    }
  }
  const view = new DataView(buffer);
  const version = view.getUint32(4, true);
  if (version !== 1) {
    throw new Error(`Unsupported .vxls version (${version}). This editor supports v1.`);
  }
  const flags = view.getUint32(8, true);
  const manifestLen = view.getUint32(12, true);
  const payloadBase = VXLS_HEADER_BYTES + manifestLen;
  if (payloadBase > bytes.byteLength) {
    throw new Error('Invalid .vxls file: manifest length exceeds file size.');
  }
  const manifestText = new TextDecoder().decode(bytes.subarray(VXLS_HEADER_BYTES, payloadBase));
  const manifest = JSON.parse(manifestText) as VxlsManifestV1;
  if (
    manifest.format !== 'vxls' ||
    !Array.isArray(manifest.shapes) ||
    !Array.isArray(manifest.payloads)
  ) {
    throw new Error('Invalid .vxls manifest structure.');
  }
  return { flags, manifest, payloadSlice: bytes.subarray(payloadBase) };
}

/**
 * Synchronous parser for uncompressed `.vxls` v1 files (`flags = 0`).
 * Use `parseVxlsBufferAsync()` to read both raw and gzip-compressed (`flags = 1`) files.
 */
export function parseVxlsBuffer(buffer: ArrayBuffer): VoxelModel {
  const { flags, manifest, payloadSlice } = readVxlsHeaderAndManifest(buffer);
  if ((flags & VXLS_FLAG_GZIP) !== 0) {
    throw new Error('This .vxls file uses gzip compression (flags=1). Use parseVxlsBufferAsync().');
  }
  return decodeManifestAndPayload(manifest, payloadSlice);
}

/**
 * Async parser for both uncompressed (`flags = 0`) and gzip-compressed (`flags = 1`) `.vxls` v1 files.
 */
export async function parseVxlsBufferAsync(buffer: ArrayBuffer): Promise<VoxelModel> {
  const { flags, manifest, payloadSlice } = readVxlsHeaderAndManifest(buffer);
  const decodedPayload =
    (flags & VXLS_FLAG_GZIP) !== 0 ? await gzipDecompress(payloadSlice) : payloadSlice;
  return decodeManifestAndPayload(manifest, decodedPayload);
}

/**
 * Production-grade Godot 4 GDScript SDK for `.vxls` v1:
 * - Gzip decompression (flags = 1)
 * - Packed 64-bit integer voxel keys (fast & low RAM)
 * - Copy-on-Write shared voxel payloads across linked instances
 * - Greedy meshing per (axis, slice, normal, palette_idx, finish)
 * - Multi-surface per-palette finishes (mix matte, metal, glass, glow in one shape)
 * - Shader-based ImageTexture palette lookup (O(1) instant recoloring, zero mesh rebuilds)
 * - Unique hierarchical path lookups (groups_by_path / shapes_by_path)
 * - Full rotation/scale application
 * - Auto-rebuilding trimesh collision
 * - Debris physics with spin + floor bounce
 */
export function generateGodotLoaderScript(): string {
  return `# vxls_loader.gd — Godot 4 runtime loader & manipulation SDK for .vxls v1
# Generated by voxlshape. Drop this script anywhere in your Godot 4 project!
#
# Quick Start:
#   var model := VxlsModel.load_from_file("res://models/rover.vxls", 0.1)
#   add_child(model)
#   var turret := model.get_group_by_path("Body/Turret")
#   if turret: turret.rotate_y(0.5)
#   model.set_palette_color(0, Color.CYAN)   # Instant O(1) GPU palette swap!
#   model.build_trimesh_collision("Hull", true) # Auto-rebuilds after carving!
#   model.carve_sphere("Hull", Vector3i(4, 2, 4), 2.2)

@tool
class_name VxlsModel
extends Node3D

const MAGIC := "VXLS"
const FLAG_GZIP := 1
const BYTES_PER_VOXEL := 8
const PALETTE_TEX_WIDTH := 256

@export var voxel_scale: float = 0.1
@export var use_greedy_meshing: bool = true
@export var use_palette_shader: bool = true
@export var share_instance_voxels: bool = true
@export var debris_floor_y: float = 0.0
@export var debris_bounce: float = 0.42

var manifest: Dictionary = {}
var palette_colors: Array[Color] = []
var palette_finishes: Array[String] = []
var palette_image: Image = null
var palette_texture: ImageTexture = null
var materials_list: Array[Dictionary] = [] # manifest.materials entries
var materials_by_id: Dictionary = {}       # mat_id -> Dictionary

var groups_by_id: Dictionary = {}      # id -> Node3D
var groups_by_path: Dictionary = {}    # "Parent/Child" -> Node3D
var groups_by_name: Dictionary = {}    # name -> Node3D (last seen if duplicates)
var shapes_by_id: Dictionary = {}      # id -> MeshInstance3D
var shapes_by_path: Dictionary = {}    # "Group/Shape" -> MeshInstance3D
var shapes_by_name: Dictionary = {}    # name -> MeshInstance3D (last seen if duplicates)

var shape_voxels: Dictionary = {}          # shape_id -> Dictionary[int (packed coord), int (palette_idx)]
var shape_voxel_materials: Dictionary = {} # shape_id -> Dictionary[int (packed coord), int (1-based mat slot)]
var _shape_cow_owner: Dictionary = {}      # shape_id -> bool (true if uniquely owned / mutable)
var shape_meta: Dictionary = {}            # shape_id -> Dictionary (manifest entry)
var shape_colliders: Dictionary = {}       # shape_id -> StaticBody3D (auto-rebuilt on edit)
var _finish_materials: Dictionary = {}     # material_key -> Material

var _debris_batches: Array[Dictionary] = []

# Animation playback state
var _active_anim: Dictionary = {}
var _anim_time: float = 0.0
var _anim_playing: bool = false
var _anim_speed: float = 1.0

# ============================================================
# Coordinate Packing (signed 16-bit x,y,z -> 64-bit int key)
# ============================================================
static func _pack_coord(x: int, y: int, z: int) -> int:
\treturn (x & 0xFFFF) | ((y & 0xFFFF) << 16) | ((z & 0xFFFF) << 32)

static func _pack_vec3i(p: Vector3i) -> int:
\treturn (p.x & 0xFFFF) | ((p.y & 0xFFFF) << 16) | ((p.z & 0xFFFF) << 32)

static func _unpack_coord(k: int) -> Vector3i:
\tvar x := k & 0xFFFF
\tvar y := (k >> 16) & 0xFFFF
\tvar z := (k >> 32) & 0xFFFF
\tif x >= 0x8000: x -= 0x10000
\tif y >= 0x8000: y -= 0x10000
\tif z >= 0x8000: z -= 0x10000
\treturn Vector3i(x, y, z)

# ============================================================
# Loading (Raw flags=0 & Gzip flags=1)
# ============================================================
static func load_from_file(path: String, p_voxel_scale: float = 0.1, opts: Dictionary = {}) -> VxlsModel:
\tvar f := FileAccess.open(path, FileAccess.READ)
\tif f == null:
\t\tpush_error("VxlsModel: Could not open %s" % path)
\t\treturn null
\tvar bytes := f.get_buffer(f.get_length())
\tf.close()
\treturn load_from_bytes(bytes, p_voxel_scale, opts)

static func load_from_bytes(bytes: PackedByteArray, p_voxel_scale: float = 0.1, opts: Dictionary = {}) -> VxlsModel:
\tif bytes.size() < 16:
\t\tpush_error("VxlsModel: File too small")
\t\treturn null
\tvar magic := bytes.slice(0, 4).get_string_from_ascii()
\tif magic != MAGIC:
\t\tpush_error("VxlsModel: Bad magic '%s' (expected VXLS)" % magic)
\t\treturn null

\tvar sp := StreamPeerBuffer.new()
\tsp.data_array = bytes
\tsp.big_endian = false
\tsp.seek(4)
\tvar version := sp.get_u32()
\tvar flags := sp.get_u32()
\tvar manifest_len := sp.get_u32()
\tif version != 1:
\t\tpush_error("VxlsModel: Unsupported version %d" % version)
\t\treturn null
\tif 16 + manifest_len > bytes.size():
\t\tpush_error("VxlsModel: Truncated manifest")
\t\treturn null

\tvar manifest_str := bytes.slice(16, 16 + manifest_len).get_string_from_utf8()
\tvar parsed = JSON.parse_string(manifest_str)
\tif typeof(parsed) != TYPE_DICTIONARY:
\t\tpush_error("VxlsModel: Invalid manifest JSON")
\t\treturn null

\tvar payload_bytes := bytes.slice(16 + manifest_len)
\tif (flags & FLAG_GZIP) != 0:
\t\tvar expected_raw := 0
\t\tfor pay in parsed.get("payloads", []):
\t\t\tvar end_off := int(pay.get("byteOffset", 0)) + int(pay.get("byteLength", 0))
\t\t\tif end_off > expected_raw:
\t\t\t\texpected_raw = end_off
\t\tif expected_raw > 0:
\t\t\tpayload_bytes = payload_bytes.decompress(expected_raw, FileAccess.COMPRESSION_GZIP)
\t\telse:
\t\t\tpayload_bytes = payload_bytes.decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)
\t\tif payload_bytes.is_empty() and expected_raw > 0:
\t\t\tpush_error("VxlsModel: Failed to decompress gzip payload")
\t\t\treturn null

\tvar payload_sp := StreamPeerBuffer.new()
\tpayload_sp.data_array = payload_bytes
\tpayload_sp.big_endian = false

\tvar model := VxlsModel.new()
\tmodel.manifest = parsed
\tmodel.voxel_scale = p_voxel_scale
\tmodel.use_greedy_meshing = bool(opts.get("greedy", true))
\tmodel.use_palette_shader = bool(opts.get("palette_shader", true))
\tmodel.share_instance_voxels = bool(opts.get("share_instances", true))
\tmodel.name = str(parsed.get("name", "VxlsModel"))
\tmodel._build_from_manifest(payload_sp)
\treturn model

func _build_from_manifest(sp: StreamPeerBuffer) -> void:
\t# 1. Decode Palette (RGB + Alpha + optional per-entry finish)
\tpalette_colors.clear()
\tpalette_finishes.clear()
\tfor p in manifest.get("palette", []):
\t\tpalette_colors.append(Color.from_rgba8(int(p.r), int(p.g), int(p.b), int(p.get("a", 255))))
\t\tpalette_finishes.append(str(p.get("finish", "")))
\t_rebuild_palette_texture()
\t_finish_materials.clear()

\t# 1b. Decode PBR Materials Library (optional per-voxel glass, metal, roughness, clearcoat, IOR, emission)
\tmaterials_list.clear()
\tmaterials_by_id.clear()
\tfor m in manifest.get("materials", []):
\t\tif typeof(m) == TYPE_DICTIONARY:
\t\t\tmaterials_list.append(m)
\t\t\tmaterials_by_id[str(m.get("id", ""))] = m

\t# 2. Decode Unique Binary Voxel Payloads into fast packed-int Dictionaries (+ optional material slots)
\tvar decoded_payloads: Dictionary = {}
\tvar decoded_payload_mats: Dictionary = {}
\tfor pay in manifest.get("payloads", []):
\t\tvar pid := str(pay.id)
\t\tvar offset := int(pay.byteOffset)
\t\tvar count := int(pay.voxelCount)
\t\tvar has_mats: bool = pay.has("materialByteOffset") and pay.has("materialByteLength")
\t\tvar mat_offset := int(pay.get("materialByteOffset", 0))
\t\tvar mat_map: Dictionary = {}
\t\tvar coords_order: Array[int] = []
\t\tsp.seek(offset)
\t\tvar vox_map: Dictionary = {}
\t\tfor _i in range(count):
\t\t\tvar vx := sp.get_16()
\t\t\tvar vy := sp.get_16()
\t\t\tvar vz := sp.get_16()
\t\t\tvar p_idx := sp.get_u16()
\t\t\tvar pk := _pack_coord(vx, vy, vz)
\t\t\tvox_map[pk] = p_idx
\t\t\tif has_mats:
\t\t\t\tcoords_order.append(pk)
\t\tif has_mats:
\t\t\tsp.seek(mat_offset)
\t\t\tfor i in range(coords_order.size()):
\t\t\t\tvar m_slot := sp.get_u16()
\t\t\t\tif m_slot > 0:
\t\t\t\t\tmat_map[coords_order[i]] = m_slot
\t\t\tif not mat_map.is_empty():
\t\t\t\tdecoded_payload_mats[pid] = mat_map
\t\tdecoded_payloads[pid] = vox_map

\t# 3. Create Group Node3D entries & store world pivots
\tvar group_world_pivots: Dictionary = {}
\tvar raw_groups: Array = manifest.get("groups", [])
\tvar raw_group_map: Dictionary = {}
\tfor g in raw_groups:
\t\tvar gid := str(g.id)
\t\traw_group_map[gid] = g
\t\tvar node := Node3D.new()
\t\tnode.name = str(g.name)
\t\tnode.visible = bool(g.get("visible", true))
\t\tnode.set_meta("vxls_kind", "group")
\t\tnode.set_meta("vxls_id", gid)
\t\tnode.set_meta("vxls_tags", g.get("tags", []))
\t\tnode.set_meta("vxls_props", g.get("props", {}))
\t\tvar piv: Array = g.get("pivot", [0, 0, 0])
\t\tgroup_world_pivots[gid] = Vector3(float(piv[0]), float(piv[1]), float(piv[2]))
\t\tgroups_by_id[gid] = node
\t\tgroups_by_name[str(g.name)] = node

\t# Parent groups hierarchically & register unique paths
\tvar group_paths: Dictionary = {}
\tfor g in raw_groups:
\t\tvar gid := str(g.id)
\t\tvar parent_id = g.get("parentId", null)
\t\tvar node: Node3D = groups_by_id[gid]
\t\tvar my_piv: Vector3 = group_world_pivots[gid]
\t\tif parent_id != null and groups_by_id.has(str(parent_id)):
\t\t\tvar p_id := str(parent_id)
\t\t\tvar p_node: Node3D = groups_by_id[p_id]
\t\t\tvar p_piv: Vector3 = group_world_pivots[p_id]
\t\t\tnode.position = (my_piv - p_piv) * voxel_scale
\t\t\tp_node.add_child(node)
\t\telse:
\t\t\tnode.position = my_piv * voxel_scale
\t\t\tadd_child(node)

\tfor g in raw_groups:
\t\tvar gid := str(g.id)
\t\tvar parts: Array[String] = []
\t\tvar cur = g
\t\tvar guard := 0
\t\twhile cur != null and guard < 64:
\t\t\tparts.push_front(str(cur.name))
\t\t\tvar pid = cur.get("parentId", null)
\t\t\tcur = raw_group_map.get(str(pid), null) if pid != null else null
\t\t\tguard += 1
\t\tvar full_path := "/".join(parts)
\t\tgroup_paths[gid] = full_path
\t\tgroups_by_path[full_path] = groups_by_id[gid]

\t# 4. Create Shape MeshInstance3D nodes (with Copy-on-Write shared payloads)
\tvar payload_claimed: Dictionary = {}
\tfor s in manifest.get("shapes", []):
\t\tvar sid := str(s.id)
\t\tvar pid := str(s.payloadId)
\t\tvar base_vox: Dictionary = decoded_payloads.get(pid, {})
\t\tif share_instance_voxels:
\t\t\tshape_voxels[sid] = base_vox
\t\t\tshape_voxel_materials[sid] = decoded_payload_mats.get(pid, {})
\t\t\t_shape_cow_owner[sid] = false
\t\telse:
\t\t\tif not payload_claimed.has(pid):
\t\t\t\tpayload_claimed[pid] = true
\t\t\t\tshape_voxels[sid] = base_vox
\t\t\t\tshape_voxel_materials[sid] = decoded_payload_mats.get(pid, {})
\t\t\telse:
\t\t\t\tshape_voxels[sid] = base_vox.duplicate()
\t\t\t\tshape_voxel_materials[sid] = (decoded_payload_mats.get(pid, {}) as Dictionary).duplicate()
\t\t\t_shape_cow_owner[sid] = true
\t\tshape_meta[sid] = s

\t\tvar mi := MeshInstance3D.new()
\t\tmi.name = str(s.name)
\t\tmi.visible = bool(s.get("visible", true))
\t\tmi.set_meta("vxls_kind", "shape")
\t\tmi.set_meta("vxls_id", sid)
\t\tmi.set_meta("vxls_tags", s.get("tags", []))
\t\tmi.set_meta("vxls_props", s.get("props", {}))

\t\tvar pos_arr: Array = s.get("position", [0, 0, 0])
\t\tvar world_pos := Vector3(float(pos_arr[0]), float(pos_arr[1]), float(pos_arr[2]))
\t\tvar rot_arr: Array = s.get("rotation", [0, 0, 0])
\t\tmi.rotation = Vector3(float(rot_arr[0]), float(rot_arr[1]), float(rot_arr[2]))
\t\tvar scl_arr: Array = s.get("scale", [1, 1, 1])
\t\tmi.scale = Vector3(float(scl_arr[0]), float(scl_arr[1]), float(scl_arr[2]))

\t\tvar gid = s.get("groupId", null)
\t\tvar shape_path := str(s.name)
\t\tif gid != null and groups_by_id.has(str(gid)):
\t\t\tvar g_id := str(gid)
\t\t\tvar g_piv: Vector3 = group_world_pivots[g_id]
\t\t\tmi.position = (world_pos - g_piv) * voxel_scale
\t\t\t(groups_by_id[g_id] as Node3D).add_child(mi)
\t\t\tshape_path = "%s/%s" % [group_paths.get(g_id, ""), str(s.name)]
\t\telse:
\t\t\tmi.position = world_pos * voxel_scale
\t\t\tadd_child(mi)

\t\tshapes_by_id[sid] = mi
\t\tshapes_by_path[shape_path] = mi
\t\tshapes_by_name[str(s.name)] = mi
\t\trebuild_shape_mesh(sid)

# ============================================================
# Copy-on-Write Helper (protects shared linked instances)
# ============================================================
func _ensure_mutable_voxels(sid: String) -> Dictionary:
\tif not bool(_shape_cow_owner.get(sid, false)):
\t\tshape_voxels[sid] = (shape_voxels[sid] as Dictionary).duplicate()
\t\t_shape_cow_owner[sid] = true
\treturn shape_voxels[sid]

# ============================================================
# Query API (ID, Unique Path, Name, Multi-Match, Tags, Props)
# ============================================================
func get_group(key: String) -> Node3D:
\tif groups_by_id.has(key): return groups_by_id[key]
\tif groups_by_path.has(key): return groups_by_path[key]
\treturn groups_by_name.get(key, null)

func get_group_by_path(path: String) -> Node3D:
\treturn groups_by_path.get(path, null)

func find_groups(target_name: String) -> Array[Node3D]:
\tvar out: Array[Node3D] = []
\tfor g in groups_by_id.values():
\t\tif g.name == target_name: out.append(g)
\treturn out

func get_shape(key: String) -> MeshInstance3D:
\tif shapes_by_id.has(key): return shapes_by_id[key]
\tif shapes_by_path.has(key): return shapes_by_path[key]
\treturn shapes_by_name.get(key, null)

func get_shape_by_path(path: String) -> MeshInstance3D:
\treturn shapes_by_path.get(path, null)

func find_shapes(target_name: String) -> Array[MeshInstance3D]:
\tvar out: Array[MeshInstance3D] = []
\tfor s in shapes_by_id.values():
\t\tif s.name == target_name: out.append(s)
\treturn out

func _resolve_shape_id(key: String) -> String:
\tif shapes_by_id.has(key): return key
\tvar mi := get_shape(key)
\tif mi != null: return str(mi.get_meta("vxls_id", ""))
\treturn ""

func find_by_tag(tag: String) -> Array[Node3D]:
\tvar out: Array[Node3D] = []
\tfor g in groups_by_id.values():
\t\tif tag in (g.get_meta("vxls_tags", []) as Array): out.append(g)
\tfor s in shapes_by_id.values():
\t\tif tag in (s.get_meta("vxls_tags", []) as Array): out.append(s)
\treturn out

static func get_prop(node: Node3D, key: String, default_val = null):
\tvar props: Dictionary = node.get_meta("vxls_props", {})
\treturn props.get(key, default_val)

# ============================================================
# Palette Texture Shader (Instant O(1) Recoloring!) & Finishes
# ============================================================
func _rebuild_palette_texture() -> void:
\tvar count := maxi(1, palette_colors.size())
\tvar h := int(ceil(float(count) / float(PALETTE_TEX_WIDTH)))
\tpalette_image = Image.create(PALETTE_TEX_WIDTH, h, false, Image.FORMAT_RGBA8)
\tfor i in range(palette_colors.size()):
\t\tvar x := i % PALETTE_TEX_WIDTH
\t\tvar y := i / PALETTE_TEX_WIDTH
\t\tpalette_image.set_pixel(x, y, palette_colors[i])
\tif palette_texture == null:
\t\tpalette_texture = ImageTexture.create_from_image(palette_image)
\telse:
\t\tpalette_texture.set_image(palette_image)

func _palette_uv(index: int) -> Vector2:
\tvar idx := clampi(index, 0, maxi(0, palette_colors.size() - 1))
\tvar h := maxi(1, palette_image.get_height())
\tvar px := float(idx % PALETTE_TEX_WIDTH) + 0.5
\tvar py := float(idx / PALETTE_TEX_WIDTH) + 0.5
\treturn Vector2(px / float(PALETTE_TEX_WIDTH), py / float(h))

func set_palette_color(index: int, color: Color, force_rebuild: bool = false) -> void:
\tif index < 0 or index >= palette_colors.size():
\t\treturn
\tpalette_colors[index] = color
\tif use_palette_shader and palette_image != null and not force_rebuild:
\t\tvar x := index % PALETTE_TEX_WIDTH
\t\tvar y := index / PALETTE_TEX_WIDTH
\t\tpalette_image.set_pixel(x, y, color)
\t\tpalette_texture.update(palette_image)
\telse:
\t\tfor sid in shapes_by_id.keys():
\t\t\trebuild_shape_mesh(sid)

func set_shape_finish(key: String, finish: String) -> void:
\tvar sid := _resolve_shape_id(key)
\tif sid == "": return
\tshape_meta[sid]["finish"] = finish
\trebuild_shape_mesh(sid)

func _finish_defaults(finish: String) -> Dictionary:
\tmatch finish:
\t\t"satin":
\t\t\treturn {"roughness": 0.45, "metalness": 0.12, "opacity": 1.0, "emissionStrength": 0.0, "clearcoat": 0.0, "ior": 1.48}
\t\t"ceramic":
\t\t\treturn {"roughness": 0.2, "metalness": 0.06, "opacity": 1.0, "emissionStrength": 0.0, "clearcoat": 0.85, "ior": 1.52}
\t\t"metal":
\t\t\treturn {"roughness": 0.26, "metalness": 0.88, "opacity": 1.0, "emissionStrength": 0.0, "clearcoat": 0.0, "ior": 1.5}
\t\t"emissive":
\t\t\treturn {"roughness": 0.38, "metalness": 0.0, "opacity": 1.0, "emissionStrength": 1.4, "clearcoat": 0.0, "ior": 1.5}
\t\t"glass":
\t\t\treturn {"roughness": 0.08, "metalness": 0.05, "opacity": 0.42, "emissionStrength": 0.0, "clearcoat": 0.9, "ior": 1.5}
\t\t_:
\t\t\treturn {"roughness": 0.82, "metalness": 0.03, "opacity": 1.0, "emissionStrength": 0.0, "clearcoat": 0.0, "ior": 1.45}

func _resolve_material_spec(mat_key: String) -> Dictionary:
\tif mat_key.begins_with("mat:"):
\t\tvar slot := int(mat_key.substr(4))
\t\tif slot > 0 and slot - 1 < materials_list.size():
\t\t\treturn materials_list[slot - 1]
\tif mat_key.begins_with("shape:"):
\t\tvar sid := mat_key.substr(6)
\t\tvar sm: Dictionary = shape_meta.get(sid, {})
\t\tvar base := _finish_defaults(str(sm.get("finish", "matte")))
\t\tvar ov: Dictionary = sm.get("materialOverrides", {})
\t\tif typeof(ov) == TYPE_DICTIONARY:
\t\t\tfor k in ov.keys():
\t\t\t\tbase[k] = ov[k]
\t\treturn base
\treturn _finish_defaults(mat_key)

func _is_spec_transparent(spec: Dictionary) -> bool:
\treturn float(spec.get("opacity", 1.0)) < 0.99 or str(spec.get("finish", "")) == "glass"

func _get_finish_material(mat_key: String) -> Material:
\tif _finish_materials.has(mat_key):
\t\treturn _finish_materials[mat_key]
\tvar spec := _resolve_material_spec(mat_key)
\tvar rough := clampf(float(spec.get("roughness", 0.82)), 0.0, 1.0)
\tvar metal := clampf(float(spec.get("metalness", 0.03)), 0.0, 1.0)
\tvar opacity := clampf(float(spec.get("opacity", 1.0)), 0.05, 1.0)
\tvar emission := maxf(0.0, float(spec.get("emissionStrength", 0.0)))
\tvar clearcoat := clampf(float(spec.get("clearcoat", 0.0)), 0.0, 1.0)
\tvar is_glass := opacity < 0.99 or str(spec.get("finish", "")) == "glass"
\tvar is_emissive := emission > 0.02 or str(spec.get("finish", "")) == "emissive"

\tvar mat: Material
\tif use_palette_shader and palette_texture != null:
\t\tvar shader := Shader.new()
\t\tvar render_mode := "blend_mix, depth_draw_opaque, cull_back"
\t\tvar extra := "ROUGHNESS = %.3f; METALLIC = %.3f;" % [rough, metal]
\t\tif clearcoat > 0.01:
\t\t\textra += " CLEARCOAT = %.3f; CLEARCOAT_ROUGHNESS = %.3f;" % [clearcoat, maxf(0.03, rough * 0.45)]
\t\tif is_emissive:
\t\t\trender_mode = "blend_mix, depth_draw_opaque, cull_back"
\t\t\textra += " EMISSION = col.rgb * %.3f;" % maxf(0.2, emission)
\t\tif is_glass:
\t\t\trender_mode = "blend_mix, depth_draw_never, cull_back"
\t\t\textra += " ALPHA = min(col.a, %.3f);" % minf(0.96, opacity)
\t\tshader.code = """shader_type spatial;
render_mode %s;
uniform sampler2D palette_tex : filter_nearest, repeat_disable, source_color;
void fragment() {
\tvec4 col = texture(palette_tex, UV);
\tALBEDO = col.rgb;
\tALPHA = col.a;
\t%s
}""" % [render_mode, extra]
\t\tvar sm := ShaderMaterial.new()
\t\tsm.shader = shader
\t\tsm.set_shader_parameter("palette_tex", palette_texture)
\t\tmat = sm
\telse:
\t\tvar std := StandardMaterial3D.new()
\t\tstd.vertex_color_use_as_albedo = true
\t\tstd.roughness = rough
\t\tstd.metallic = metal
\t\tif clearcoat > 0.01:
\t\t\tstd.clearcoat_enabled = true
\t\t\tstd.clearcoat = clearcoat
\t\t\tstd.clearcoat_roughness = maxf(0.03, rough * 0.45)
\t\tif is_emissive:
\t\t\tstd.emission_enabled = true
\t\t\tstd.emission = Color.WHITE
\t\t\tstd.emission_energy_multiplier = maxf(0.2, emission)
\t\tif is_glass:
\t\t\tstd.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
\t\t\tstd.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
\t\t\tstd.albedo_color = Color(1, 1, 1, minf(0.96, opacity))
\t\tmat = std
\t_finish_materials[mat_key] = mat
\treturn mat

func set_voxel_material(key: String, pos: Vector3i, material_id: String, rebuild: bool = true) -> void:
\tvar sid := _resolve_shape_id(key)
\tif sid == "": return
\tif not shape_voxel_materials.has(sid):
\t\tshape_voxel_materials[sid] = {}
\tvar mm: Dictionary = shape_voxel_materials[sid]
\tvar pk := _pack_vec3i(pos)
\tif material_id == "":
\t\tmm.erase(pk)
\telse:
\t\tfor i in range(materials_list.size()):
\t\t\tif str(materials_list[i].get("id", "")) == material_id:
\t\t\t\tmm[pk] = i + 1
\t\t\t\tbreak
\tif rebuild:
\t\trebuild_shape_mesh(sid)

func get_voxel_material(key: String, pos: Vector3i) -> String:
\tvar sid := _resolve_shape_id(key)
\tif sid == "": return ""
\tvar mm: Dictionary = shape_voxel_materials.get(sid, {})
\tvar slot := int(mm.get(_pack_vec3i(pos), 0))
\tif slot > 0 and slot - 1 < materials_list.size():
\t\treturn str(materials_list[slot - 1].get("id", ""))
\treturn str(shape_meta[sid].get("finish", "matte"))

func set_material_param(material_id: String, param: String, value) -> void:
\tif not materials_by_id.has(material_id): return
\tmaterials_by_id[material_id][param] = value
\t_finish_materials.clear()
\tfor sid in shapes_by_id.keys():
\t\trebuild_shape_mesh(sid)

# ============================================================
# Runtime Voxel Manipulation (Copy-on-Write + Auto-Collider)
# ============================================================
func get_voxel(key: String, pos: Vector3i) -> int:
\tvar sid := _resolve_shape_id(key)
\tif sid == "": return -1
\treturn int((shape_voxels[sid] as Dictionary).get(_pack_vec3i(pos), -1))

func set_voxel(key: String, pos: Vector3i, palette_index: int, rebuild: bool = true) -> void:
\tvar sid := _resolve_shape_id(key)
\tif sid == "": return
\tvar vox := _ensure_mutable_voxels(sid)
\tvox[_pack_vec3i(pos)] = palette_index
\tif rebuild:
\t\trebuild_shape_mesh(sid)

func erase_voxel(key: String, pos: Vector3i, rebuild: bool = true) -> void:
\tvar sid := _resolve_shape_id(key)
\tif sid == "": return
\tvar vox := _ensure_mutable_voxels(sid)
\tvox.erase(_pack_vec3i(pos))
\tif rebuild:
\t\trebuild_shape_mesh(sid)

func carve_sphere(key: String, center: Vector3i, radius: float, spawn_debris: bool = true) -> Array[Dictionary]:
\tvar sid := _resolve_shape_id(key)
\tvar removed: Array[Dictionary] = []
\tif sid == "": return removed
\tvar vox := _ensure_mutable_voxels(sid)
\tvar r2 := radius * radius
\tvar to_remove: Array[int] = []
\tfor packed in vox.keys():
\t\tvar p := _unpack_coord(int(packed))
\t\tif Vector3(p - center).length_squared() <= r2:
\t\t\tto_remove.append(int(packed))
\tvar mi: MeshInstance3D = shapes_by_id[sid]
\tvar piv_arr: Array = shape_meta[sid].get("pivot", [0, 0, 0])
\tvar piv := Vector3(float(piv_arr[0]), float(piv_arr[1]), float(piv_arr[2]))
\tfor packed in to_remove:
\t\tvar p := _unpack_coord(packed)
\t\tvar c_idx := int(vox[packed])
\t\tvar col := palette_colors[c_idx] if c_idx >= 0 and c_idx < palette_colors.size() else Color.WHITE
\t\tvar world_p := mi.global_transform * ((Vector3(p) - piv) * voxel_scale)
\t\tremoved.append({"coord": p, "world_pos": world_p, "color": col})
\t\tvox.erase(packed)
\tif to_remove.size() > 0:
\t\trebuild_shape_mesh(sid)
\t\tif spawn_debris:
\t\t\tvar origin := mi.global_transform * ((Vector3(center) - piv) * voxel_scale)
\t\t\tspawn_voxel_debris(removed, origin, 4.5, 1.8)
\treturn removed

# ============================================================
# Procedural Voxel Animation & Bouncing/Spinning Debris
# ============================================================
func explode_shape(key: String, origin_world: Vector3 = Vector3.ZERO, force: float = 6.0, lifetime: float = 2.4) -> void:
\tvar sid := _resolve_shape_id(key)
\tif sid == "": return
\tvar vox: Dictionary = shape_voxels[sid]
\tvar mi: MeshInstance3D = shapes_by_id[sid]
\tvar piv_arr: Array = shape_meta[sid].get("pivot", [0, 0, 0])
\tvar piv := Vector3(float(piv_arr[0]), float(piv_arr[1]), float(piv_arr[2]))
\tvar particles: Array[Dictionary] = []
\tfor packed in vox.keys():
\t\tvar p := _unpack_coord(int(packed))
\t\tvar c_idx := int(vox[packed])
\t\tvar col := palette_colors[c_idx] if c_idx >= 0 and c_idx < palette_colors.size() else Color.WHITE
\t\tparticles.append({
\t\t\t"world_pos": mi.global_transform * ((Vector3(p) - piv) * voxel_scale),
\t\t\t"color": col,
\t\t})
\tmi.visible = false
\tif shape_colliders.has(sid):
\t\t(shape_colliders[sid] as StaticBody3D).process_mode = Node.PROCESS_MODE_DISABLED
\tvar blast := origin_world if origin_world != Vector3.ZERO else mi.global_position
\tspawn_voxel_debris(particles, blast, force, lifetime)

func spawn_voxel_debris(particles: Array[Dictionary], blast_origin: Vector3, force: float = 5.0, lifetime: float = 2.2) -> void:
\tif particles.is_empty(): return
\tvar mm := MultiMesh.new()
\tmm.transform_format = MultiMesh.TRANSFORM_3D
\tmm.use_colors = true
\tvar box := BoxMesh.new()
\tbox.size = Vector3.ONE * voxel_scale
\tmm.mesh = box
\tmm.instance_count = particles.size()

\tvar mmi := MultiMeshInstance3D.new()
\tvar mat := StandardMaterial3D.new()
\tmat.vertex_color_use_as_albedo = true
\tmmi.material_override = mat
\tmmi.multimesh = mm
\tget_tree().current_scene.add_child(mmi)

\tvar positions := PackedVector3Array()
\tvar velocities := PackedVector3Array()
\tvar rot_angles := PackedVector3Array()
\tvar ang_vels := PackedVector3Array()
\tfor i in range(particles.size()):
\t\tvar wp: Vector3 = particles[i].world_pos
\t\tvar dir := (wp - blast_origin)
\t\tif dir.length_squared() < 0.001:
\t\t\tdir = Vector3(randf_range(-1, 1), randf_range(0.2, 1.5), randf_range(-1, 1))
\t\tdir = dir.normalized()
\t\tpositions.append(wp)
\t\tvelocities.append(dir * randf_range(force * 0.45, force * 1.2) + Vector3.UP * randf_range(1.2, 3.2))
\t\trot_angles.append(Vector3(randf() * TAU, randf() * TAU, randf() * TAU))
\t\tang_vels.append(Vector3(randf_range(-8, 8), randf_range(-8, 8), randf_range(-8, 8)))
\t\tmm.set_instance_transform(i, Transform3D(Basis.IDENTITY, wp))
\t\tmm.set_instance_color(i, particles[i].color)

\t_debris_batches.append({
\t\t"node": mmi,
\t\t"mm": mm,
\t\t"positions": positions,
\t\t"velocities": velocities,
\t\t"rot_angles": rot_angles,
\t\t"ang_vels": ang_vels,
\t\t"age": 0.0,
\t\t"lifetime": lifetime,
\t})

func create_animatable_multimesh(key: String) -> MultiMeshInstance3D:
\tvar sid := _resolve_shape_id(key)
\tif sid == "": return null
\tvar vox: Dictionary = shape_voxels[sid]
\tvar piv_arr: Array = shape_meta[sid].get("pivot", [0, 0, 0])
\tvar piv := Vector3(float(piv_arr[0]), float(piv_arr[1]), float(piv_arr[2]))
\tvar mm := MultiMesh.new()
\tmm.transform_format = MultiMesh.TRANSFORM_3D
\tmm.use_colors = true
\tvar box := BoxMesh.new()
\tbox.size = Vector3.ONE * voxel_scale
\tmm.mesh = box
\tmm.instance_count = vox.size()
\tvar idx := 0
\tfor packed in vox.keys():
\t\tvar p := _unpack_coord(int(packed))
\t\tvar c_idx := int(vox[packed])
\t\tvar col := palette_colors[c_idx] if c_idx >= 0 and c_idx < palette_colors.size() else Color.WHITE
\t\tmm.set_instance_transform(idx, Transform3D(Basis.IDENTITY, (Vector3(p) - piv) * voxel_scale))
\t\tmm.set_instance_color(idx, col)
\t\tidx += 1
\tvar mmi := MultiMeshInstance3D.new()
\tvar mat := StandardMaterial3D.new()
\tmat.vertex_color_use_as_albedo = true
\tmmi.multimesh = mm
\tmmi.material_override = mat
\treturn mmi

func _process(delta: float) -> void:
\tif Engine.is_editor_hint() or _debris_batches.is_empty():
\t\treturn
\tvar gravity := Vector3(0.0, -14.0, 0.0)
\tvar half_vox := voxel_scale * 0.5
\tvar i := _debris_batches.size() - 1
\twhile i >= 0:
\t\tvar b := _debris_batches[i]
\t\tb.age += delta
\t\tif b.age >= b.lifetime:
\t\t\t(b.node as Node).queue_free()
\t\t\t_debris_batches.remove_at(i)
\t\telse:
\t\t\tvar mm: MultiMesh = b.mm
\t\t\tvar positions: PackedVector3Array = b.positions
\t\t\tvar velocities: PackedVector3Array = b.velocities
\t\t\tvar rot_angles: PackedVector3Array = b.rot_angles
\t\t\tvar ang_vels: PackedVector3Array = b.ang_vels
\t\t\tvar s := clampf(1.0 - maxf(0.0, (b.age - b.lifetime * 0.55) / (b.lifetime * 0.45)), 0.0, 1.0)
\t\t\tfor j in range(positions.size()):
\t\t\t\tvelocities[j] += gravity * delta
\t\t\t\tpositions[j] += velocities[j] * delta
\t\t\t\tif positions[j].y < debris_floor_y + half_vox:
\t\t\t\t\tpositions[j].y = debris_floor_y + half_vox
\t\t\t\t\tvelocities[j].y = -velocities[j].y * debris_bounce
\t\t\t\t\tvelocities[j].x *= 0.78
\t\t\t\t\tvelocities[j].z *= 0.78
\t\t\t\t\tang_vels[j] *= 0.75
\t\t\t\trot_angles[j] += ang_vels[j] * delta
\t\t\t\tvar basis := Basis.from_euler(rot_angles[j]).scaled(Vector3.ONE * s)
\t\t\t\tmm.set_instance_transform(j, Transform3D(basis, positions[j]))
\t\ti -= 1

# ============================================================
# Multi-Surface Face-Culled / Greedy ArrayMesh Builder
# ============================================================
func _resolve_voxel_mat_key(shape_id: String, packed: int, c_idx: int, shape_finish: String, has_shape_ov: bool) -> String:
\tvar mm: Dictionary = shape_voxel_materials.get(shape_id, {})
\tvar m_slot := int(mm.get(packed, 0))
\tif m_slot > 0 and m_slot - 1 < materials_list.size():
\t\treturn "mat:%d" % m_slot
\tif c_idx >= 0 and c_idx < palette_finishes.size():
\t\tvar pf: String = palette_finishes[c_idx]
\t\tif pf != "":
\t\t\treturn pf
\tif has_shape_ov:
\t\treturn "shape:%s" % shape_id
\treturn shape_finish

func rebuild_shape_mesh(shape_id: String) -> void:
\tvar mi: MeshInstance3D = shapes_by_id.get(shape_id, null)
\tif mi == null: return
\tvar vox: Dictionary = shape_voxels.get(shape_id, {})
\tvar shape_finish := str(shape_meta[shape_id].get("finish", "matte"))
\tvar has_shape_ov: bool = shape_meta[shape_id].has("materialOverrides")
\tvar piv_arr: Array = shape_meta[shape_id].get("pivot", [0, 0, 0])
\tvar piv := Vector3(float(piv_arr[0]), float(piv_arr[1]), float(piv_arr[2]))

\tvar tools: Dictionary = {} # mat_key -> SurfaceTool

\tif use_greedy_meshing and not vox.is_empty():
\t\tvar faces := [
\t\t\t{"a": 0, "s": 1,  "u": 2, "v": 1, "fn": Vector3.RIGHT},
\t\t\t{"a": 0, "s": -1, "u": 2, "v": 1, "fn": Vector3.LEFT},
\t\t\t{"a": 1, "s": 1,  "u": 0, "v": 2, "fn": Vector3.UP},
\t\t\t{"a": 1, "s": -1, "u": 0, "v": 2, "fn": Vector3.DOWN},
\t\t\t{"a": 2, "s": 1,  "u": 0, "v": 1, "fn": Vector3.BACK},
\t\t\t{"a": 2, "s": -1, "u": 0, "v": 1, "fn": Vector3.FORWARD},
\t\t]
\t\tvar slices: Dictionary = {}
\t\tfor packed in vox.keys():
\t\t\tvar pk := int(packed)
\t\t\tvar p := _unpack_coord(pk)
\t\t\tvar c_idx := int(vox[packed])
\t\t\tvar mk := _resolve_voxel_mat_key(shape_id, pk, c_idx, shape_finish, has_shape_ov)
\t\t\tvar my_trans := _is_spec_transparent(_resolve_material_spec(mk))
\t\t\tfor fi in range(6):
\t\t\t\tvar f: Dictionary = faces[fi]
\t\t\t\tvar n := Vector3i.ZERO
\t\t\t\tn[f.a] = f.s
\t\t\t\tvar npk := _pack_vec3i(p + n)
\t\t\t\tif vox.has(npk):
\t\t\t\t\tvar nmk := _resolve_voxel_mat_key(shape_id, npk, int(vox[npk]), shape_finish, has_shape_ov)
\t\t\t\t\tvar n_trans := _is_spec_transparent(_resolve_material_spec(nmk))
\t\t\t\t\tif not n_trans or (my_trans and nmk == mk):
\t\t\t\t\t\tcontinue
\t\t\t\tvar key := "%d:%d" % [fi, p[f.a]]
\t\t\t\tif not slices.has(key): slices[key] = {}
\t\t\t\tslices[key][Vector2i(p[f.u], p[f.v])] = {"c": c_idx, "m": mk}

\t\tfor skey in slices.keys():
\t\t\tvar parts: PackedStringArray = str(skey).split(":")
\t\t\tvar fi := int(parts[0])
\t\t\tvar d := int(parts[1])
\t\t\tvar f: Dictionary = faces[fi]
\t\t\tvar grid: Dictionary = slices[skey]
\t\t\tvar visited: Dictionary = {}
\t\t\tvar fn: Vector3 = f.fn
\t\t\tvar a_idx: int = f.a
\t\t\tvar u_idx: int = f.u
\t\t\tvar v_idx: int = f.v
\t\t\tvar sgn: int = f.s

\t\t\tfor cell in grid.keys():
\t\t\t\tif visited.has(cell): continue
\t\t\t\tvar entry: Dictionary = grid[cell]
\t\t\t\tvar c_idx: int = entry.c
\t\t\t\tvar mk: String = entry.m
\t\t\t\tvar w := 1
\t\t\t\twhile true:
\t\t\t\t\tvar tpos := Vector2i(cell.x + w, cell.y)
\t\t\t\t\tif visited.has(tpos) or not grid.has(tpos): break
\t\t\t\t\tvar te: Dictionary = grid[tpos]
\t\t\t\t\tif te.c != c_idx or te.m != mk: break
\t\t\t\t\tw += 1
\t\t\t\tvar h := 1
\t\t\t\tvar ok := true
\t\t\t\twhile ok:
\t\t\t\t\tfor dx in range(w):
\t\t\t\t\t\tvar tpos := Vector2i(cell.x + dx, cell.y + h)
\t\t\t\t\t\tif visited.has(tpos) or not grid.has(tpos):
\t\t\t\t\t\t\tok = false
\t\t\t\t\t\t\tbreak
\t\t\t\t\t\tvar te: Dictionary = grid[tpos]
\t\t\t\t\t\tif te.c != c_idx or te.m != mk:
\t\t\t\t\t\t\tok = false
\t\t\t\t\t\t\tbreak
\t\t\t\t\tif ok: h += 1
\t\t\t\tfor dx in range(w):
\t\t\t\t\tfor dy in range(h):
\t\t\t\t\t\tvisited[Vector2i(cell.x + dx, cell.y + dy)] = true

\t\t\t\tif not tools.has(mk):
\t\t\t\t\tvar nst := SurfaceTool.new()
\t\t\t\t\tnst.begin(Mesh.PRIMITIVE_TRIANGLES)
\t\t\t\t\ttools[mk] = nst
\t\t\t\tvar st: SurfaceTool = tools[mk]
\t\t\t\tvar plane := float(d + (1 if sgn > 0 else 0))
\t\t\t\tvar v0 := Vector3.ZERO; v0[a_idx] = plane; v0[u_idx] = float(cell.x);     v0[v_idx] = float(cell.y)
\t\t\t\tvar v1 := Vector3.ZERO; v1[a_idx] = plane; v1[u_idx] = float(cell.x + w); v1[v_idx] = float(cell.y)
\t\t\t\tvar v2 := Vector3.ZERO; v2[a_idx] = plane; v2[u_idx] = float(cell.x + w); v2[v_idx] = float(cell.y + h)
\t\t\t\tvar v3 := Vector3.ZERO; v3[a_idx] = plane; v3[u_idx] = float(cell.x);     v3[v_idx] = float(cell.y + h)
\t\t\t\tv0 = (v0 - piv) * voxel_scale
\t\t\t\tv1 = (v1 - piv) * voxel_scale
\t\t\t\tv2 = (v2 - piv) * voxel_scale
\t\t\t\tv3 = (v3 - piv) * voxel_scale

\t\t\t\tvar tri_n := (v2 - v0).cross(v1 - v0)
\t\t\t\tvar col := palette_colors[c_idx] if c_idx >= 0 and c_idx < palette_colors.size() else Color.WHITE
\t\t\t\tvar uv := _palette_uv(c_idx)
\t\t\t\tst.set_normal(fn)
\t\t\t\tst.set_color(col)
\t\t\t\tst.set_uv(uv)
\t\t\t\tif tri_n.dot(fn) >= 0.0:
\t\t\t\t\tst.add_vertex(v0); st.add_vertex(v2); st.add_vertex(v1)
\t\t\t\t\tst.add_vertex(v0); st.add_vertex(v3); st.add_vertex(v2)
\t\t\t\telse:
\t\t\t\t\tst.add_vertex(v0); st.add_vertex(v1); st.add_vertex(v2)
\t\t\t\t\tst.add_vertex(v0); st.add_vertex(v2); st.add_vertex(v3)
\telse:
\t\tvar dirs: Array[Dictionary] = [
\t\t\t{"n": Vector3i(1, 0, 0),  "fn": Vector3.RIGHT,   "v": [Vector3(1,0,0), Vector3(1,1,0), Vector3(1,1,1), Vector3(1,0,1)]},
\t\t\t{"n": Vector3i(-1, 0, 0), "fn": Vector3.LEFT,    "v": [Vector3(0,0,1), Vector3(0,1,1), Vector3(0,1,0), Vector3(0,0,0)]},
\t\t\t{"n": Vector3i(0, 1, 0),  "fn": Vector3.UP,      "v": [Vector3(0,1,1), Vector3(1,1,1), Vector3(1,1,0), Vector3(0,1,0)]},
\t\t\t{"n": Vector3i(0, -1, 0), "fn": Vector3.DOWN,    "v": [Vector3(0,0,0), Vector3(1,0,0), Vector3(1,0,1), Vector3(0,0,1)]},
\t\t\t{"n": Vector3i(0, 0, 1),  "fn": Vector3.BACK,    "v": [Vector3(0,0,1), Vector3(1,0,1), Vector3(1,1,1), Vector3(0,1,1)]},
\t\t\t{"n": Vector3i(0, 0, -1), "fn": Vector3.FORWARD, "v": [Vector3(1,0,0), Vector3(0,0,0), Vector3(0,1,0), Vector3(1,1,0)]},
\t\t]
\t\tfor packed in vox.keys():
\t\t\tvar pk := int(packed)
\t\t\tvar p := _unpack_coord(pk)
\t\t\tvar c_idx := int(vox[packed])
\t\t\tvar mk := _resolve_voxel_mat_key(shape_id, pk, c_idx, shape_finish, has_shape_ov)
\t\t\tvar my_trans := _is_spec_transparent(_resolve_material_spec(mk))
\t\t\tif not tools.has(mk):
\t\t\t\tvar nst := SurfaceTool.new()
\t\t\t\tnst.begin(Mesh.PRIMITIVE_TRIANGLES)
\t\t\t\ttools[mk] = nst
\t\t\tvar st: SurfaceTool = tools[mk]
\t\t\tvar col := palette_colors[c_idx] if c_idx >= 0 and c_idx < palette_colors.size() else Color.WHITE
\t\t\tvar uv := _palette_uv(c_idx)
\t\t\tvar base_p := (Vector3(p) - piv) * voxel_scale
\t\t\tfor d in dirs:
\t\t\t\tvar npk := _pack_vec3i(p + d.n)
\t\t\t\tif vox.has(npk):
\t\t\t\t\tvar nmk := _resolve_voxel_mat_key(shape_id, npk, int(vox[npk]), shape_finish, has_shape_ov)
\t\t\t\t\tvar n_trans := _is_spec_transparent(_resolve_material_spec(nmk))
\t\t\t\t\tif not n_trans or (my_trans and nmk == mk):
\t\t\t\t\t\tcontinue
\t\t\t\tvar vs: Array = d.v
\t\t\t\tst.set_normal(d.fn)
\t\t\t\tst.set_color(col)
\t\t\t\tst.set_uv(uv)
\t\t\t\tst.add_vertex(base_p + vs[0] * voxel_scale)
\t\t\t\tst.add_vertex(base_p + vs[2] * voxel_scale)
\t\t\t\tst.add_vertex(base_p + vs[1] * voxel_scale)
\t\t\t\tst.add_vertex(base_p + vs[0] * voxel_scale)
\t\t\t\tst.add_vertex(base_p + vs[3] * voxel_scale)
\t\t\t\tst.add_vertex(base_p + vs[2] * voxel_scale)

\tvar mesh := ArrayMesh.new()
\tvar s_idx := 0
\tfor mk in tools.keys():
\t\tvar st: SurfaceTool = tools[mk]
\t\tst.commit(mesh)
\t\tmesh.surface_set_material(s_idx, _get_finish_material(str(mk)))
\t\ts_idx += 1
\tmi.material_override = null
\tmi.mesh = mesh

\t# Auto-refresh trimesh collider if registered
\tif shape_colliders.has(shape_id):
\t\t_refresh_collider_shape(shape_id, mesh)

func _refresh_collider_shape(shape_id: String, mesh: ArrayMesh) -> void:
\tvar body: StaticBody3D = shape_colliders.get(shape_id, null)
\tif body == null: return
\tfor c in body.get_children():
\t\tif c is CollisionShape3D:
\t\t\t(c as CollisionShape3D).shape = mesh.create_trimesh_shape() if mesh.get_surface_count() > 0 else null
\t\t\treturn

func build_trimesh_collision(key: String, auto_rebuild: bool = true) -> StaticBody3D:
\tvar sid := _resolve_shape_id(key)
\tif sid == "": return null
\tvar mi: MeshInstance3D = shapes_by_id[sid]
\tif mi.mesh == null or mi.mesh.get_surface_count() == 0:
\t\treturn null
\tif shape_colliders.has(sid):
\t\t_refresh_collider_shape(sid, mi.mesh)
\t\treturn shape_colliders[sid]
\tvar body := StaticBody3D.new()
\tbody.name = "%s_Collision" % mi.name
\tvar cs := CollisionShape3D.new()
\tcs.shape = mi.mesh.create_trimesh_shape()
\tbody.add_child(cs)
\tmi.add_child(body)
\tif auto_rebuild:
\t\tshape_colliders[sid] = body
\treturn body

# ============================================================
# Native Keyframe & Flipbook Animation Playback
# ============================================================
func get_animation_names() -> Array[String]:
\tvar out: Array[String] = []
\tfor clip in manifest.get("animations", []):
\t\tout.append(str(clip.get("name", "")))
\treturn out

func play_animation(clip_name: String, speed: float = 1.0) -> bool:
\tfor clip in manifest.get("animations", []):
\t\tif str(clip.get("name", "")) == clip_name:
\t\t\t_active_anim = clip
\t\t\t_anim_time = 0.0
\t\t\t_anim_speed = speed
\t\t\t_anim_playing = true
\t\t\tseek_animation(0.0)
\t\t\treturn true
\treturn false

func stop_animation() -> void:
\t_anim_playing = false

func seek_animation(time_sec: float) -> void:
\tif _active_anim.is_empty(): return
\tvar dur := maxf(0.01, float(_active_anim.get("duration", 1.0)))
\tvar loop := bool(_active_anim.get("loop", true))
\t_anim_time = fposmod(time_sec, dur) if loop else clampf(time_sec, 0.0, dur)
\tfor tr in _active_anim.get("tracks", []):
\t\tvar kfs: Array = tr.get("keyframes", [])
\t\tif kfs.is_empty(): continue
\t\tvar target_id := str(tr.get("targetId", ""))
\t\tvar node: Node3D = groups_by_id.get(target_id) if str(tr.get("targetType", "shape")) == "group" else shapes_by_id.get(target_id)
\t\tif node == null: continue
\t\tvar prev: Dictionary = kfs[0]
\t\tvar nxt: Dictionary = kfs[kfs.size() - 1]
\t\tif _anim_time <= float(prev.get("time", 0.0)):
\t\t\tnxt = prev
\t\telif _anim_time >= float(nxt.get("time", 0.0)):
\t\t\tprev = nxt
\t\telse:
\t\t\tfor i in range(kfs.size() - 1):
\t\t\t\tif _anim_time >= float(kfs[i].get("time", 0.0)) and _anim_time <= float(kfs[i + 1].get("time", 0.0)):
\t\t\t\t\tprev = kfs[i]
\t\t\t\t\tnxt = kfs[i + 1]
\t\t\t\t\tbreak
\t\tvar span := maxf(0.0001, float(nxt.get("time", 0.0)) - float(prev.get("time", 0.0)))
\t\tvar rt := clampf((_anim_time - float(prev.get("time", 0.0))) / span, 0.0, 1.0)
\t\tvar interp := str(prev.get("interp", "linear"))
\t\tvar k := 0.0 if interp == "step" else ((2.0 * rt * rt) if (interp == "easeInOut" and rt < 0.5) else ((1.0 - pow(-2.0 * rt + 2.0, 2.0) / 2.0) if interp == "easeInOut" else rt))
\t\tif prev.has("position") and nxt.has("position"):
\t\t\tvar pa: Array = prev["position"]
\t\t\tvar pb: Array = nxt["position"]
\t\t\tnode.position = Vector3(lerpf(pa[0], pb[0], k), lerpf(pa[1], pb[1], k), lerpf(pa[2], pb[2], k)) * voxel_scale
\t\tif prev.has("rotation") and nxt.has("rotation"):
\t\t\tvar ra: Array = prev["rotation"]
\t\t\tvar rb: Array = nxt["rotation"]
\t\t\tnode.rotation = Vector3(lerpf(ra[0], rb[0], k), lerpf(ra[1], rb[1], k), lerpf(ra[2], rb[2], k))
\t\tif prev.has("scale") and nxt.has("scale"):
\t\t\tvar sa: Array = prev["scale"]
\t\t\tvar sb: Array = nxt["scale"]
\t\t\tnode.scale = Vector3(lerpf(sa[0], sb[0], k), lerpf(sa[1], sb[1], k), lerpf(sa[2], sb[2], k))
\t\tif prev.has("visible"):
\t\t\tnode.visible = bool(prev["visible"])

func _process(delta: float) -> void:
\tif _anim_playing and not _active_anim.is_empty():
\t\tvar dur := maxf(0.01, float(_active_anim.get("duration", 1.0)))
\t\tvar next_t := _anim_time + delta * _anim_speed
\t\tif not bool(_active_anim.get("loop", true)) and next_t >= dur:
\t\t\tseek_animation(dur)
\t\t\t_anim_playing = false
\t\telse:
\t\t\tseek_animation(next_t)
`;
}

/**
 * Generates a ready-to-drop Godot 4 EditorImportPlugin addon (`addons/vxls/`)
 * so `.vxls` files import natively in the FileSystem dock as `.scn` PackedScenes
 * (zero manual export filters needed, pre-built greedy meshes & materials).
 */
export function generateGodotImportPluginFiles(): {
  pluginCfg: string;
  importPluginGd: string;
  editorPluginGd: string;
} {
  const pluginCfg = `[plugin]

name="VXLS Voxel Scene Importer"
description="Native Godot 4 importer for voxlshape .vxls v1 hybrid binary voxel scenes."
author="voxlshape"
version="1.0"
script="vxls_editor_plugin.gd"
`;

  const editorPluginGd = `@tool
extends EditorPlugin

var _importer: EditorImportPlugin

func _enter_tree() -> void:
\t_importer = preload("res://addons/vxls/vxls_import_plugin.gd").new()
\tadd_import_plugin(_importer)

func _exit_tree() -> void:
\tif _importer != null:
\t\tremove_import_plugin(_importer)
\t\t_importer = null
`;

  const importPluginGd = `@tool
extends EditorImportPlugin

func _get_importer_name() -> String:
\treturn "voxlshape.vxls.importer"

func _get_visible_name() -> String:
\treturn "VXLS Voxel Scene"

func _get_recognized_extensions() -> PackedStringArray:
\treturn PackedStringArray(["vxls"])

func _get_save_extension() -> String:
\treturn "scn"

func _get_resource_type() -> String:
\treturn "PackedScene"

func _get_preset_count() -> int:
\treturn 1

func _get_preset_name(_preset_index: int) -> String:
\treturn "Default"

func _get_import_options(_path: String, _preset_index: int) -> Array[Dictionary]:
\treturn [
\t\t{"name": "voxel_scale", "default_value": 0.1},
\t\t{"name": "use_greedy_meshing", "default_value": true},
\t\t{"name": "use_palette_shader", "default_value": true},
\t\t{"name": "share_instance_voxels", "default_value": true},
\t]

func _get_option_visibility(_path: String, _option_name: StringName, _options: Dictionary) -> bool:
\treturn true

func _get_priority() -> float:
\treturn 1.0

func _get_import_order() -> int:
\treturn 0

func _import(source_file: String, save_path: String, options: Dictionary, _platform_variants: Array[String], _gen_files: Array[String]) -> Error:
\tvar scale := float(options.get("voxel_scale", 0.1))
\tvar model := VxlsModel.load_from_file(source_file, scale, {
\t\t"greedy": bool(options.get("use_greedy_meshing", true)),
\t\t"palette_shader": bool(options.get("use_palette_shader", true)),
\t\t"share_instances": bool(options.get("share_instance_voxels", true)),
\t})
\tif model == null:
\t\treturn ERR_FILE_CORRUPT
\t_set_owner_recursive(model, model)
\tvar scene := PackedScene.new()
\tvar err := scene.pack(model)
\tmodel.free()
\tif err != OK:
\t\treturn err
\treturn ResourceSaver.save(scene, "%s.%s" % [save_path, _get_save_extension()])

func _set_owner_recursive(node: Node, root: Node) -> void:
\tfor child in node.get_children():
\t\tchild.owner = root
\t\t_set_owner_recursive(child, root)
`;

  return { pluginCfg, importPluginGd, editorPluginGd };
}

export function generateVxlsSpecMarkdown(): string {
  return `# .vxls v1 — Hybrid Binary Voxel Scene Format & Godot 4 Guide

\`.vxls\` is **voxlshape**'s hybrid binary voxel scene format, inspired by MagicaVoxel's \`.vox\` and built for **hierarchical scenes**, **custom metadata**, **compression**, **per-palette materials**, **unlimited palette/bounds**, and **code-driven manipulation & animation** in game engines like **Godot 4**.

## Why .vxls vs .vox?

| Feature | MagicaVoxel .vox | .vxls v1 |
|---------|------------------|----------|
| Colors per file | 255 max | **Up to 65,535** RGBA entries (+ optional per-entry finish) |
| Shape bounds | 0–255 per axis (uint8) | **-32,768 to 32,767** per axis (int16, with overflow warnings) |
| Payload compression | None | **Optional gzip payload (\`flags = 1\`)**; manifest stays readable in O(1) |
| Up axis | Z-up | **Y-up**, right-handed (matches Godot & Three.js) |
| Hierarchy | Chunk graph | Flat arrays with \`parentId\` / \`groupId\` |
| Group pivots | No | **Yes** (\`pivot: [x, y, z]\`) |
| Tags & custom props | Limited dict strings | **Yes**: \`tags[]\` + typed \`props{}\` (\`string | number | boolean\`) |
| Linked instancing | nSHP refs | **Yes**: shared \`payloadId\` on disk + Copy-on-Write sharing in Godot RAM |

## Binary Layout (Little-Endian)

| Offset | Size | Type | Description |
|--------|------|------|-------------|
| \`0\` | 4 | ASCII | Magic bytes: \`VXLS\` (\`0x56 0x58 0x4C 0x53\`) |
| \`4\` | 4 | \`uint32\` | Format version (\`1\`) |
| \`8\` | 4 | \`uint32\` | Flags (\`0\` = raw binary payload, \`1\` = gzip-compressed binary payload) |
| \`12\` | 4 | \`uint32\` | Manifest JSON byte length (\`M\`) |
| \`16\` | \`M\` | UTF-8 JSON | Scene manifest (\`VxlsManifestV1\`) |
| \`16+M\` | \`EOF\` | Binary | Concatenated voxel payloads (optionally gzip-compressed) |

## Manifest Components

- **\`format\` / \`version\` / \`name\` / \`units\` / \`coordinateSystem\`**: File metadata (\`up: "Y"\`, \`handedness: "right"\`).
- **\`palette[]\`**: \`{ index, hex, r, g, b, a, finish? }\` (up to 65,535 colors). Supports alpha (\`0..255\`) and optional per-color \`finish\` (\`matte | satin | ceramic | metal | emissive | glass\`) so one shape can mix matte walls and glowing windows.
- **\`groups[]\`**: \`{ id, name, parentId, pivot, visible, locked, collapsed, tags, props }\`. Nested via \`parentId\`; \`pivot\` is world-space voxel coords (auto bottom-center if unset).
- **\`payloads[]\`**: \`{ id, voxelCount, bounds: { min, max, size }, byteOffset, byteLength, encoding }\`. \`byteOffset\` is relative to the **decompressed** payload stream. Linked instances (\`instanceOfId\`) share one \`payloadId\`.
- **\`shapes[]\`**: \`{ id, name, groupId, payloadId, position, rotation, scale, pivot, finish, visible, locked, instanceOfId, tags, props }\`. Preserves \`rotation\` (Euler radians) and \`scale\`.
- **\`warnings[]\`** (optional): Surfaced if coordinates exceeded \`±32,767\`, palette exceeded \`65,535\`, or duplicate shape names exist.

## Voxel Payload Encoding (\`i16_xyz_u16_idx_v1\`)

8 bytes per voxel (little-endian):
- \`+0\` \`int16 x\` (-32,768..32,767)
- \`+2\` \`int16 y\` (-32,768..32,767, up)
- \`+4\` \`int16 z\` (-32,768..32,767)
- \`+6\` \`uint16 paletteIndex\` (0..65,534)

## Converting .vox -> .vxls

In **voxlshape**, open **Voxelize -> .vxls Format (Godot)** and use **Convert .vox -> .vxls** to convert single or multiple \`.vox\` files with:
- Full \`nTRN\` / \`nGRP\` nested group hierarchy & \`_hidden\` visibility
- MagicaVoxel \`_r\` 3x3 rotation matrices applied cleanly during Z-up -> Y-up conversion
- \`RGBA\` alpha & \`MATL\` PBR material chunks (\`_diffuse\`, \`_metal\`, \`_glass\`, \`_emit\`, \`_rough\`) mapped to \`finish\`
- Optional gzip compression, root group wrapping, starter tags, and batch \`.zip\` download

## Using .vxls in Godot 4

### Option A: Native Editor Import Plugin (Recommended)
1. Click **Download Godot Plugin (.zip)** in **Voxelize -> .vxls Format (Godot)**.
2. Unzip the \`addons/vxls/\` folder into your Godot 4 project root.
3. Enable **VXLS Voxel Scene Importer** under **Project -> Project Settings -> Plugins**.
4. Drop \`.vxls\` files anywhere in your project — Godot imports them natively as pre-built \`.scn\` \`PackedScene\`s (no manual \`*.vxls\` export filter needed!).

### Option B: Runtime Script Only
Drop **\`vxls_loader.gd\`** anywhere in your Godot 4 project and call \`VxlsModel.load_from_file("res://models/my_model.vxls", 0.1)\`. (Add \`*.vxls\` to **Project -> Export -> Resources -> Filters** if loading raw files at runtime.)

### Key Godot 4 SDK Capabilities (\`class_name VxlsModel\`)

- **Gzip decompression (\`flags = 1\`)** built in via \`FileAccess.COMPRESSION_GZIP\`.
- **Fast packed 64-bit int keys** instead of heavy \`Vector3i\` dictionary keys.
- **Copy-on-Write shared instances**: static instances share 1 voxel dictionary in RAM until carved/edited.
- **Greedy meshing** (\`use_greedy_meshing = true\`) + **multi-surface per-palette finishes** (mix matte, metal, glass, glow inside one shape!).
- **GPU palette shader** (\`use_palette_shader = true\`): \`set_palette_color(index, color)\` updates 1 pixel in \`ImageTexture\` in O(1) with **zero mesh rebuilds**.
- **Unique hierarchical paths**: \`get_group_by_path("Body/Turret")\`, \`get_shape_by_path("Body/Hull")\`, \`find_groups(name)\`, \`find_shapes(name)\`.
- **Auto-rebuilding collision**: \`build_trimesh_collision("Hull", true)\` refreshes automatically after \`carve_sphere()\`, \`set_voxel()\`, or \`erase_voxel()\`.
- **Bouncing, spinning debris**: configurable \`debris_floor_y\` and \`debris_bounce\`.
`;
}

export const GODOT_USAGE_SNIPPET = `var model := VxlsModel.load_from_file("res://models/my_model.vxls", 0.1)
add_child(model)

# Rotate a nested group around its pivot (unique path lookup avoids name collisions)
var turret := model.get_group_by_path("Body/Turret")
if turret:
    turret.rotate_y(deg_to_rad(45.0))

# Query custom tags & properties
for part in model.find_by_tag("destructible"):
    var hp = VxlsModel.get_prop(part, "hp", 100)
    print(part.name, " HP: ", hp)

# Build auto-updating collision & carve voxels with spinning/bouncing debris
model.build_trimesh_collision("Hull", true)
model.carve_sphere("Hull", Vector3i(4, 2, 4), 2.5, true)

# Instant O(1) GPU palette swap (zero mesh rebuild!) & explode a shape
model.set_palette_color(0, Color.CYAN)
model.explode_shape("Antenna", Vector3.ZERO, 6.0)`;
