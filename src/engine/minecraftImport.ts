import { PaletteSwatch, VoxelModel, VoxelShape } from '../types/voxel';
import { generateId, getShapeBounds, integerPivotForBounds } from './voxelMath';
import { MINECRAFT_BLOCKS } from './minecraftBlocks';

// ============================================================
// Deadlock-free Gzip / Zlib Auto-Decompressor
// ============================================================
function isGzipped(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

function isZlibCompressed(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 2 &&
    bytes[0] === 0x78 &&
    (bytes[1] === 0x01 || bytes[1] === 0x5e || bytes[1] === 0x9c || bytes[1] === 0xda)
  );
}

async function decompressBytes(
  data: Uint8Array,
  format: 'gzip' | 'deflate'
): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error(`This browser does not support ${format} decompression (DecompressionStream).`);
  }
  const ds = new DecompressionStream(format);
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

// ============================================================
// Minimal Zero-Dependency Big-Endian NBT Reader
// ============================================================
type NbtValue =
  | number
  | bigint
  | string
  | Uint8Array
  | Int32Array
  | BigUint64Array
  | NbtValue[]
  | NbtCompound;

interface NbtCompound {
  [key: string]: NbtValue;
}

const textDecoder = new TextDecoder('utf-8');

class NbtReader {
  private bytes: Uint8Array;
  private view: DataView;
  private offset = 0;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  private readU8(): number {
    return this.bytes[this.offset++];
  }

  private readI8(): number {
    const v = this.view.getInt8(this.offset);
    this.offset += 1;
    return v;
  }

  private readI16(): number {
    const v = this.view.getInt16(this.offset, false);
    this.offset += 2;
    return v;
  }

  private readU16(): number {
    const v = this.view.getUint16(this.offset, false);
    this.offset += 2;
    return v;
  }

  private readI32(): number {
    const v = this.view.getInt32(this.offset, false);
    this.offset += 4;
    return v;
  }

  private readI64(): bigint {
    const v = this.view.getBigInt64(this.offset, false);
    this.offset += 8;
    return v;
  }

  private readF32(): number {
    const v = this.view.getFloat32(this.offset, false);
    this.offset += 4;
    return v;
  }

  private readF64(): number {
    const v = this.view.getFloat64(this.offset, false);
    this.offset += 8;
    return v;
  }

  private readString(): string {
    const len = this.readU16();
    const s = textDecoder.decode(this.bytes.subarray(this.offset, this.offset + len));
    this.offset += len;
    return s;
  }

  private readPayload(tag: number): NbtValue {
    switch (tag) {
      case 1:
        return this.readI8();
      case 2:
        return this.readI16();
      case 3:
        return this.readI32();
      case 4:
        return this.readI64();
      case 5:
        return this.readF32();
      case 6:
        return this.readF64();
      case 7: {
        const len = this.readI32();
        const slice = this.bytes.slice(this.offset, this.offset + len);
        this.offset += len;
        return slice;
      }
      case 8:
        return this.readString();
      case 9: {
        const elemTag = this.readU8();
        const len = this.readI32();
        const arr: NbtValue[] = new Array(Math.max(0, len));
        for (let i = 0; i < len; i++) {
          arr[i] = this.readPayload(elemTag);
        }
        return arr;
      }
      case 10: {
        const obj: NbtCompound = {};
        while (this.offset < this.bytes.byteLength) {
          const childTag = this.readU8();
          if (childTag === 0) break;
          const childName = this.readString();
          obj[childName] = this.readPayload(childTag);
        }
        return obj;
      }
      case 11: {
        const len = this.readI32();
        const arr = new Int32Array(Math.max(0, len));
        for (let i = 0; i < len; i++) arr[i] = this.readI32();
        return arr;
      }
      case 12: {
        const len = this.readI32();
        const arr = new BigUint64Array(Math.max(0, len));
        for (let i = 0; i < len; i++) {
          arr[i] = this.view.getBigUint64(this.offset, false);
          this.offset += 8;
        }
        return arr;
      }
      default:
        throw new Error(`Unsupported NBT tag type: ${tag} at offset ${this.offset - 1}`);
    }
  }

  readRoot(): { name: string; value: NbtCompound } {
    const tag = this.readU8();
    if (tag !== 10) {
      throw new Error(`Invalid NBT root tag (${tag}); expected TAG_Compound (10).`);
    }
    const name = this.readString();
    const value = this.readPayload(10) as NbtCompound;
    return { name, value };
  }
}

// ============================================================
// Block ID -> Color & Material Finish Lookup
// ============================================================
interface ResolvedBlockStyle {
  hex: string;
  transparent?: boolean;
  emissive?: boolean;
}

const SKIP_BLOCKS = new Set([
  'air',
  'cave_air',
  'void_air',
  'structure_void',
  'barrier',
  'light',
  'moving_piston',
]);

const EXACT_BLOCK_STYLES = new Map<string, ResolvedBlockStyle>();
for (const b of MINECRAFT_BLOCKS) {
  EXACT_BLOCK_STYLES.set(b.id.replace('minecraft:', ''), {
    hex: b.hex,
    transparent: b.transparent,
    emissive: b.emissive,
  });
}

