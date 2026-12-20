import * as THREE from 'three';
import { VoxelMaterial, VoxelModel, VoxelShape } from '../types/voxel';
import { parseVoxelKey } from './voxelMath';
import { isEmissiveMaterial, isTransparentMaterial, resolveVoxelMaterial } from './voxelMaterials';
import { BlockMatcherOptions, createBlockMatcher, MINECRAFT_BLOCKS } from './minecraftBlocks';

export type MinecraftSchematicFormat = 'litematic' | 'schem';

export const MINECRAFT_VERSIONS = [
  { id: '1.21.11', label: '1.21.11 (Latest)', dataVersion: 4671 },
  { id: '1.21.4', label: '1.21.4 (Pale Garden)', dataVersion: 4189 },
  { id: '1.20.4', label: '1.20.4 (Legacy 1.20)', dataVersion: 3700 },
] as const;

export interface MinecraftExportOptions extends BlockMatcherOptions {
  format: MinecraftSchematicFormat;
  author?: string;
  onProgress?: (pct: number, label: string) => void;
}

export interface MinecraftBlockSummaryItem {
  id: string;
  hex: string;
  count: number;
}

export interface MinecraftConversionResult {
  width: number;
  height: number;
  length: number;
  totalBlocks: number;
  uniqueBlocks: number;
  palette: string[]; // palette[0] === 'minecraft:air'
  grid: Uint16Array; // index = (y * length + z) * width + x
  topBlocks: MinecraftBlockSummaryItem[];
}

// ============================================================
// Minimal Zero-Dependency Big-Endian NBT Writer
// ============================================================
const TAG_END = 0;
const TAG_BYTE = 1;
const TAG_SHORT = 2;
const TAG_INT = 3;
const TAG_LONG = 4;
const TAG_STRING = 8;
const TAG_LIST = 9;
const TAG_COMPOUND = 10;
const TAG_BYTE_ARRAY = 7;
const TAG_INT_ARRAY = 11;
const TAG_LONG_ARRAY = 12;

const textEncoder = new TextEncoder();

class NbtWriter {
  private chunks: Uint8Array[] = [];
  private totalBytes = 0;

  private push(bytes: Uint8Array) {
    this.chunks.push(bytes);
    this.totalBytes += bytes.length;
  }

  private writeU8(v: number) {
    this.push(new Uint8Array([v & 0xff]));
  }

  private writeI16(v: number) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setInt16(0, v, false);
    this.push(b);
  }

  private writeI32(v: number) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setInt32(0, v, false);
    this.push(b);
  }

  private writeI64(v: bigint) {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setBigInt64(0, BigInt.asIntN(64, v), false);
    this.push(b);
  }

  private writeRawString(str: string) {
    const utf8 = textEncoder.encode(str);
    const len = Math.min(utf8.length, 65535);
    const b = new Uint8Array(2 + len);
    new DataView(b.buffer).setUint16(0, len, false);
    b.set(utf8.subarray(0, len), 2);
    this.push(b);
  }

  private writeTagHeader(tag: number, name: string) {
    this.writeU8(tag);
    this.writeRawString(name);
  }

  beginCompound(name: string) {
    this.writeTagHeader(TAG_COMPOUND, name);
  }

  beginUnnamedCompound() {
    // inside TAG_List of compounds: no header per element
  }

  endCompound() {
    this.writeU8(TAG_END);
  }

  writeByte(name: string, v: number) {
    this.writeTagHeader(TAG_BYTE, name);
    this.writeU8(v);
  }

  writeShort(name: string, v: number) {
    this.writeTagHeader(TAG_SHORT, name);
    this.writeI16(v);
  }

  writeInt(name: string, v: number) {
    this.writeTagHeader(TAG_INT, name);
    this.writeI32(v);
  }

  writeLong(name: string, v: bigint) {
    this.writeTagHeader(TAG_LONG, name);
    this.writeI64(v);
  }

  writeString(name: string, v: string) {
    this.writeTagHeader(TAG_STRING, name);
    this.writeRawString(v);
  }

  writeByteArray(name: string, bytes: Uint8Array) {
    this.writeTagHeader(TAG_BYTE_ARRAY, name);
    this.writeI32(bytes.length);
    this.push(bytes);
  }

  writeIntArray(name: string, ints: number[]) {
    this.writeTagHeader(TAG_INT_ARRAY, name);
    this.writeI32(ints.length);
    const b = new Uint8Array(ints.length * 4);
    const dv = new DataView(b.buffer);
    for (let i = 0; i < ints.length; i++) dv.setInt32(i * 4, ints[i], false);
    this.push(b);
  }

  writeLongArray(name: string, longs: BigUint64Array) {
    this.writeTagHeader(TAG_LONG_ARRAY, name);
    this.writeI32(longs.length);
    const b = new Uint8Array(longs.length * 8);
    const dv = new DataView(b.buffer);
    for (let i = 0; i < longs.length; i++) {
      dv.setBigUint64(i * 8, longs[i], false);
    }
    this.push(b);
  }

  writeListHeader(name: string, elementTag: number, count: number) {
    this.writeTagHeader(TAG_LIST, name);
    this.writeU8(elementTag);
    this.writeI32(count);
  }

  toBytes(): Uint8Array {
    const out = new Uint8Array(this.totalBytes);
    let offset = 0;
    for (const c of this.chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out;
  }
}

