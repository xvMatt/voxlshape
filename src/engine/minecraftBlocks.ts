export type MinecraftPaletteSet = 'all' | 'stone_natural' | 'concrete' | 'wool' | 'terracotta';

export interface MinecraftBlockDef {
  id: string; // e.g. "minecraft:cobblestone"
  hex: string; // average texture sRGB hex
  group: 'stone' | 'wood' | 'earth' | 'brick' | 'concrete' | 'wool' | 'terracotta' | 'mineral' | 'glass' | 'light' | 'misc';
  minDataVersion?: number; // omit for 1.20.4 and older
  gravity?: boolean;
  transparent?: boolean;
  emissive?: boolean;
}

/**
 * Curated average-color palette of full-cube Minecraft Java blocks (up to 1.21.11).
 * DataVersions:
 *  - 1.20.4 = 3700
 *  - 1.21   = 3953 (tuff bricks, chiseled tuff, copper variants)
 *  - 1.21.4 = 4189 (pale oak, pale moss, resin)
 *  - 1.21.11 = 4671
 */
export const MINECRAFT_BLOCKS: MinecraftBlockDef[] = [
  // ---- Stone & Grays ----
  { id: 'minecraft:stone', hex: '#7e7e7e', group: 'stone' },
  { id: 'minecraft:cobblestone', hex: '#7f7f7f', group: 'stone' },
  { id: 'minecraft:smooth_stone', hex: '#9f9f9f', group: 'stone' },
  { id: 'minecraft:stone_bricks', hex: '#7a797a', group: 'brick' },
  { id: 'minecraft:cracked_stone_bricks', hex: '#767576', group: 'brick' },
  { id: 'minecraft:mossy_cobblestone', hex: '#6e765e', group: 'stone' },
  { id: 'minecraft:mossy_stone_bricks', hex: '#737969', group: 'brick' },
  { id: 'minecraft:andesite', hex: '#888889', group: 'stone' },
  { id: 'minecraft:polished_andesite', hex: '#848685', group: 'stone' },
  { id: 'minecraft:diorite', hex: '#bcbcbc', group: 'stone' },
  { id: 'minecraft:polished_diorite', hex: '#c0c1c2', group: 'stone' },
  { id: 'minecraft:granite', hex: '#956755', group: 'stone' },
  { id: 'minecraft:polished_granite', hex: '#9a6a59', group: 'stone' },
  { id: 'minecraft:tuff', hex: '#6c6d66', group: 'stone' },
  { id: 'minecraft:polished_tuff', hex: '#626766', group: 'stone', minDataVersion: 3953 },
  { id: 'minecraft:tuff_bricks', hex: '#62655f', group: 'brick', minDataVersion: 3953 },
  { id: 'minecraft:calcite', hex: '#dfe0dc', group: 'stone' },
  { id: 'minecraft:dripstone_block', hex: '#866b5c', group: 'stone' },
  { id: 'minecraft:deepslate', hex: '#505052', group: 'stone' },
  { id: 'minecraft:cobbled_deepslate', hex: '#4d4d50', group: 'stone' },
  { id: 'minecraft:polished_deepslate', hex: '#484849', group: 'stone' },
  { id: 'minecraft:deepslate_bricks', hex: '#464647', group: 'brick' },
  { id: 'minecraft:deepslate_tiles', hex: '#363637', group: 'brick' },
  { id: 'minecraft:basalt', hex: '#505156', group: 'stone' },
  { id: 'minecraft:smooth_basalt', hex: '#48484e', group: 'stone' },
  { id: 'minecraft:polished_basalt', hex: '#5c5c5e', group: 'stone' },
  { id: 'minecraft:blackstone', hex: '#2a2429', group: 'stone' },
  { id: 'minecraft:polished_blackstone', hex: '#353139', group: 'stone' },
  { id: 'minecraft:polished_blackstone_bricks', hex: '#302b32', group: 'brick' },
  { id: 'minecraft:obsidian', hex: '#0f0a18', group: 'stone' },
  { id: 'minecraft:bedrock', hex: '#555555', group: 'stone' },
  { id: 'minecraft:clay', hex: '#a0a6b3', group: 'earth' },
  { id: 'minecraft:gravel', hex: '#837f7e', group: 'earth', gravity: true },

  // ---- Earth, Foliage & Natural ----
  { id: 'minecraft:dirt', hex: '#866043', group: 'earth' },
  { id: 'minecraft:coarse_dirt', hex: '#77553b', group: 'earth' },
  { id: 'minecraft:rooted_dirt', hex: '#90674c', group: 'earth' },
  { id: 'minecraft:podzol', hex: '#5b3f18', group: 'earth' },
  { id: 'minecraft:mud', hex: '#3c393c', group: 'earth' },
  { id: 'minecraft:packed_mud', hex: '#8e6a4f', group: 'earth' },
  { id: 'minecraft:mud_bricks', hex: '#89674f', group: 'brick' },
  { id: 'minecraft:moss_block', hex: '#596d2d', group: 'earth' },
  { id: 'minecraft:pale_moss_block', hex: '#6a7069', group: 'earth', minDataVersion: 4189 },
  { id: 'minecraft:grass_block', hex: '#729044', group: 'earth' },
  { id: 'minecraft:hay_block', hex: '#a68b0c', group: 'earth' },
  { id: 'minecraft:moss_carpet', hex: '#596d2d', group: 'misc' },
  { id: 'minecraft:dried_kelp_block', hex: '#343b28', group: 'earth' },
  { id: 'minecraft:melon', hex: '#72911e', group: 'earth' },
  { id: 'minecraft:pumpkin', hex: '#c67618', group: 'earth' },
  { id: 'minecraft:sand', hex: '#dbcfa3', group: 'earth', gravity: true },
  { id: 'minecraft:sandstone', hex: '#d8cb9b', group: 'stone' },
  { id: 'minecraft:smooth_sandstone', hex: '#ded2a5', group: 'stone' },
  { id: 'minecraft:cut_sandstone', hex: '#d9cc9b', group: 'stone' },
  { id: 'minecraft:red_sand', hex: '#be6621', group: 'earth', gravity: true },
  { id: 'minecraft:red_sandstone', hex: '#ba631d', group: 'stone' },
  { id: 'minecraft:smooth_red_sandstone', hex: '#b5611f', group: 'stone' },
  { id: 'minecraft:snow_block', hex: '#f9fefe', group: 'earth' },
  { id: 'minecraft:packed_ice', hex: '#8db4fa', group: 'mineral' },
  { id: 'minecraft:blue_ice', hex: '#74a7fd', group: 'mineral' },
  { id: 'minecraft:bone_block', hex: '#e5e1cf', group: 'mineral' },
  { id: 'minecraft:quartz_block', hex: '#ebe5de', group: 'mineral' },
  { id: 'minecraft:smooth_quartz', hex: '#ece6df', group: 'mineral' },
  { id: 'minecraft:end_stone', hex: '#dbde9e', group: 'stone' },
  { id: 'minecraft:end_stone_bricks', hex: '#dae0a2', group: 'brick' },
  { id: 'minecraft:bricks', hex: '#966153', group: 'brick' },
  { id: 'minecraft:resin_block', hex: '#d96318', group: 'earth', minDataVersion: 4189 },
  { id: 'minecraft:resin_bricks', hex: '#cb5918', group: 'brick', minDataVersion: 4189 },
  { id: 'minecraft:netherrack', hex: '#612626', group: 'earth' },
  { id: 'minecraft:nether_bricks', hex: '#2c151a', group: 'brick' },
  { id: 'minecraft:red_nether_bricks', hex: '#450709', group: 'brick' },
  { id: 'minecraft:crimson_nylium', hex: '#821f1f', group: 'earth' },
  { id: 'minecraft:warped_nylium', hex: '#2b7265', group: 'earth' },
  { id: 'minecraft:nether_wart_block', hex: '#720202', group: 'earth' },
  { id: 'minecraft:warped_wart_block', hex: '#167779', group: 'earth' },
  { id: 'minecraft:soul_soil', hex: '#4b392e', group: 'earth' },
  { id: 'minecraft:purpur_block', hex: '#a97da9', group: 'brick' },
  { id: 'minecraft:prismarine', hex: '#639c97', group: 'stone' },
  { id: 'minecraft:prismarine_bricks', hex: '#63ab9e', group: 'brick' },
  { id: 'minecraft:dark_prismarine', hex: '#335b4b', group: 'brick' },
  { id: 'minecraft:amethyst_block', hex: '#8561bf', group: 'mineral' },
  { id: 'minecraft:copper_block', hex: '#c06b4f', group: 'mineral' },
  { id: 'minecraft:exposed_copper', hex: '#a17d67', group: 'mineral' },
  { id: 'minecraft:weathered_copper', hex: '#6c996e', group: 'mineral' },
  { id: 'minecraft:oxidized_copper', hex: '#52a284', group: 'mineral' },
  { id: 'minecraft:gold_block', hex: '#f6d03d', group: 'mineral' },
  { id: 'minecraft:raw_gold_block', hex: '#dda92e', group: 'mineral' },
  { id: 'minecraft:iron_block', hex: '#dcdcdc', group: 'mineral' },
  { id: 'minecraft:diamond_block', hex: '#62ede4', group: 'mineral' },
  { id: 'minecraft:emerald_block', hex: '#2acb57', group: 'mineral' },
  { id: 'minecraft:lapis_block', hex: '#1e438c', group: 'mineral' },
  { id: 'minecraft:redstone_block', hex: '#af1805', group: 'mineral' },
  { id: 'minecraft:coal_block', hex: '#100f0f', group: 'mineral' },

  // ---- Wood Planks & Stripped Logs ----
  { id: 'minecraft:oak_planks', hex: '#a2824e', group: 'wood' },
  { id: 'minecraft:spruce_planks', hex: '#725430', group: 'wood' },
  { id: 'minecraft:birch_planks', hex: '#c0af79', group: 'wood' },
  { id: 'minecraft:jungle_planks', hex: '#a07350', group: 'wood' },
  { id: 'minecraft:acacia_planks', hex: '#a85a32', group: 'wood' },
  { id: 'minecraft:dark_oak_planks', hex: '#422b14', group: 'wood' },
  { id: 'minecraft:mangrove_planks', hex: '#753630', group: 'wood' },
  { id: 'minecraft:cherry_planks', hex: '#e2b2ac', group: 'wood' },
  { id: 'minecraft:bamboo_planks', hex: '#c1ad50', group: 'wood' },
  { id: 'minecraft:crimson_planks', hex: '#653046', group: 'wood' },
  { id: 'minecraft:warped_planks', hex: '#2b6863', group: 'wood' },
  { id: 'minecraft:pale_oak_planks', hex: '#e3dcd6', group: 'wood', minDataVersion: 4189 },
  { id: 'minecraft:stripped_oak_log', hex: '#b08e56', group: 'wood' },
  { id: 'minecraft:stripped_spruce_log', hex: '#735934', group: 'wood' },
  { id: 'minecraft:stripped_dark_oak_log', hex: '#493924', group: 'wood' },
  { id: 'minecraft:oak_log', hex: '#6d5532', group: 'wood' },
  { id: 'minecraft:spruce_log', hex: '#3b2611', group: 'wood' },
  { id: 'minecraft:dark_oak_log', hex: '#3c2e1a', group: 'wood' },
  { id: 'minecraft:pale_oak_log', hex: '#574e4b', group: 'wood', minDataVersion: 4189 },

  // ---- Concrete (16) ----
  { id: 'minecraft:white_concrete', hex: '#cfd5d6', group: 'concrete' },
  { id: 'minecraft:light_gray_concrete', hex: '#7d7d73', group: 'concrete' },
  { id: 'minecraft:gray_concrete', hex: '#36393d', group: 'concrete' },
  { id: 'minecraft:black_concrete', hex: '#080a0f', group: 'concrete' },
  { id: 'minecraft:brown_concrete', hex: '#603b1f', group: 'concrete' },
  { id: 'minecraft:red_concrete', hex: '#8e2020', group: 'concrete' },
  { id: 'minecraft:orange_concrete', hex: '#e06101', group: 'concrete' },
  { id: 'minecraft:yellow_concrete', hex: '#f0af15', group: 'concrete' },
  { id: 'minecraft:lime_concrete', hex: '#5ea918', group: 'concrete' },
  { id: 'minecraft:green_concrete', hex: '#495b24', group: 'concrete' },
  { id: 'minecraft:cyan_concrete', hex: '#157788', group: 'concrete' },
  { id: 'minecraft:light_blue_concrete', hex: '#2389c6', group: 'concrete' },
  { id: 'minecraft:blue_concrete', hex: '#2c2e8f', group: 'concrete' },
  { id: 'minecraft:purple_concrete', hex: '#641f9c', group: 'concrete' },
  { id: 'minecraft:magenta_concrete', hex: '#a9309f', group: 'concrete' },
  { id: 'minecraft:pink_concrete', hex: '#d5658e', group: 'concrete' },

  // ---- Wool (16) ----
  { id: 'minecraft:white_wool', hex: '#e9ecec', group: 'wool' },
  { id: 'minecraft:light_gray_wool', hex: '#8e8e86', group: 'wool' },
  { id: 'minecraft:gray_wool', hex: '#3e4447', group: 'wool' },
  { id: 'minecraft:black_wool', hex: '#141519', group: 'wool' },
  { id: 'minecraft:brown_wool', hex: '#724728', group: 'wool' },
  { id: 'minecraft:red_wool', hex: '#a02722', group: 'wool' },
  { id: 'minecraft:orange_wool', hex: '#f07613', group: 'wool' },
  { id: 'minecraft:yellow_wool', hex: '#f8c527', group: 'wool' },
  { id: 'minecraft:lime_wool', hex: '#70b919', group: 'wool' },
  { id: 'minecraft:green_wool', hex: '#546d1b', group: 'wool' },
  { id: 'minecraft:cyan_wool', hex: '#158991', group: 'wool' },
  { id: 'minecraft:light_blue_wool', hex: '#3aaad9', group: 'wool' },
  { id: 'minecraft:blue_wool', hex: '#35399d', group: 'wool' },
  { id: 'minecraft:purple_wool', hex: '#792aac', group: 'wool' },
  { id: 'minecraft:magenta_wool', hex: '#bd44b3', group: 'wool' },
  { id: 'minecraft:pink_wool', hex: '#ed8dac', group: 'wool' },

  // ---- Terracotta (17) ----
  { id: 'minecraft:terracotta', hex: '#985e43', group: 'terracotta' },
  { id: 'minecraft:white_terracotta', hex: '#d1b2a1', group: 'terracotta' },
  { id: 'minecraft:light_gray_terracotta', hex: '#876a61', group: 'terracotta' },
  { id: 'minecraft:gray_terracotta', hex: '#392a23', group: 'terracotta' },
  { id: 'minecraft:black_terracotta', hex: '#251610', group: 'terracotta' },
  { id: 'minecraft:brown_terracotta', hex: '#4d3323', group: 'terracotta' },
  { id: 'minecraft:red_terracotta', hex: '#8f3d2e', group: 'terracotta' },
  { id: 'minecraft:orange_terracotta', hex: '#a15325', group: 'terracotta' },
  { id: 'minecraft:yellow_terracotta', hex: '#ba8523', group: 'terracotta' },
  { id: 'minecraft:lime_terracotta', hex: '#677534', group: 'terracotta' },
  { id: 'minecraft:green_terracotta', hex: '#4c532a', group: 'terracotta' },
  { id: 'minecraft:cyan_terracotta', hex: '#565b5b', group: 'terracotta' },
  { id: 'minecraft:light_blue_terracotta', hex: '#716c89', group: 'terracotta' },
  { id: 'minecraft:blue_terracotta', hex: '#4a3b5b', group: 'terracotta' },
  { id: 'minecraft:purple_terracotta', hex: '#764656', group: 'terracotta' },
  { id: 'minecraft:magenta_terracotta', hex: '#95586c', group: 'terracotta' },
  { id: 'minecraft:pink_terracotta', hex: '#a14e4e', group: 'terracotta' },

  // ---- Glass (transparent) ----
  { id: 'minecraft:glass', hex: '#d8f1f8', group: 'glass', transparent: true },
  { id: 'minecraft:white_stained_glass', hex: '#f0f0f0', group: 'glass', transparent: true },
  { id: 'minecraft:light_gray_stained_glass', hex: '#999999', group: 'glass', transparent: true },
  { id: 'minecraft:gray_stained_glass', hex: '#4c4c4c', group: 'glass', transparent: true },
  { id: 'minecraft:black_stained_glass', hex: '#191919', group: 'glass', transparent: true },
  { id: 'minecraft:brown_stained_glass', hex: '#664c33', group: 'glass', transparent: true },
  { id: 'minecraft:red_stained_glass', hex: '#993333', group: 'glass', transparent: true },
  { id: 'minecraft:orange_stained_glass', hex: '#d87f33', group: 'glass', transparent: true },
  { id: 'minecraft:yellow_stained_glass', hex: '#e5e533', group: 'glass', transparent: true },
  { id: 'minecraft:lime_stained_glass', hex: '#7fcc19', group: 'glass', transparent: true },
  { id: 'minecraft:green_stained_glass', hex: '#667f33', group: 'glass', transparent: true },
  { id: 'minecraft:cyan_stained_glass', hex: '#4c7f99', group: 'glass', transparent: true },
  { id: 'minecraft:light_blue_stained_glass', hex: '#6699d8', group: 'glass', transparent: true },
  { id: 'minecraft:blue_stained_glass', hex: '#334cb2', group: 'glass', transparent: true },
  { id: 'minecraft:purple_stained_glass', hex: '#7f3fb2', group: 'glass', transparent: true },
  { id: 'minecraft:magenta_stained_glass', hex: '#b24cd8', group: 'glass', transparent: true },
  { id: 'minecraft:pink_stained_glass', hex: '#f27fa5', group: 'glass', transparent: true },

  // ---- Emissive / Light Blocks ----
  { id: 'minecraft:glowstone', hex: '#d4a353', group: 'light', emissive: true },
  { id: 'minecraft:sea_lantern', hex: '#b1d0c9', group: 'light', emissive: true },
  { id: 'minecraft:shroomlight', hex: '#f09246', group: 'light', emissive: true },
  { id: 'minecraft:ochre_froglight', hex: '#faf0bd', group: 'light', emissive: true },
  { id: 'minecraft:verdant_froglight', hex: '#d5f3d3', group: 'light', emissive: true },
  { id: 'minecraft:pearlescent_froglight', hex: '#eedbf0', group: 'light', emissive: true },
  { id: 'minecraft:crying_obsidian', hex: '#220a3f', group: 'light', emissive: true },
];