// Extra popular blocks not in the full-cube export palette
const EXTRA_BLOCK_STYLES: Record<string, ResolvedBlockStyle> = {
  water: { hex: '#3f76e4', transparent: true },
  bubble_column: { hex: '#3f76e4', transparent: true },
  ice: { hex: '#91b9fd', transparent: true },
  frosted_ice: { hex: '#8fb7fb', transparent: true },
  slime_block: { hex: '#6fc25a', transparent: true },
  honey_block: { hex: '#f4a82a', transparent: true },
  tinted_glass: { hex: '#2c262e', transparent: true },
  lava: { hex: '#d96518', emissive: true },
  magma_block: { hex: '#8e3e1e', emissive: true },
  jack_o_lantern: { hex: '#d58a24', emissive: true },
  torch: { hex: '#f6d16d', emissive: true },
  wall_torch: { hex: '#f6d16d', emissive: true },
  soul_torch: { hex: '#5be2e2', emissive: true },
  soul_wall_torch: { hex: '#5be2e2', emissive: true },
  lantern: { hex: '#eab75c', emissive: true },
  soul_lantern: { hex: '#5fd4d4', emissive: true },
  end_rod: { hex: '#f0ece1', emissive: true },
  redstone_lamp: { hex: '#a86b3a', emissive: true },
  campfire: { hex: '#d97a26', emissive: true },
  soul_campfire: { hex: '#45d4d4', emissive: true },
  beacon: { hex: '#7cd9d1', emissive: true },
  fire: { hex: '#e87a1c', emissive: true },
  soul_fire: { hex: '#44cbd4', emissive: true },
  oak_leaves: { hex: '#528024' },
  spruce_leaves: { hex: '#3b613b' },
  birch_leaves: { hex: '#5d8a32' },
  jungle_leaves: { hex: '#488818' },
  acacia_leaves: { hex: '#5a8322' },
  dark_oak_leaves: { hex: '#426b1d' },
  mangrove_leaves: { hex: '#507a24' },
  cherry_leaves: { hex: '#f0b6ca' },
  azalea_leaves: { hex: '#5a7f2d' },
  flowering_azalea_leaves: { hex: '#6f8737' },
  pale_oak_leaves: { hex: '#6d746b' },
  vine: { hex: '#487424' },
  pale_hanging_moss: { hex: '#6a7069' },
  grass: { hex: '#6d9937' },
  short_grass: { hex: '#6d9937' },
  tall_grass: { hex: '#6d9937' },
  fern: { hex: '#5a882f' },
  large_fern: { hex: '#5a882f' },
  sugar_cane: { hex: '#8db859' },
  bamboo: { hex: '#648f29' },
  cactus: { hex: '#527d28' },
  lily_pad: { hex: '#2e6f29' },
  dandelion: { hex: '#eed234' },
  poppy: { hex: '#d93829' },
  blue_orchid: { hex: '#3cb3d4' },
  allium: { hex: '#b876d4' },
  cornflower: { hex: '#4c75d4' },
  sunflower: { hex: '#f2c726' },
  farmland: { hex: '#6c4928' },
  dirt_path: { hex: '#947941' },
  grass_path: { hex: '#947941' },
  mycelium: { hex: '#6f6265' },
  soul_sand: { hex: '#513e32' },
  cobweb: { hex: '#dcdcdc' },
  iron_bars: { hex: '#8b8d8e' },
  chain: { hex: '#3e424e' },
  snow: { hex: '#f9fefe' },
  bookshelf: { hex: '#7c5d3a' },
  chest: { hex: '#9c7134' },
  barrel: { hex: '#7d5f3d' },
  crafting_table: { hex: '#8a623c' },
  furnace: { hex: '#767676' },
  anvil: { hex: '#444444' },
  iron_ore: { hex: '#877f78' },
  deepslate_iron_ore: { hex: '#5d5b58' },
  coal_ore: { hex: '#6b6b6b' },
  gold_ore: { hex: '#92886a' },
  diamond_ore: { hex: '#7c9a9b' },
  emerald_ore: { hex: '#6f927a' },
  redstone_ore: { hex: '#8c6966' },
  lapis_ore: { hex: '#657390' },
  copper_ore: { hex: '#897a6b' },
  nether_quartz_ore: { hex: '#7e4d47' },
  nether_gold_ore: { hex: '#7c4536' },
  ancient_debris: { hex: '#5e433a' },
  sponge: { hex: '#c3c04a' },
  wet_sponge: { hex: '#a4a441' },
  tnt: { hex: '#c43e2d' },
  scaffolding: { hex: '#c9a65e' },
  copper_grate: { hex: '#b86446' },
  chiseled_stone_bricks: { hex: '#777677' },
  chiseled_deepslate: { hex: '#3a3a3c' },
  chiseled_sandstone: { hex: '#d8cb9b' },
  chiseled_red_sandstone: { hex: '#ba631d' },
  chiseled_quartz_block: { hex: '#ebe5de' },
  chiseled_tuff: { hex: '#61645e' },
  chiseled_tuff_bricks: { hex: '#61645e' },
  quartz_pillar: { hex: '#ebe5de' },
  quartz_bricks: { hex: '#e7e1d9' },
  purpur_pillar: { hex: '#ab7eab' },
  smooth_stone_slab: { hex: '#9f9f9f' },
  stone_brick_stairs: { hex: '#7a797a' },
  cobblestone_stairs: { hex: '#7f7f7f' },
  deepslate_brick_stairs: { hex: '#464647' },
  deepslate_tile_stairs: { hex: '#363637' },
  brick_stairs: { hex: '#966153' },
  mud_brick_stairs: { hex: '#89674f' },
  red_nether_brick_stairs: { hex: '#450709' },
  nether_brick_stairs: { hex: '#2c151a' },
  cobbled_deepslate_stairs: { hex: '#4d4d50' },
  polished_blackstone_brick_stairs: { hex: '#302b32' },
  tuff_brick_stairs: { hex: '#62655f' },
};

for (const [k, v] of Object.entries(EXTRA_BLOCK_STYLES)) {
  if (!EXACT_BLOCK_STYLES.has(k)) EXACT_BLOCK_STYLES.set(k, v);
}

const SUFFIX_RE =
  /_(stairs|slab|wall|fence_gate|fence|button|pressure_plate|trapdoor|door|carpet|pane|sign|hanging_sign|wall_hanging_sign|wall_sign|bed|banner|wall_banner|candle|pillar|wood)$/;

const blockStyleCache = new Map<string, ResolvedBlockStyle | null>();