function writeVarInt(out: number[], value: number) {
  let v = value >>> 0;
  do {
    let temp = v & 0x7f;
    v >>>= 7;
    if (v !== 0) temp |= 0x80;
    out.push(temp);
  } while (v !== 0);
}

/**
 * Tightly packs Litematica block state palette indices into 64-bit unsigned longs.
 * Unlike post-1.16 vanilla chunks, LitematicaBitArray ALLOWS entries to span
 * across 64-bit long boundaries.
 */
function packLitematicaBitArray(grid: Uint16Array, paletteLength: number): BigUint64Array {
  const bits = Math.max(2, Math.ceil(Math.log2(Math.max(2, paletteLength))));
  const volume = grid.length;
  const totalBits = volume * bits;
  const longCount = Math.ceil(totalBits / 64);
  const longs = new BigUint64Array(longCount);
  const mask64 = 0xffffffffffffffffn;

  for (let i = 0; i < volume; i++) {
    const val = BigInt(grid[i]);
    if (val === 0n) continue;
    const startBit = i * bits;
    const startLong = Math.floor(startBit / 64);
    const bitOffset = BigInt(startBit % 64);
    longs[startLong] = (longs[startLong] | (val << bitOffset)) & mask64;
    if ((startBit % 64) + bits > 64) {
      longs[startLong + 1] = (longs[startLong + 1] | (val >> (64n - bitOffset))) & mask64;
    }
  }
  return longs;
}

// ============================================================
// World-Space Voxel Gathering (Respects Transforms & Materials)
// ============================================================
function gatherWorldVoxels(
  shapes: VoxelShape[],
  modelMaterials?: VoxelMaterial[]
): Map<string, { hex: string; transparent: boolean; emissive: boolean }> {
  const out = new Map<string, { hex: string; transparent: boolean; emissive: boolean }>();
  const tmp = new THREE.Vector3();

  for (const shape of shapes) {
    if (!shape.visible) continue;
    const vox = shape.voxels;
    const matMap = shape.voxelMaterials;
    const hasMatMap = Boolean(matMap);
    const isIdent =
      Math.abs(shape.rotation[0]) < 1e-4 &&
      Math.abs(shape.rotation[1]) < 1e-4 &&
      Math.abs(shape.rotation[2]) < 1e-4 &&
      Math.abs(shape.scale[0] - 1) < 1e-4 &&
      Math.abs(shape.scale[1] - 1) < 1e-4 &&
      Math.abs(shape.scale[2] - 1) < 1e-4;

    if (isIdent) {
      const ox = Math.round(shape.position[0] - shape.pivot[0]);
      const oy = Math.round(shape.position[1] - shape.pivot[1]);
      const oz = Math.round(shape.position[2] - shape.pivot[2]);
      for (const k in vox) {
        const [lx, ly, lz] = parseVoxelKey(k);
        const mat = resolveVoxelMaterial(
          hasMatMap ? matMap![k] : null,
          modelMaterials,
          shape.finish,
          shape.materialOverrides
        );
        out.set(`${lx + ox},${ly + oy},${lz + oz}`, {
          hex: vox[k],
          transparent: isTransparentMaterial(mat),
          emissive: isEmissiveMaterial(mat),
        });
      }
      continue;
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
    worldMat.multiply(
      new THREE.Matrix4().makeTranslation(-shape.pivot[0], -shape.pivot[1], -shape.pivot[2])
    );
    const inv = worldMat.clone().invert();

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
    if (!Number.isFinite(minX)) continue;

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
          const lk = `${lx},${ly},${lz}`;
          const hex = vox[lk];
          if (hex) {
            const mat = resolveVoxelMaterial(
              hasMatMap ? matMap![lk] : null,
              modelMaterials,
              shape.finish,
              shape.materialOverrides
            );
            out.set(`${x},${y},${z}`, {
              hex,
              transparent: isTransparentMaterial(mat),
              emissive: isEmissiveMaterial(mat),
            });
          }
        }
      }
    }
  }

  return out;
}