type Lab = [number, number, number];

function hexToLab(hex: string): Lab {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean.slice(0, 6);
  const n = parseInt(full, 16) || 0;
  let r = ((n >> 16) & 255) / 255;
  let g = ((n >> 8) & 255) / 255;
  let b = (n & 255) / 255;

  // sRGB -> linear
  r = r > 0.04045 ? Math.pow((r + 0.055) / 1.055, 2.4) : r / 12.92;
  g = g > 0.04045 ? Math.pow((g + 0.055) / 1.055, 2.4) : g / 12.92;
  b = b > 0.04045 ? Math.pow((b + 0.055) / 1.055, 2.4) : b / 12.92;

  // linear RGB -> XYZ (D65)
  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  const y = (r * 0.2126729 + g * 0.7151522 + b * 0.0721750) / 1.0;
  const z = (r * 0.0193339 + g * 0.1191920 + b * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function labDistSq(a: Lab, b: Lab): number {
  const dl = a[0] - b[0];
  const da = a[1] - b[1];
  const db = a[2] - b[2];
  return dl * dl + da * da + db * db;
}

export interface BlockMatcherOptions {
  paletteSet: MinecraftPaletteSet;
  dataVersion: number;
  avoidGravity: boolean;
  useGlassForTransparent: boolean;
  useLightsForEmissive: boolean;
}

export interface BlockMatcher {
  match: (hex: string, opts?: { transparent?: boolean; emissive?: boolean }) => MinecraftBlockDef;
}

export function createBlockMatcher(options: BlockMatcherOptions): BlockMatcher {
  const versionFiltered = MINECRAFT_BLOCKS.filter(
    (b) => (!b.minDataVersion || b.minDataVersion <= options.dataVersion) &&
           (!options.avoidGravity || !b.gravity)
  );

  const solidPool = versionFiltered
    .filter((b) => {
      if (b.transparent || b.emissive || b.group === 'misc') return false;
      if (options.paletteSet === 'concrete') return b.group === 'concrete';
      if (options.paletteSet === 'wool') return b.group === 'wool';
      if (options.paletteSet === 'terracotta') return b.group === 'terracotta';
      if (options.paletteSet === 'stone_natural') {
        return b.group === 'stone' || b.group === 'brick' || b.group === 'earth' || b.group === 'wood';
      }
      return true;
    })
    .map((def) => ({ def, lab: hexToLab(def.hex) }));

  const glassPool = versionFiltered
    .filter((b) => b.transparent)
    .map((def) => ({ def, lab: hexToLab(def.hex) }));

  const lightPool = versionFiltered
    .filter((b) => b.emissive)
    .map((def) => ({ def, lab: hexToLab(def.hex) }));

  const fallbackSolid = solidPool.length > 0 ? solidPool : [{ def: MINECRAFT_BLOCKS[0], lab: hexToLab(MINECRAFT_BLOCKS[0].hex) }];
  const cache = new Map<string, MinecraftBlockDef>();

  const pickNearest = (hex: string, pool: Array<{ def: MinecraftBlockDef; lab: Lab }>) => {
    const lab = hexToLab(hex);
    let best = pool[0].def;
    let bestD = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const d = labDistSq(lab, pool[i].lab);
      if (d < bestD) {
        bestD = d;
        best = pool[i].def;
      }
    }
    return best;
  };

  return {
    match: (hex, extra) => {
      const mode = extra?.emissive && options.useLightsForEmissive && lightPool.length > 0
        ? 'light'
        : extra?.transparent && options.useGlassForTransparent && glassPool.length > 0
        ? 'glass'
        : 'solid';
      const key = `${mode}:${hex.toLowerCase()}`;
      const cached = cache.get(key);
      if (cached) return cached;
      const pool = mode === 'light' ? lightPool : mode === 'glass' ? glassPool : fallbackSolid;
      const picked = pickNearest(hex, pool);
      cache.set(key, picked);
      return picked;
    },
  };
}