function resolveBlockStyle(rawState: string): ResolvedBlockStyle | null {
  const cached = blockStyleCache.get(rawState);
  if (cached !== undefined) return cached;

  let name = rawState.split('[')[0].trim().toLowerCase();
  const colonIdx = name.indexOf(':');
  const namespace = colonIdx >= 0 ? name.slice(0, colonIdx) : 'minecraft';
  if (colonIdx >= 0) name = name.slice(colonIdx + 1);

  if (!name || (namespace === 'minecraft' && SKIP_BLOCKS.has(name)) || name === 'air' || name === 'cave_air' || name === 'void_air') {
    blockStyleCache.set(rawState, null);
    return null;
  }

  let found = EXACT_BLOCK_STYLES.get(name);
  if (!found && name.startsWith('waxed_')) {
    found = EXACT_BLOCK_STYLES.get(name.slice(6));
  }
  if (!found) {
    // Handle e.g. oak_stairs -> oak_planks, cobblestone_slab -> cobblestone, brick_wall -> bricks
    const base = name.replace(SUFFIX_RE, '');
    found =
      EXACT_BLOCK_STYLES.get(base) ||
      EXACT_BLOCK_STYLES.get(`${base}s`) ||
      EXACT_BLOCK_STYLES.get(`${base}_planks`) ||
      EXACT_BLOCK_STYLES.get(`${base}_block`) ||
      EXACT_BLOCK_STYLES.get(`${base}_stained_glass`) ||
      EXACT_BLOCK_STYLES.get(base.replace(/^stripped_/, ''));
  }
  if (!found) {
    // Keyword fallbacks for exotic/modded blocks
    if (name.includes('glass')) found = { hex: '#d8f1f8', transparent: true };
    else if (name.includes('water')) found = { hex: '#3f76e4', transparent: true };
    else if (name.includes('lava')) found = { hex: '#d96518', emissive: true };
    else if (name.includes('leaves') || name.includes('foliage')) found = { hex: '#528024' };
    else if (name.includes('moss')) found = { hex: '#596d2d' };
    else if (name.includes('grass')) found = { hex: '#729044' };
    else if (name.includes('deepslate')) found = { hex: '#4d4d50' };
    else if (name.includes('blackstone')) found = { hex: '#2e2930' };
    else if (name.includes('sandstone')) found = { hex: '#d8cb9b' };
    else if (name.includes('sand')) found = { hex: '#dbcfa3' };
    else if (name.includes('quartz') || name.includes('calcite') || name.includes('snow')) found = { hex: '#eae6e0' };
    else if (name.includes('brick')) found = { hex: '#8b6458' };
    else if (name.includes('stone') || name.includes('cobble') || name.includes('andesite')) found = { hex: '#7f7f7f' };
    else if (name.includes('oak') || name.includes('wood') || name.includes('plank') || name.includes('log')) found = { hex: '#987448' };
    else if (name.includes('dirt') || name.includes('mud')) found = { hex: '#7c583c' };
    else if (name.includes('copper')) found = { hex: '#b66c50' };
    else if (name.includes('glow') || name.includes('lamp') || name.includes('lantern') || name.includes('torch')) found = { hex: '#e8bd68', emissive: true };
    else found = { hex: '#8c8c90' };
  }

  blockStyleCache.set(rawState, found);
  return found;
}

// ============================================================
// Legacy Numeric Block ID Mapping (MCEdit .schematic 1.12.2)
// ============================================================
const WOOL_HEX = [
  '#e9ecec', '#f07613', '#bd44b3', '#3aaad9', '#f8c527', '#70b919', '#ed8dac', '#3e4447',
  '#8e8e86', '#158991', '#792aac', '#35399d', '#724728', '#546d1b', '#a02722', '#141519',
];
const TERRACOTTA_HEX = [
  '#d1b2a1', '#a15325', '#95586c', '#716c89', '#ba8523', '#677534', '#a14e4e', '#392a23',
  '#876a61', '#565b5b', '#764656', '#4a3b5b', '#4d3323', '#4c532a', '#8f3d2e', '#251610',
];
const GLASS_HEX = [
  '#f0f0f0', '#d87f33', '#b24cd8', '#6699d8', '#e5e533', '#7fcc19', '#f27fa5', '#4c4c4c',
  '#999999', '#4c7f99', '#7f3fb2', '#334cb2', '#664c33', '#667f33', '#993333', '#191919',
];
const CONCRETE_HEX = [
  '#cfd5d6', '#e06101', '#a9309f', '#2389c6', '#f0af15', '#5ea918', '#d5658e', '#36393d',
  '#7d7d73', '#157788', '#641f9c', '#2c2e8f', '#603b1f', '#495b24', '#8e2020', '#080a0f',
];