const blockHexLookup = new Map(MINECRAFT_BLOCKS.map((b) => [b.id, b.hex]));

export function convertModelToMinecraftBlocks(
  model: VoxelModel,
  options: BlockMatcherOptions
): MinecraftConversionResult {
  const worldMap = gatherWorldVoxels(model.shapes, model.materials);
  if (worldMap.size === 0) {
    return {
      width: 1,
      height: 1,
      length: 1,
      totalBlocks: 0,
      uniqueBlocks: 0,
      palette: ['minecraft:air'],
      grid: new Uint16Array(1),
      topBlocks: [],
    };
  }

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const k of worldMap.keys()) {
    const [x, y, z] = parseVoxelKey(k);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  const width = Math.max(1, maxX - minX + 1);
  const height = Math.max(1, maxY - minY + 1);
  const length = Math.max(1, maxZ - minZ + 1);
  const volume = width * height * length;
  if (volume > 8_000_000) {
    throw new Error(
      `Bounding volume (${width}×${height}×${length}) exceeds 8M blocks. Try moving distant shapes closer or scaling down first.`
    );
  }

  const matcher = createBlockMatcher(options);
  const palette: string[] = ['minecraft:air'];
  const paletteIndex = new Map<string, number>([['minecraft:air', 0]]);
  const counts = new Map<string, number>();
  const grid = new Uint16Array(volume);

  for (const [k, info] of worldMap) {
    const [x, y, z] = parseVoxelKey(k);
    const block = matcher.match(info.hex, {
      transparent: info.transparent,
      emissive: info.emissive,
    });
    let idx = paletteIndex.get(block.id);
    if (idx === undefined) {
      idx = palette.length;
      palette.push(block.id);
      paletteIndex.set(block.id, idx);
    }
    const lx = x - minX;
    const ly = y - minY;
    const lz = z - minZ;
    grid[(ly * length + lz) * width + lx] = idx;
    counts.set(block.id, (counts.get(block.id) || 0) + 1);
  }

  const topBlocks = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([id, count]) => ({
      id,
      hex: blockHexLookup.get(id) || '#888888',
      count,
    }));

  return {
    width,
    height,
    length,
    totalBlocks: worldMap.size,
    uniqueBlocks: palette.length - 1,
    palette,
    grid,
    topBlocks,
  };
}

// ============================================================
// Gzip Compression (Deadlock-free Concurrent Web Streams)
// ============================================================
async function gzipBytes(
  raw: Uint8Array,
  onProgress?: (pct: number, label: string) => void
): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') {
    throw new Error('Browser does not support CompressionStream (gzip).');
  }
  const stream = new CompressionStream('gzip');
  const readPromise = new Response(stream.readable).arrayBuffer();
  const writer = stream.writable.getWriter();
  const total = raw.byteLength;
  const CHUNK = 256 * 1024;
  const writePromise = (async () => {
    for (let off = 0; off < total; off += CHUNK) {
      const end = Math.min(off + CHUNK, total);
      await writer.write(raw.slice(off, end));
      if (onProgress && total > 0) {
        onProgress(72 + Math.round((end / total) * 24), 'Compressing gzip…');
      }
    }
    await writer.close();
  })();
  const [ab] = await Promise.all([readPromise, writePromise]);
  return new Uint8Array(ab);
}

