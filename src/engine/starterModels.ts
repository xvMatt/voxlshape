import { LibraryModelItem, PaletteSwatch, VoxelModel, VoxelShape } from '../types/voxel';
import { CURATED_PALETTES } from './paletteGenerator';
import { generateId, getShapeBounds, integerPivotForBounds, rotateShapeVoxels90, voxelKey } from './voxelMath';

function makePalette(colors: string[]): PaletteSwatch[] {
  return colors.map((hex) => ({ id: generateId('sw'), hex, locked: false }));
}

function fillBox(
  voxels: Record<string, string>,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
  color: string
) {
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        voxels[voxelKey(x, y, z)] = color;
      }
    }
  }
}

function makeShape(
  name: string,
  voxels: Record<string, string>,
  position: [number, number, number],
  finish: VoxelShape['finish'] = 'matte'
): VoxelShape {
  const b = getShapeBounds(voxels);
  return {
    id: generateId('shape'),
    name,
    visible: true,
    locked: false,
    position: [Math.round(position[0]), Math.round(position[1]), Math.round(position[2])],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pivot: integerPivotForBounds(b, 'bottom'),
    finish,
    voxels,
  };
}

/**
 * 1. Explorer Rover — Multi-shape axis-aligned hero starter model (8 movable voxel shapes)
 */