function resolveLegacyBlock(id: number, data: number): ResolvedBlockStyle | null {
  const d = data & 15;
  switch (id) {
    case 0: return null; // air
    case 1: // stone variants
      if (d === 1 || d === 2) return { hex: '#956755' }; // granite
      if (d === 3 || d === 4) return { hex: '#bcbcbc' }; // diorite
      if (d === 5 || d === 6) return { hex: '#888889' }; // andesite
      return { hex: '#7e7e7e' };
    case 2: return { hex: '#729044' }; // grass
    case 3: return { hex: d === 2 ? '#5b3f18' : '#866043' }; // dirt/podzol
    case 4: return { hex: '#7f7f7f' }; // cobblestone
    case 5: {
      const planks = ['#a2824e', '#725430', '#c0af79', '#a07350', '#a85a32', '#422b14'];
      return { hex: planks[d % planks.length] };
    }
    case 7: return { hex: '#555555' }; // bedrock
    case 8: case 9: return { hex: '#3f76e4', transparent: true }; // water
    case 10: case 11: return { hex: '#d96518', emissive: true }; // lava
    case 12: return { hex: d === 1 ? '#be6621' : '#dbcfa3' }; // sand
    case 13: return { hex: '#837f7e' }; // gravel
    case 14: return { hex: '#92886a' };
    case 15: return { hex: '#877f78' };
    case 16: return { hex: '#6b6b6b' };
    case 17: return { hex: '#6d5532' }; // log
    case 18: return { hex: '#528024' }; // leaves
    case 19: return { hex: '#c3c04a' }; // sponge
    case 20: return { hex: '#d8f1f8', transparent: true }; // glass
    case 21: return { hex: '#657390' };
    case 22: return { hex: '#1e438c' }; // lapis
    case 24: return { hex: '#d8cb9b' }; // sandstone
    case 35: return { hex: WOOL_HEX[d] }; // wool
    case 41: return { hex: '#f6d03d' }; // gold
    case 42: return { hex: '#dcdcdc' }; // iron
    case 43: case 44: return { hex: '#9f9f9f' }; // slabs
    case 45: return { hex: '#966153' }; // bricks
    case 46: return { hex: '#c43e2d' }; // tnt
    case 47: return { hex: '#7c5d3a' }; // bookshelf
    case 48: return { hex: '#6e765e' }; // mossy cobble
    case 49: return { hex: '#0f0a18' }; // obsidian
    case 50: return { hex: '#f6d16d', emissive: true }; // torch
    case 53: return { hex: '#a2824e' }; // oak stairs
    case 56: return { hex: '#7c9a9b' };
    case 57: return { hex: '#62ede4' }; // diamond
    case 67: return { hex: '#7f7f7f' }; // cobble stairs
    case 79: return { hex: '#91b9fd', transparent: true }; // ice
    case 80: return { hex: '#f9fefe' }; // snow
    case 82: return { hex: '#a0a6b3' }; // clay
    case 86: return { hex: '#c67618' }; // pumpkin
    case 87: return { hex: '#612626' }; // netherrack
    case 88: return { hex: '#513e32' }; // soul sand
    case 89: return { hex: '#d4a353', emissive: true }; // glowstone
    case 91: return { hex: '#d58a24', emissive: true }; // jack o lantern
    case 95: return { hex: GLASS_HEX[d], transparent: true }; // stained glass
    case 98: return { hex: '#7a797a' }; // stone bricks
    case 103: return { hex: '#72911e' }; // melon
    case 108: return { hex: '#966153' };
    case 109: return { hex: '#7a797a' };
    case 112: return { hex: '#2c151a' }; // nether brick
    case 121: return { hex: '#dbde9e' }; // end stone
    case 123: case 124: return { hex: '#a86b3a', emissive: d === 1 || id === 124 }; // lamp
    case 128: return { hex: '#d8cb9b' };
    case 133: return { hex: '#2acb57' }; // emerald
    case 152: return { hex: '#af1805' }; // redstone
    case 155: return { hex: '#ebe5de' }; // quartz
    case 159: return { hex: TERRACOTTA_HEX[d] }; // stained clay
    case 160: return { hex: GLASS_HEX[d], transparent: true }; // stained glass pane
    case 161: return { hex: '#5a8322' };
    case 162: return { hex: '#493924' };
    case 165: return { hex: '#6fc25a', transparent: true }; // slime
    case 168: return { hex: d === 2 ? '#335b4b' : '#639c97' }; // prismarine
    case 169: return { hex: '#b1d0c9', emissive: true }; // sea lantern
    case 170: return { hex: '#a68b0c' }; // hay
    case 171: return { hex: WOOL_HEX[d] }; // carpet
    case 172: return { hex: '#985e43' }; // terracotta
    case 173: return { hex: '#100f0f' }; // coal
    case 174: return { hex: '#8db4fa' }; // packed ice
    case 179: return { hex: '#ba631d' }; // red sandstone
    case 201: case 202: return { hex: '#a97da9' }; // purpur
    case 206: return { hex: '#dae0a2' }; // end bricks
    case 213: return { hex: '#8e3e1e', emissive: true }; // magma
    case 214: return { hex: '#720202' }; // nether wart
    case 215: return { hex: '#450709' }; // red nether brick
    case 216: return { hex: '#e5e1cf' }; // bone block
    case 251: return { hex: CONCRETE_HEX[d] }; // concrete
    case 252: return { hex: CONCRETE_HEX[d] }; // concrete powder
    default: return { hex: '#88888d' };
  }
}

// ============================================================
// Helper: Build VoxelShape & Palette
// ============================================================
function makeShapeFromVoxels(
  name: string,
  voxels: Record<string, string>,
  worldOffset: [number, number, number] = [0, 0, 0],
  voxelMaterials?: Record<string, string>
): VoxelShape | null {
  const keys = Object.keys(voxels);
  if (keys.length === 0) return null;
  const bounds = getShapeBounds(voxels);
  const pivot = integerPivotForBounds(bounds, 'bottom');
  const shape: VoxelShape = {
    id: generateId('shape'),
    name,
    visible: true,
    locked: false,
    position: [
      worldOffset[0] + pivot[0],
      worldOffset[1] + pivot[1],
      worldOffset[2] + pivot[2],
    ],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pivot,
    finish: 'matte',
    voxels,
    ...(voxelMaterials && Object.keys(voxelMaterials).length > 0 ? { voxelMaterials } : {}),
  };
  return shape;
}

function buildPaletteFromShapes(shapes: VoxelShape[]): PaletteSwatch[] {
  const freq = new Map<string, number>();
  for (const s of shapes) {
    for (const k in s.voxels) {
      const hex = s.voxels[k].toLowerCase();
      freq.set(hex, (freq.get(hex) || 0) + 1);
    }
  }
  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 64)
    .map(([hex], i) => ({
      id: generateId(`mc_pal_${i}`),
      name: hex.toUpperCase(),
      hex,
    }));
}

function finishForStyle(style: ResolvedBlockStyle): string | null {
  if (style.emissive) return 'mat_emissive';
  if (style.transparent) return 'mat_glass';
  return null;
}