// ============================================================
// Sponge Schematic v2 (.schem) — WorldEdit / FAWE / Axiom
// ============================================================
export function buildSpongeSchemV2Nbt(
  converted: MinecraftConversionResult,
  name: string,
  dataVersion: number,
  author = 'voxlshape'
): Uint8Array {
  const { width, height, length, palette, grid } = converted;
  const w = new NbtWriter();
  w.beginCompound('Schematic');

  w.writeInt('Version', 2);
  w.writeInt('DataVersion', dataVersion);
  w.writeShort('Width', width);
  w.writeShort('Height', height);
  w.writeShort('Length', length);

  w.beginCompound('Metadata');
  w.writeString('Name', name);
  w.writeString('Author', author);
  w.writeInt('WEOffsetX', 0);
  w.writeInt('WEOffsetY', 0);
  w.writeInt('WEOffsetZ', 0);
  w.endCompound();

  w.writeIntArray('Offset', [0, 0, 0]);
  w.writeInt('PaletteMax', palette.length);

  w.beginCompound('Palette');
  for (let i = 0; i < palette.length; i++) {
    w.writeInt(palette[i], i);
  }
  w.endCompound();

  // Fast typed-array VarInt encoding (avoids massive JS number[] allocations)
  let blockDataBytes: Uint8Array;
  if (palette.length <= 128) {
    blockDataBytes = new Uint8Array(grid.length);
    for (let i = 0; i < grid.length; i++) {
      blockDataBytes[i] = grid[i];
    }
  } else {
    let byteLen = 0;
    for (let i = 0; i < grid.length; i++) {
      const v = grid[i];
      byteLen += v < 128 ? 1 : v < 16384 ? 2 : 3;
    }
    blockDataBytes = new Uint8Array(byteLen);
    let p = 0;
    for (let i = 0; i < grid.length; i++) {
      let v = grid[i] >>> 0;
      do {
        let temp = v & 0x7f;
        v >>>= 7;
        if (v !== 0) temp |= 0x80;
        blockDataBytes[p++] = temp;
      } while (v !== 0);
    }
  }
  w.writeByteArray('BlockData', blockDataBytes);

  w.writeListHeader('BlockEntities', TAG_COMPOUND, 0);
  w.endCompound();
  return w.toBytes();
}

// ============================================================
// Litematica Format v6 (.litematic)
// ============================================================
export function buildLitematicNbt(
  converted: MinecraftConversionResult,
  name: string,
  dataVersion: number,
  author = 'voxlshape'
): Uint8Array {
  const { width, height, length, totalBlocks, palette, grid } = converted;
  const now = BigInt(Date.now());
  const longs = packLitematicaBitArray(grid, palette.length);

  const w = new NbtWriter();
  w.beginCompound(''); // Litematica uses empty root compound name

  w.writeInt('Version', 6);
  w.writeInt('SubVersion', 1);
  w.writeInt('MinecraftDataVersion', dataVersion);

  w.beginCompound('Metadata');
  w.writeString('Name', name);
  w.writeString('Author', author);
  w.writeString('Description', 'Exported from voxlshape');
  w.writeLong('TimeCreated', now);
  w.writeLong('TimeModified', now);
  w.writeInt('TotalBlocks', totalBlocks);
  w.writeInt('TotalVolume', width * height * length);
  w.writeInt('RegionCount', 1);
  w.beginCompound('EnclosingSize');
  w.writeInt('x', width);
  w.writeInt('y', height);
  w.writeInt('z', length);
  w.endCompound();
  w.endCompound();

  w.beginCompound('Regions');
  w.beginCompound(name || 'voxlshape_model');
  w.beginCompound('Position');
  w.writeInt('x', 0);
  w.writeInt('y', 0);
  w.writeInt('z', 0);
  w.endCompound();
  w.beginCompound('Size');
  w.writeInt('x', width);
  w.writeInt('y', height);
  w.writeInt('z', length);
  w.endCompound();

  w.writeListHeader('BlockStatePalette', TAG_COMPOUND, palette.length);
  for (let i = 0; i < palette.length; i++) {
    w.beginUnnamedCompound();
    w.writeString('Name', palette[i]);
    w.endCompound();
  }

  w.writeLongArray('BlockStates', longs);
  w.writeListHeader('Entities', TAG_COMPOUND, 0);
  w.writeListHeader('TileEntities', TAG_COMPOUND, 0);
  w.writeListHeader('PendingBlockTicks', TAG_COMPOUND, 0);
  w.writeListHeader('PendingFluidTicks', TAG_COMPOUND, 0);
  w.endCompound(); // region
  w.endCompound(); // Regions

  w.endCompound(); // root
  return w.toBytes();
}