export function buildExplorerRoverModel(): VoxelModel {
  const pal = CURATED_PALETTES[0].colors; // Dieter Industrial
  const dark = '#242933';
  const slate = '#434b59';
  const bodyLight = '#e8ecf2';
  const bodyMid = '#cfd6e0';
  const orange = '#df5d2c';
  const amber = '#f08b49';
  const blue = '#4f86f7';
  const blueLight = '#89b4fa';
  const teal = '#346354';

  // Chassis Hull
  const hull: Record<string, string> = {};
  fillBox(hull, 0, 0, 0, 11, 1, 7, slate);
  fillBox(hull, 1, 2, 0, 10, 5, 7, bodyLight);
  fillBox(hull, 0, 2, 1, 11, 4, 6, bodyMid);
  fillBox(hull, 0, 3, 0, 11, 3, 0, orange);
  fillBox(hull, 0, 3, 7, 11, 3, 7, orange);
  // Front windshield / sensor bay
  fillBox(hull, 11, 3, 2, 11, 4, 5, dark);
  fillBox(hull, 11, 4, 2, 11, 4, 5, blue);
  hull[voxelKey(11, 4, 3)] = blueLight;
  // Headlights
  hull[voxelKey(11, 2, 1)] = amber;
  hull[voxelKey(11, 2, 6)] = amber;
  // Rear vents & roof deck
  fillBox(hull, 0, 2, 2, 0, 4, 5, dark);
  fillBox(hull, 2, 5, 1, 8, 5, 6, bodyLight);

  const makeWheelVoxels = () => {
    const w: Record<string, string> = {};
    fillBox(w, 0, 1, 0, 3, 2, 1, dark);
    fillBox(w, 1, 0, 0, 2, 3, 1, dark);
    fillBox(w, 1, 1, 0, 2, 2, 1, slate);
    w[voxelKey(1, 1, 1)] = orange;
    w[voxelKey(2, 2, 1)] = orange;
    return w;
  };

  const wheelFL = makeShape('Wheel Front-L', makeWheelVoxels(), [4, 0, 5], 'matte');
  const wheelFR = rotateShapeVoxels90(makeShape('Wheel Front-R', makeWheelVoxels(), [4, 0, -5], 'matte'), 'y', 2);
  const wheelRL = makeShape('Wheel Rear-L', makeWheelVoxels(), [-4, 0, 5], 'matte');
  const wheelRR = rotateShapeVoxels90(makeShape('Wheel Rear-R', makeWheelVoxels(), [-4, 0, -5], 'matte'), 'y', 2);

  // Voxel-stepped Solar Array on roof (pure integer grid!)
  const solar: Record<string, string> = {};
  fillBox(solar, 2, 0, 3, 3, 1, 3, dark);
  fillBox(solar, 0, 2, 0, 1, 2, 6, slate);
  fillBox(solar, 2, 3, 0, 3, 3, 6, slate);
  fillBox(solar, 4, 4, 0, 5, 4, 6, slate);
  fillBox(solar, 0, 2, 1, 1, 2, 5, '#243b5c');
  fillBox(solar, 2, 3, 1, 3, 3, 5, '#243b5c');
  fillBox(solar, 4, 4, 1, 5, 4, 5, '#243b5c');
  solar[voxelKey(1, 2, 2)] = blue;
  solar[voxelKey(2, 3, 3)] = blue;
  solar[voxelKey(4, 4, 4)] = blueLight;

  // Radar Dish (crisp voxel dish!)
  const dish: Record<string, string> = {};
  fillBox(dish, 1, 0, 1, 1, 2, 1, slate);
  fillBox(dish, 0, 3, 0, 2, 3, 2, bodyLight);
  dish[voxelKey(1, 3, 1)] = orange;
  dish[voxelKey(1, 4, 1)] = amber;
  dish[voxelKey(0, 4, 0)] = bodyMid;
  dish[voxelKey(2, 4, 0)] = bodyMid;
  dish[voxelKey(0, 4, 2)] = bodyMid;
  dish[voxelKey(2, 4, 2)] = bodyMid;

  // Rear Cargo Crate
  const crate: Record<string, string> = {};
  fillBox(crate, 0, 0, 0, 3, 2, 3, teal);
  fillBox(crate, 0, 2, 0, 3, 2, 3, '#4e8f77');
  crate[voxelKey(1, 1, 0)] = amber;
  crate[voxelKey(2, 1, 0)] = amber;

  return {
    version: 1,
    id: generateId('model'),
    name: 'Explorer Rover',
    shapes: [
      makeShape('Rover Chassis', hull, [0, 2, 0], 'satin'),
      wheelFL,
      wheelFR,
      wheelRL,
      wheelRR,
      makeShape('Solar Wing', solar, [-2, 8, 0], 'ceramic'),
      makeShape('Radar Turret', dish, [3, 8, -2], 'metal'),
      makeShape('Supply Crate', crate, [-4, 8, 1], 'matte'),
    ],
    palette: makePalette(pal),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * 2. Alpine Pine & Boulders — Modular axis-aligned prop
 */
export function buildAlpinePineModel(): VoxelModel {
  const pal = CURATED_PALETTES[2].colors;
  const trunkV: Record<string, string> = {};
  fillBox(trunkV, 0, 0, 0, 1, 7, 1, '#784e36');
  trunkV[voxelKey(0, 0, 0)] = '#4a3225';
  trunkV[voxelKey(1, 2, 1)] = '#4a3225';

  const makeTier = (r: number, h: number, baseCol: string, tipCol: string) => {
    const v: Record<string, string> = {};
    for (let y = 0; y < h; y++) {
      const curR = Math.max(0, r - Math.floor(y * 0.75));
      for (let x = -curR; x <= curR; x++) {
        for (let z = -curR; z <= curR; z++) {
          if (Math.abs(x) + Math.abs(z) <= curR + 1) {
            v[voxelKey(x + r, y, z + r)] = y === h - 1 ? tipCol : baseCol;
          }
        }
      }
    }
    return v;
  };

  const rock: Record<string, string> = {};
  fillBox(rock, 0, 0, 0, 3, 1, 2, '#6c7c8e');
  fillBox(rock, 1, 2, 0, 2, 2, 2, '#a4b2c0');
  rock[voxelKey(2, 2, 1)] = '#6ba87b';

  return {
    version: 1,
    id: generateId('model'),
    name: 'Alpine Pine',
    shapes: [
      makeShape('Pine Trunk', trunkV, [0, 0, 0], 'matte'),
      makeShape('Lower Boughs', makeTier(4, 4, '#2b5946', '#40805e'), [0, 4, 0], 'matte'),
      makeShape('Mid Boughs', makeTier(3, 4, '#40805e', '#6ba87b'), [0, 8, 0], 'matte'),
      makeShape('Crown Spire', makeTier(2, 4, '#6ba87b', '#a2cf9d'), [0, 11, 0], 'matte'),
      makeShape('Mossy Boulder', rock, [4, 0, 3], 'matte'),
    ],
    palette: makePalette(pal),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * 3. Kyoto Pavilion — Pure axis-aligned stepped voxel architecture
 */
export function buildKyotoShrineModel(): VoxelModel {
  const pal = CURATED_PALETTES[1].colors;

  const plinth: Record<string, string> = {};
  fillBox(plinth, 0, 0, 0, 9, 1, 9, '#69626b');
  fillBox(plinth, 1, 2, 1, 8, 2, 8, '#a39ba3');

  const pillars: Record<string, string> = {};
  fillBox(pillars, 0, 0, 0, 0, 6, 0, '#b84635');
  fillBox(pillars, 6, 0, 0, 6, 6, 0, '#b84635');
  fillBox(pillars, 0, 0, 6, 0, 6, 6, '#b84635');
  fillBox(pillars, 6, 0, 6, 6, 6, 6, '#b84635');
  fillBox(pillars, 0, 6, 0, 6, 6, 0, '#7d3328');
  fillBox(pillars, 0, 6, 6, 6, 6, 6, '#7d3328');
  fillBox(pillars, 0, 6, 0, 0, 6, 6, '#7d3328');
  fillBox(pillars, 6, 6, 0, 6, 6, 6, '#7d3328');

  // Stepped voxel gable roof
  const roof: Record<string, string> = {};
  for (let step = 0; step < 5; step++) {
    const x0 = step;
    const x1 = 10 - step;
    fillBox(roof, x0, step, 0, x1, step, 10, step === 4 ? '#211f24' : '#3d3840');
    roof[voxelKey(x0, step, 0)] = '#69626b';
    roof[voxelKey(x1, step, 0)] = '#69626b';
    roof[voxelKey(x0, step, 10)] = '#69626b';
    roof[voxelKey(x1, step, 10)] = '#69626b';
  }
  roof[voxelKey(5, 5, 0)] = '#dab786';
  roof[voxelKey(5, 5, 10)] = '#dab786';

  const lantern: Record<string, string> = {};
  fillBox(lantern, 0, 0, 0, 1, 2, 1, '#f8cfb9');
  fillBox(lantern, 0, 1, 0, 1, 1, 1, '#ef9c7c');
  lantern[voxelKey(0, 3, 0)] = '#211f24';
  lantern[voxelKey(1, 3, 1)] = '#211f24';

  return {
    version: 1,
    id: generateId('model'),
    name: 'Kyoto Pavilion',
    shapes: [
      makeShape('Stone Plinth', plinth, [0, 0, 0], 'matte'),
      makeShape('Timber Pillars', pillars, [0, 3, 0], 'satin'),
      makeShape('Tiled Roof', roof, [0, 9, 0], 'matte'),
      makeShape('Paper Lantern', lantern, [0, 5, 0], 'ceramic'),
    ],
    palette: makePalette(pal),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * 4. Hover Scout Drone — Axis-aligned voxel sci-fi drone
 */
export function buildHoverDroneModel(): VoxelModel {
  const pal = CURATED_PALETTES[4].colors;

  const core: Record<string, string> = {};
  fillBox(core, 1, 0, 0, 4, 3, 5, '#385878');
  fillBox(core, 0, 1, 1, 5, 2, 4, '#6288ab');
  fillBox(core, 2, 1, 5, 3, 2, 5, '#141e2b');
  core[voxelKey(2, 2, 5)] = '#4fc2b1';
  core[voxelKey(3, 1, 5)] = '#8de3cf';
  core[voxelKey(2, 4, 2)] = '#d64f5e';
  core[voxelKey(3, 4, 2)] = '#f2807e';

  const makeWing = (mirror: boolean) => {
    const w: Record<string, string> = {};
    for (let i = 0; i < 6; i++) {
      const x = mirror ? 5 - i : i;
      const y = Math.floor(i / 2);
      const z = Math.floor(i / 3);
      fillBox(w, x, y, z, x, y, z + 2, i >= 4 ? '#d64f5e' : '#9ec0db');
    }
    return w;
  };

  const thruster: Record<string, string> = {};
  fillBox(thruster, 0, 0, 0, 1, 1, 2, '#22364d');
  thruster[voxelKey(0, 0, 0)] = '#f5d15b';
  thruster[voxelKey(1, 1, 0)] = '#fae796';

  return {
    version: 1,
    id: generateId('model'),
    name: 'Hover Scout Drone',
    shapes: [
      makeShape('Drone Core', core, [0, 4, 0], 'satin'),
      makeShape('Port Wing', makeWing(true), [-5, 5, 0], 'ceramic'),
      makeShape('Starboard Wing', makeWing(false), [5, 5, 0], 'ceramic'),
      makeShape('Rear Thruster', thruster, [0, 5, -4], 'metal'),
    ],
    palette: makePalette(pal),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * 5. Ceramic Bonsai — Axis-aligned sculptural voxel bonsai
 */
export function buildCeramicBonsaiModel(): VoxelModel {
  const pal = CURATED_PALETTES[3].colors;

  const pot: Record<string, string> = {};
  fillBox(pot, 1, 0, 1, 6, 0, 4, '#2f5a66');
  fillBox(pot, 0, 1, 0, 7, 2, 5, '#43828f');
  fillBox(pot, 1, 2, 1, 6, 2, 4, '#4a3e40');

  const trunk: Record<string, string> = {};
  fillBox(trunk, 0, 0, 0, 1, 2, 1, '#5e2c21');
  fillBox(trunk, 1, 3, 0, 2, 4, 1, '#7a3b26');
  fillBox(trunk, 2, 5, 0, 3, 6, 1, '#91462e');

  const makePad = (w: number, d: number, col1: string, col2: string) => {
    const p: Record<string, string> = {};
    fillBox(p, 0, 0, 0, w - 1, 1, d - 1, col1);
    fillBox(p, 1, 2, 1, Math.max(1, w - 2), 2, Math.max(1, d - 2), col2);
    return p;
  };

  return {
    version: 1,
    id: generateId('model'),
    name: 'Ceramic Bonsai',
    shapes: [
      makeShape('Glazed Pot', pot, [0, 0, 0], 'ceramic'),
      makeShape('Bonsai Trunk', trunk, [0, 3, 0], 'matte'),
      makeShape('Canopy Crown', makePad(6, 5, '#c7693f', '#e3965b'), [2, 9, 0], 'matte'),
      makeShape('Side Branch Pad', makePad(4, 4, '#ab76a1', '#d1a3c3'), [-3, 6, 1], 'matte'),
    ],
    palette: makePalette(pal),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function summarizeModel(
  model: VoxelModel,
  description: string,
  accentHex: string
): LibraryModelItem {
  const voxelCount = model.shapes.reduce((acc, s) => acc + Object.keys(s.voxels).length, 0);
  return {
    id: model.id,
    name: model.name,
    category: 'Starter',
    description,
    voxelCount,
    shapeCount: model.shapes.length,
    accentHex,
    model,
  };
}

export function getStarterLibraryModels(): LibraryModelItem[] {
  return [
    summarizeModel(
      buildExplorerRoverModel(),
      '8-part expedition vehicle with stepped solar wing, radar turret, and wheels.',
      '#df5d2c'
    ),
    summarizeModel(
      buildAlpinePineModel(),
      'Modular conifer tree and mossy boulder ideal for inserting into scenes.',
      '#40805e'
    ),
    summarizeModel(
      buildKyotoShrineModel(),
      'Timber pavilion with stepped voxel gable roof and hanging paper lantern.',
      '#b84635'
    ),
    summarizeModel(
      buildHoverDroneModel(),
      'Scout drone featuring stepped ceramic wings and rear thruster module.',
      '#4fc2b1'
    ),
    summarizeModel(
      buildCeramicBonsaiModel(),
      'Sculptural bonsai in a glazed teal pot with warm autumn pads.',
      '#c7693f'
    ),
  ];
}