// ============================================================
// NBT Inspection Helpers (case-insensitive & wrapper-tolerant)
// ============================================================
function isPlainCompound(value: unknown): value is NbtCompound {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    !(value instanceof Uint8Array) &&
    !(value instanceof Int32Array) &&
    !(value instanceof BigUint64Array)
  );
}

function getPropCI(obj: NbtCompound, key: string): NbtValue | undefined {
  if (Object.prototype.hasOwnProperty.call(obj, key)) return obj[key];
  const lower = key.toLowerCase();
  for (const k of Object.keys(obj)) {
    if (k.toLowerCase() === lower) return obj[k];
  }
  return undefined;
}

function toNum(value: NbtValue | undefined, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'bigint') return Number(value);
  return fallback;
}

function toByteArray(value: NbtValue | undefined): Uint8Array | undefined {
  if (!value) return undefined;
  if (value instanceof Uint8Array) return value;
  if (value instanceof Int32Array) {
    const out = new Uint8Array(value.length);
    for (let i = 0; i < value.length; i++) out[i] = value[i] & 0xff;
    return out;
  }
  if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'number') {
    const out = new Uint8Array(value.length);
    for (let i = 0; i < value.length; i++) out[i] = Number(value[i]) & 0xff;
    return out;
  }
  return undefined;
}

function toIntIdArray(value: NbtValue | undefined): Int32Array | number[] | undefined {
  if (!value) return undefined;
  if (value instanceof Int32Array) return value;
  if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'number') {
    return value as number[];
  }
  return undefined;
}

function isLegacyBlockIdArray(value: NbtValue | undefined): boolean {
  if (value instanceof Uint8Array) return true;
  if (value instanceof Int32Array) return true;
  if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'number') return true;
  return false;
}

const SKIP_WRAPPER_KEYS = new Set([
  'regions',
  'palette',
  'blockpalette',
  'metadata',
  'entities',
  'tileentities',
  'blockentities',
]);

function collectCandidateCompounds(root: NbtCompound): NbtCompound[] {
  const candidates: NbtCompound[] = [root];
  const seen = new Set<NbtCompound>([root]);

  const queue: Array<{ comp: NbtCompound; depth: number }> = [{ comp: root, depth: 0 }];
  while (queue.length > 0) {
    const { comp, depth } = queue.shift()!;
    if (depth >= 2) continue;
    for (const [key, val] of Object.entries(comp)) {
      if (!isPlainCompound(val) || seen.has(val)) continue;
      if (SKIP_WRAPPER_KEYS.has(key.toLowerCase())) continue;
      seen.add(val);
      candidates.push(val);
      queue.push({ comp: val, depth: depth + 1 });
    }
  }
  return candidates;
}

function describeNbtStructure(root: NbtCompound): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(root).slice(0, 12)) {
    if (isPlainCompound(v)) {
      const subKeys = Object.keys(v).slice(0, 8);
      parts.push(`${k}{${subKeys.join(', ')}${Object.keys(v).length > 8 ? ', …' : ''}}`);
    } else if (v instanceof Uint8Array) {
      parts.push(`${k}:bytes[${v.byteLength}]`);
    } else if (v instanceof Int32Array) {
      parts.push(`${k}:ints[${v.length}]`);
    } else if (v instanceof BigUint64Array) {
      parts.push(`${k}:longs[${v.length}]`);
    } else if (Array.isArray(v)) {
      parts.push(`${k}:list[${v.length}]`);
    } else {
      parts.push(k);
    }
  }
  if (Object.keys(root).length > 12) parts.push('…');
  return parts.join(', ') || '(empty)';
}

// ============================================================
// Format Parsers: .litematic, .schem (v1-v3), .schematic, .nbt
// ============================================================
function readLitematicEntry(
  longs: BigUint64Array,
  linearIndex: number,
  bits: number,
  mask: bigint
): number {
  const startBit = linearIndex * bits;
  const startLong = Math.floor(startBit / 64);
  const bitOffset = startBit % 64;
  if (startLong >= longs.length) return 0;
  let val = longs[startLong] >> BigInt(bitOffset);
  if (bitOffset + bits > 64 && startLong + 1 < longs.length) {
    val |= longs[startLong + 1] << BigInt(64 - bitOffset);
  }
  return Number(val & mask);
}