const yieldFrame = () => new Promise<void>((r) => setTimeout(r, 0));

export async function exportModelToMinecraftSchematic(
  model: VoxelModel,
  options: MinecraftExportOptions
): Promise<{ blob: Blob; ext: string; summary: MinecraftConversionResult }> {
  const report = options.onProgress;
  report?.(10, 'Gathering world voxels…');
  await yieldFrame();

  const worldMap = gatherWorldVoxels(model.shapes, model.materials);
  let converted: MinecraftConversionResult;
  if (worldMap.size === 0) {
    converted = {
      width: 1,
      height: 1,
      length: 1,
      totalBlocks: 0,
      uniqueBlocks: 0,
      palette: ['minecraft:air'],
      grid: new Uint16Array(1),
      topBlocks: [],
    };
  } else {
    report?.(28, 'Computing bounds…');
    await yieldFrame();

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const k of worldMap.keys()) {
      const [x, y, z] = parseVoxelKey(k);
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }

    const width = Math.max(1, maxX - minX + 1);
    const height = Math.max(1, maxY - minY + 1);
    const length = Math.max(1, maxZ - minZ + 1);
    const volume = width * height * length;
    if (volume > 8_000_000) {
      throw new Error(
        `Bounding volume (${width}×${height}×${length}) exceeds 8M blocks. Try moving distant shapes closer or scaling down first.`
      );
    }

    const matcher = createBlockMatcher(options);
    const palette: string[] = ['minecraft:air'];
    const paletteIndex = new Map<string, number>([['minecraft:air', 0]]);
    const counts = new Map<string, number>();
    const grid = new Uint16Array(volume);

    const total = worldMap.size;
    let done = 0;
    const YIELD_EVERY = 35000;
    report?.(35, `Matching ${total.toLocaleString()} blocks…`);
    await yieldFrame();

    for (const [k, info] of worldMap) {
      const [x, y, z] = parseVoxelKey(k);
      const block = matcher.match(info.hex, {
        transparent: info.transparent,
        emissive: info.emissive,
      });
      let idx = paletteIndex.get(block.id);
      if (idx === undefined) {
        idx = palette.length;
        palette.push(block.id);
        paletteIndex.set(block.id, idx);
      }
      grid[((y - minY) * length + (z - minZ)) * width + (x - minX)] = idx;
      counts.set(block.id, (counts.get(block.id) || 0) + 1);
      done++;
      if (done % YIELD_EVERY === 0) {
        report?.(35 + Math.round((done / total) * 25), `Matching blocks… ${Math.round((done / total) * 100)}%`);
        await yieldFrame();
      }
    }

    const topBlocks = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([id, count]) => ({
        id,
        hex: blockHexLookup.get(id) || '#888888',
        count,
      }));

    converted = {
      width,
      height,
      length,
      totalBlocks: worldMap.size,
      uniqueBlocks: palette.length - 1,
      palette,
      grid,
      topBlocks,
    };
  }

  const name = (model.name || 'voxlshape_model').trim();
  report?.(65, options.format === 'litematic' ? 'Packing .litematic NBT…' : 'Packing .schem NBT…');
  await yieldFrame();

  const rawNbt =
    options.format === 'litematic'
      ? buildLitematicNbt(converted, name, options.dataVersion, options.author)
      : buildSpongeSchemV2Nbt(converted, name, options.dataVersion, options.author);

  report?.(72, 'Compressing gzip…');
  await yieldFrame();

  const gzipped = await gzipBytes(rawNbt, report);
  report?.(100, 'Saving file…');

  const ab = new ArrayBuffer(gzipped.byteLength);
  new Uint8Array(ab).set(gzipped);
  return {
    blob: new Blob([ab], { type: 'application/gzip' }),
    ext: options.format === 'litematic' ? 'litematic' : 'schem',
    summary: converted,
  };
}