function parseLitematicRoot(root: NbtCompound, fallbackName: string): VoxelModel {
  const metadata = isPlainCompound(getPropCI(root, 'Metadata'))
    ? (getPropCI(root, 'Metadata') as NbtCompound)
    : {};
  const metaName = getPropCI(metadata, 'Name');
  const modelName = typeof metaName === 'string' && metaName.trim() ? metaName.trim() : fallbackName;
  const regionsObj = getPropCI(root, 'Regions');
  if (!isPlainCompound(regionsObj)) throw new Error('Invalid .litematic file: missing Regions tag.');

  const shapes: VoxelShape[] = [];
  for (const [regionName, rawRegion] of Object.entries(regionsObj)) {
    if (!isPlainCompound(rawRegion)) continue;
    const pos = isPlainCompound(getPropCI(rawRegion, 'Position'))
      ? (getPropCI(rawRegion, 'Position') as NbtCompound)
      : { x: 0, y: 0, z: 0 };
    const size = isPlainCompound(getPropCI(rawRegion, 'Size'))
      ? (getPropCI(rawRegion, 'Size') as NbtCompound)
      : { x: 0, y: 0, z: 0 };
    const rawSx = toNum(getPropCI(size, 'x'), 0);
    const rawSy = toNum(getPropCI(size, 'y'), 0);
    const rawSz = toNum(getPropCI(size, 'z'), 0);
    const sx = Math.abs(rawSx);
    const sy = Math.abs(rawSy);
    const sz = Math.abs(rawSz);
    if (sx <= 0 || sy <= 0 || sz <= 0) continue;

    // Litematica allows negative sizes (mirroring backward from Position)
    const minX = toNum(getPropCI(pos, 'x'), 0) + (rawSx < 0 ? rawSx + 1 : 0);
    const minY = toNum(getPropCI(pos, 'y'), 0) + (rawSy < 0 ? rawSy + 1 : 0);
    const minZ = toNum(getPropCI(pos, 'z'), 0) + (rawSz < 0 ? rawSz + 1 : 0);

    const paletteList = getPropCI(rawRegion, 'BlockStatePalette');
    const blockStates = getPropCI(rawRegion, 'BlockStates');
    if (!Array.isArray(paletteList) || !(blockStates instanceof BigUint64Array) || paletteList.length === 0) {
      continue;
    }

    const resolvedPalette = paletteList.map((entry) => {
      if (!isPlainCompound(entry)) return null;
      const name = getPropCI(entry, 'Name');
      return resolveBlockStyle(typeof name === 'string' ? name : 'minecraft:air');
    });

    const bits = Math.max(2, Math.ceil(Math.log2(Math.max(2, paletteList.length))));
    const mask = (1n << BigInt(bits)) - 1n;
    const volume = sx * sy * sz;
    const expectedTight = Math.ceil((volume * bits) / 64);
    const entriesPerLong = Math.floor(64 / bits);
    const expectedPadded = Math.ceil(volume / entriesPerLong);
    const usePadded =
      expectedPadded !== expectedTight && blockStates.length === expectedPadded;

    const voxels: Record<string, string> = {};
    const voxelMaterials: Record<string, string> = {};
    let idx = 0;
    for (let y = 0; y < sy; y++) {
      for (let z = 0; z < sz; z++) {
        for (let x = 0; x < sx; x++) {
          const cur = idx++;
          let pIdx: number;
          if (usePadded) {
            const longIdx = Math.floor(cur / entriesPerLong);
            const bitOffset = (cur % entriesPerLong) * bits;
            pIdx =
              longIdx < blockStates.length
                ? Number((blockStates[longIdx] >> BigInt(bitOffset)) & mask)
                : 0;
          } else {
            pIdx = readLitematicEntry(blockStates, cur, bits, mask);
          }
          const style = resolvedPalette[pIdx];
          if (!style) continue;
          const key = `${x},${y},${z}`;
          voxels[key] = style.hex;
          const fin = finishForStyle(style);
          if (fin) voxelMaterials[key] = fin;
        }
      }
    }

    const shape = makeShapeFromVoxels(
      regionName || modelName,
      voxels,
      [minX, minY, minZ],
      voxelMaterials
    );
    if (shape) shapes.push(shape);
  }

  if (shapes.length === 0) {
    throw new Error('The .litematic file contains no solid blocks.');
  }

  // Re-center scene min Y to 0 so imported schematics sit cleanly on the ground grid
  let globalMinX = Infinity, globalMinY = Infinity, globalMinZ = Infinity;
  for (const s of shapes) {
    const b = getShapeBounds(s.voxels);
    globalMinX = Math.min(globalMinX, s.position[0] - s.pivot[0] + b.min[0]);
    globalMinY = Math.min(globalMinY, s.position[1] - s.pivot[1] + b.min[1]);
    globalMinZ = Math.min(globalMinZ, s.position[2] - s.pivot[2] + b.min[2]);
  }
  for (const s of shapes) {
    s.position = [s.position[0] - globalMinX, s.position[1] - globalMinY, s.position[2] - globalMinZ];
  }

  return {
    version: 1,
    id: generateId('model'),
    name: modelName,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    palette: buildPaletteFromShapes(shapes),
    shapes,
    groups: [],
  };
}

function decodeVarIntBlockStream(
  data: Uint8Array,
  width: number,
  height: number,
  length: number,
  idToStyle: (ResolvedBlockStyle | null)[],
  rawBytesFallback = false
): { voxels: Record<string, string>; voxelMaterials: Record<string, string> } {
  const voxels: Record<string, string> = {};
  const voxelMaterials: Record<string, string> = {};
  const volume = width * height * length;
  let offset = 0;

  if (rawBytesFallback) {
    for (let i = 0; i < volume && i < data.byteLength; i++) {
      const style = idToStyle[data[i]];
      if (!style) continue;
      const x = i % width;
      const rem = Math.floor(i / width);
      const z = rem % length;
      const y = Math.floor(rem / length);
      const key = `${x},${y},${z}`;
      voxels[key] = style.hex;
      const fin = finishForStyle(style);
      if (fin) voxelMaterials[key] = fin;
    }
    return { voxels, voxelMaterials };
  }

  for (let i = 0; i < volume && offset < data.byteLength; i++) {
    let numRead = 0;
    let pIdx = 0;
    let b = 0;
    do {
      b = data[offset++];
      pIdx = (pIdx | ((b & 0x7f) << (7 * numRead))) >>> 0;
      numRead++;
      if (numRead > 5) break;
    } while ((b & 0x80) !== 0 && offset < data.byteLength);

    const style = pIdx < idToStyle.length ? idToStyle[pIdx] : null;
    if (!style) continue;
    const x = i % width;
    const rem = Math.floor(i / width);
    const z = rem % length;
    const y = Math.floor(rem / length);
    const key = `${x},${y},${z}`;
    voxels[key] = style.hex;
    const fin = finishForStyle(style);
    if (fin) voxelMaterials[key] = fin;
  }

  return { voxels, voxelMaterials };
}

function decodeDirectIntBlockStream(
  data: Int32Array | number[],
  width: number,
  height: number,
  length: number,
  idToStyle: (ResolvedBlockStyle | null)[]
): { voxels: Record<string, string>; voxelMaterials: Record<string, string> } {
  const voxels: Record<string, string> = {};
  const voxelMaterials: Record<string, string> = {};
  const volume = width * height * length;
  for (let i = 0; i < volume && i < data.length; i++) {
    const pIdx = Number(data[i]);
    const style = pIdx >= 0 && pIdx < idToStyle.length ? idToStyle[pIdx] : null;
    if (!style) continue;
    const x = i % width;
    const rem = Math.floor(i / width);
    const z = rem % length;
    const y = Math.floor(rem / length);
    const key = `${x},${y},${z}`;
    voxels[key] = style.hex;
    const fin = finishForStyle(style);
    if (fin) voxelMaterials[key] = fin;
  }
  return { voxels, voxelMaterials };
}

function extractSpongePaletteAndData(sch: NbtCompound): {
  paletteObj?: NbtCompound;
  blockData?: Uint8Array;
  directIntData?: Int32Array | number[];
} {
  const blocksVal = getPropCI(sch, 'Blocks');
  const blocksObj = isPlainCompound(blocksVal) ? blocksVal : undefined;

  const rawPalette =
    (blocksObj && (getPropCI(blocksObj, 'Palette') ?? getPropCI(blocksObj, 'BlockPalette'))) ??
    getPropCI(sch, 'Palette') ??
    getPropCI(sch, 'BlockPalette');
  const paletteObj = isPlainCompound(rawPalette) ? rawPalette : undefined;

  const rawData =
    (blocksObj && (getPropCI(blocksObj, 'Data') ?? getPropCI(blocksObj, 'BlockData'))) ??
    getPropCI(sch, 'BlockData') ??
    (!blocksObj && paletteObj ? getPropCI(sch, 'Data') : undefined);
  const directIntData = toIntIdArray(rawData);
  const blockData = rawData instanceof Uint8Array ? rawData : undefined;

  return { paletteObj, blockData, directIntData };
}

function parseSpongeSchemRoot(sch: NbtCompound, fallbackName: string): VoxelModel {
  const width = toNum(getPropCI(sch, 'Width'), 0);
  const height = toNum(getPropCI(sch, 'Height'), 0);
  const length = toNum(getPropCI(sch, 'Length'), 0);
  if (width <= 0 || height <= 0 || length <= 0) {
    throw new Error('Invalid .schem file: missing or zero dimensions.');
  }

  const { paletteObj, blockData, directIntData } = extractSpongePaletteAndData(sch);
  if (!paletteObj || (!blockData && !directIntData)) {
    throw new Error('Invalid .schem file: missing Palette or BlockData.');
  }

  let maxId = 0;
  for (const val of Object.values(paletteObj)) {
    const n = toNum(val, 0);
    if (n > maxId) maxId = n;
  }
  const idToStyle: (ResolvedBlockStyle | null)[] = new Array(maxId + 1).fill(null);
  for (const [state, val] of Object.entries(paletteObj)) {
    idToStyle[toNum(val, 0)] = resolveBlockStyle(state);
  }

  const volume = width * height * length;
  const { voxels, voxelMaterials } = directIntData
    ? decodeDirectIntBlockStream(directIntData, width, height, length, idToStyle)
    : decodeVarIntBlockStream(
        blockData!,
        width,
        height,
        length,
        idToStyle,
        maxId > 127 && blockData!.byteLength === volume
      );
  const metadata = isPlainCompound(getPropCI(sch, 'Metadata'))
    ? (getPropCI(sch, 'Metadata') as NbtCompound)
    : {};
  const metaName = getPropCI(metadata, 'Name');
  const modelName = typeof metaName === 'string' && metaName.trim() ? metaName.trim() : fallbackName;
  const shape = makeShapeFromVoxels(modelName, voxels, [0, 0, 0], voxelMaterials);
  if (!shape) throw new Error('The .schem file contains no solid blocks.');

  return {
    version: 1,
    id: generateId('model'),
    name: modelName,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    palette: buildPaletteFromShapes([shape]),
    shapes: [shape],
    groups: [],
  };
}

function parseLegacySchematicRoot(comp: NbtCompound, fallbackName: string): VoxelModel {
  const width = toNum(getPropCI(comp, 'Width'), 0);
  const height = toNum(getPropCI(comp, 'Height'), 0);
  const length = toNum(getPropCI(comp, 'Length'), 0);
  const rawBlocks =
    getPropCI(comp, 'Blocks') ?? getPropCI(comp, 'BlockIDs') ?? getPropCI(comp, 'BlockIds');
  const directBlockIds = toIntIdArray(rawBlocks);
  const byteBlocks = rawBlocks instanceof Uint8Array ? rawBlocks : undefined;
  const data = toByteArray(
    getPropCI(comp, 'Data') ?? getPropCI(comp, 'BlockData') ?? getPropCI(comp, 'Meta')
  );
  const addBlocks = toByteArray(getPropCI(comp, 'AddBlocks') ?? getPropCI(comp, 'Add'));

  if ((!byteBlocks && !directBlockIds) || width <= 0 || height <= 0 || length <= 0) {
    throw new Error('Invalid .schematic file: missing Blocks or dimensions.');
  }

  const voxels: Record<string, string> = {};
  const voxelMaterials: Record<string, string> = {};
  const volume = width * height * length;
  const blockCount = directBlockIds ? directBlockIds.length : byteBlocks!.byteLength;
  for (let i = 0; i < volume && i < blockCount; i++) {
    let id = directBlockIds ? Number(directBlockIds[i]) : byteBlocks![i];
    if (!directBlockIds && addBlocks) {
      const addByte = addBlocks[i >> 1] || 0;
      const high = (i & 1) === 0 ? addByte & 0x0f : (addByte >> 4) & 0x0f;
      id |= high << 8;
    }
    const meta = data && i < data.byteLength ? data[i] : 0;
    const style = resolveLegacyBlock(id, meta);
    if (!style) continue;
    const x = i % width;
    const rem = Math.floor(i / width);
    const z = rem % length;
    const y = Math.floor(rem / length);
    const key = `${x},${y},${z}`;
    voxels[key] = style.hex;
    const fin = finishForStyle(style);
    if (fin) voxelMaterials[key] = fin;
  }

  const shape = makeShapeFromVoxels(fallbackName, voxels, [0, 0, 0], voxelMaterials);
  if (!shape) throw new Error('The .schematic file contains no solid blocks.');

  return {
    version: 1,
    id: generateId('model'),
    name: fallbackName,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    palette: buildPaletteFromShapes([shape]),
    shapes: [shape],
    groups: [],
  };
}

function parseVanillaStructureRoot(comp: NbtCompound, fallbackName: string): VoxelModel {
  let rawPalette = getPropCI(comp, 'palette');
  if (!Array.isArray(rawPalette)) {
    const palettes = getPropCI(comp, 'palettes');
    if (Array.isArray(palettes) && Array.isArray(palettes[0])) {
      rawPalette = palettes[0];
    }
  }
  const rawBlocks = getPropCI(comp, 'blocks');
  if (!Array.isArray(rawPalette) || !Array.isArray(rawBlocks)) {
    throw new Error('Invalid structure NBT file: missing palette or blocks list.');
  }

  const resolvedPalette = rawPalette.map((entry) => {
    if (!isPlainCompound(entry)) return null;
    const name = getPropCI(entry, 'Name');
    return resolveBlockStyle(typeof name === 'string' ? name : 'minecraft:air');
  });

  const voxels: Record<string, string> = {};
  const voxelMaterials: Record<string, string> = {};
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  const placed: Array<{ x: number; y: number; z: number; style: ResolvedBlockStyle }> = [];

  for (const entry of rawBlocks) {
    if (!isPlainCompound(entry)) continue;
    const stateIdx = toNum(getPropCI(entry, 'state'), -1);
    const style = stateIdx >= 0 ? resolvedPalette[stateIdx] : null;
    if (!style) continue;
    const pos = getPropCI(entry, 'pos');
    if (!Array.isArray(pos) && !(pos instanceof Int32Array)) continue;
    if (pos.length < 3) continue;
    const x = Math.round(toNum(pos[0] as NbtValue, 0));
    const y = Math.round(toNum(pos[1] as NbtValue, 0));
    const z = Math.round(toNum(pos[2] as NbtValue, 0));
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    placed.push({ x, y, z, style });
  }

  if (placed.length === 0) {
    throw new Error('The structure NBT file contains no solid blocks.');
  }

  for (const p of placed) {
    const key = `${p.x - minX},${p.y - minY},${p.z - minZ}`;
    voxels[key] = p.style.hex;
    const fin = finishForStyle(p.style);
    if (fin) voxelMaterials[key] = fin;
  }

  const shape = makeShapeFromVoxels(fallbackName, voxels, [0, 0, 0], voxelMaterials);
  if (!shape) throw new Error('The structure NBT file contains no solid blocks.');

  return {
    version: 1,
    id: generateId('model'),
    name: fallbackName,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    palette: buildPaletteFromShapes([shape]),
    shapes: [shape],
    groups: [],
  };
}

/**
 * Parses a Minecraft `.litematic` (v4-v7), `.schem` (Sponge v1-v3),
 * legacy `.schematic` (MCEdit/WorldEdit 1.12.2, including wrapped compounds),
 * or vanilla/Create structure `.nbt` file into a voxlshape VoxelModel.
 */
export async function parseMinecraftSchematicBuffer(
  buffer: ArrayBuffer,
  filename: string
): Promise<VoxelModel> {
  let bytes: Uint8Array = new Uint8Array(buffer);
  for (let pass = 0; pass < 3; pass++) {
    if (isGzipped(bytes)) {
      bytes = await decompressBytes(bytes, 'gzip');
    } else if (isZlibCompressed(bytes)) {
      bytes = await decompressBytes(bytes, 'deflate');
    } else {
      break;
    }
  }

  const { name: rootName, value: root } = new NbtReader(bytes).readRoot();
  const baseName =
    filename.replace(/\.(litematic|schem|schematic|nbt)$/i, '').trim() ||
    rootName.trim() ||
    'Minecraft Import';

  const candidates = collectCandidateCompounds(root);

  // 1. Litematica (.litematic)
  for (const comp of candidates) {
    if (isPlainCompound(getPropCI(comp, 'Regions'))) {
      return parseLitematicRoot(comp, baseName);
    }
  }

  // 2. Sponge Schematic v1 / v2 / v3 (.schem)
  for (const comp of candidates) {
    const { paletteObj, blockData, directIntData } = extractSpongePaletteAndData(comp);
    if (paletteObj && (blockData || directIntData)) {
      return parseSpongeSchemRoot(comp, baseName);
    }
  }

  // 3. Legacy MCEdit / WorldEdit (.schematic), including wrapped root.Schematic / Level
  for (const comp of candidates) {
    const blocksVal =
      getPropCI(comp, 'Blocks') ?? getPropCI(comp, 'BlockIDs') ?? getPropCI(comp, 'BlockIds');
    if (isLegacyBlockIdArray(blocksVal)) {
      return parseLegacySchematicRoot(comp, baseName);
    }
  }

  // 4. Vanilla Structure Block / Create mod (.nbt, sometimes renamed to .schematic)
  for (const comp of candidates) {
    const rawPalette = getPropCI(comp, 'palette') ?? getPropCI(comp, 'palettes');
    const rawBlocks = getPropCI(comp, 'blocks');
    if (Array.isArray(rawPalette) && Array.isArray(rawBlocks)) {
      return parseVanillaStructureRoot(comp, baseName);
    }
  }

  const summary = describeNbtStructure(root);
  throw new Error(
    `Unrecognized Minecraft schematic NBT structure. Root "${rootName || '(unnamed)'}" contains: [${summary}] (expected .litematic, .schem, .schematic, or structure .nbt).`
  );
}
