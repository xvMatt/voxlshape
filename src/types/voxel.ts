export type Vec3 = [number, number, number];

export type MaterialFinish = 'matte' | 'satin' | 'ceramic' | 'metal' | 'emissive' | 'glass' | 'custom';

export interface VoxelMaterialOverrides {
  roughness?: number; // 0..1
  metalness?: number; // 0..1
  opacity?: number; // 0..1
  emissionStrength?: number; // 0..4
  clearcoat?: number; // 0..1
  ior?: number; // 1.0..2.5
  bumpStrength?: number; // 0..1
}

export interface VoxelMaterial {
  id: string;
  name: string;
  finish: MaterialFinish;
  roughness: number; // 0..1
  metalness: number; // 0..1
  opacity: number; // 0..1 (1 = opaque, <1 = glass/transparent)
  emissionStrength: number; // 0..4 (emissive glow strength using voxel color)
  clearcoat?: number; // 0..1 (lacquer/glaze layer)
  ior?: number; // 1.0..2.5 (glass index of refraction)
  bumpStrength?: number; // 0..1 (micro-bevel intensity)
}

export interface ShapeGroup {
  id: string;
  name: string;
  /** Optional parent folder/group id for nested groups (undefined = root) */
  parentId?: string;
  /** Optional world-space pivot used when rotating/animating this group in code (.vxls / Godot) */
  pivot?: Vec3;
  collapsed: boolean;
  visible: boolean;
  locked: boolean;
  /** Optional scriptable tags exported to .vxls (e.g. ["turret", "destructible"]) */
  tags?: string[];
  /** Optional custom key-value properties exported to .vxls */
  props?: Record<string, string | number | boolean>;
}

export interface VoxelShape {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  /** Optional parent folder/group id in the Outliner */
  groupId?: string;
  /** Integer world-space position of the shape pivot */
  position: Vec3;
  /** Optional local Euler rotation in radians (preserved for .vxls / external engines) */
  rotation: Vec3;
  /** Optional local scale multiplier (preserved for .vxls / external engines) */
  scale: Vec3;
  /** Integer local voxel pivot offset [px, py, pz] */
  pivot: Vec3;
  /** Material surface finish */
  finish: MaterialFinish;
  /** Sparse map of "x,y,z" -> "#rrggbb" hex color. Unlimited coordinates. */
  voxels: Record<string, string>;
  /** Optional sparse map of "x,y,z" -> materialId for per-voxel PBR finishes (glass, metal, custom roughness, etc.) */
  voxelMaterials?: Record<string, string>;
  /** Optional shape-level PBR property overrides (roughness, metalness, opacity, emission, clearcoat, ior, bump) */
  materialOverrides?: VoxelMaterialOverrides;
  /** Optional parametric recipe from + New Shape so scaling regenerates crisp geometry at the new size */
  generator?: ShapeGeneratorParams;
  /** True when user painted colors onto a parametric shape without altering its sculpted silhouette */
  generatorPainted?: boolean;
  /** Optional source shape ID when this shape is a linked/instanced copy */
  instanceOfId?: string;
  /** Optional un-modified base voxels backing the non-destructive modifier stack */
  baseVoxels?: Record<string, string>;
  /** Optional ordered non-destructive procedural modifier stack */
  modifierStack?: AppliedModifierEntry[];
  /** Optional scriptable tags exported to .vxls (e.g. ["wheel", "emissive"]) */
  tags?: string[];
  /** Optional custom key-value properties exported to .vxls */
  props?: Record<string, string | number | boolean>;
}

export interface PaletteSwatch {
  id: string;
  hex: string;
  locked?: boolean;
  ramp?: string;
  /** Optional opacity (0..255, defaults to 255) preserved in .vxls */
  alpha?: number;
  /** Optional per-palette surface finish override preserved in .vxls / Godot */
  finish?: MaterialFinish;
  /** Optional PBR overrides preserved in .vxls / Godot */
  roughness?: number;
  metalness?: number;
  emissionStrength?: number;
  clearcoat?: number;
  ior?: number;
}

export interface VoxelModel {
  version: 1;
  id: string;
  name: string;
  shapes: VoxelShape[];
  groups?: ShapeGroup[];
  palette: PaletteSwatch[];
  /** Optional custom & preset PBR material library for per-voxel material painting */
  materials?: VoxelMaterial[];
  /** Optional keyframe & flipbook animation clips exported to .vxls / Godot */
  animations?: VoxelAnimationClip[];
  createdAt: number;
  updatedAt: number;
}

export interface LibraryModelItem {
  id: string;
  name: string;
  category: 'Starter' | 'Saved';
  description: string;
  voxelCount: number;
  shapeCount: number;
  accentHex: string;
  thumbnail?: string;
  model: VoxelModel;
}

export type ToolMode =
  | 'select'
  | 'add'
  | 'erase'
  | 'paint'
  | 'noise_paint'
  | 'spray'
  | 'shade'
  | 'bucket'
  | 'extrude'
  | 'box_drag'
  | 'line_drag'
  | 'cylinder_drag'
  | 'sphere_drag'
  | 'stamp'
  | 'magic_wand'
  | 'box_select'
  | 'measure'
  | 'eyedropper';

export type TransformMode = 'translate' | 'rotate' | 'scale';

export type TransformSpace = 'world' | 'local';

export type BrushTip = 'cube' | 'sphere' | 'diamond' | 'disk';

export interface SymmetryAxes {
  x: boolean;
  y: boolean;
  z: boolean;
}

export type BrushColorMode = 'auto' | 'custom';
export type BrushPaintTarget = 'color' | 'material' | 'both';

export interface BrushSettings {
  size: number; // 1..9
  tip: BrushTip;
  sprayDensity: number; // 0.1..1.0
  noiseVariance: number; // 0.05..0.5
  shadeStrength: number; // 0.05..0.35
  shadeMode: 'lighten' | 'darken';
  symmetry: SymmetryAxes;
  /** Optional rotational/radial symmetry fold count around the shape pivot Y axis (1 = off, 2/3/4/6/8) */
  radialSymmetry?: number;
  /** 'auto' = Active Color (+ subtle variations for Noise/Spray); 'custom' = pick from brushColors list */
  colorMode: BrushColorMode;
  /** User-selected mix of colors used when colorMode === 'custom' (or multi-stop gradients / scatter) */
  brushColors: string[];
  /** Paint color only, surface material only, or both at once */
  paintTarget?: BrushPaintTarget;
  /** Active material ID for per-voxel material painting (null = use shape base finish) */
  activeMaterialId?: string | null;
  /** Optional custom symmetry origin offset in local voxel coordinates (defaults to shape pivot) */
  symmetryOrigin?: Vec3;
}

export type WholeShapePaintMode =
  | 'solid'
  | 'noise'
  | 'spray'
  | 'shade'
  | 'gradient'
  | 'sunlit_ao'
  | 'palette_scatter';

export interface WholeShapePaintConfig {
  mode: WholeShapePaintMode;
  surfaceOnly: boolean;
  /** Keep each voxel's existing base hue when applying noise (great for adding texture to painted shapes) */
  noiseKeepExisting: boolean;
  gradientAxis: 'y' | 'x' | 'z' | 'radial';
  gradientEndColor: string;
  scatterScale: number; // 1 = per-voxel crisp, 2..6 = clustered organic patches
  seed: number;
}

export type LightingPreset = 'studio' | 'daylight' | 'dusk' | 'blueprint';

export interface ViewportSettings {
  showGrid: boolean;
  showVoxelEdges: boolean;
  showBoundingBox: boolean;
  ambientOcclusion: boolean;
  orthoCamera: boolean;
  lighting: LightingPreset;
  snapTranslate: number; // Always 1 voxel
  snapRotate: number; // Always 90 degrees (grid permutation)
  transformSpace: TransformSpace;
}

export type ShapePrimitiveType =
  | 'box'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'pyramid'
  | 'torus'
  | 'arch'
  | 'wedge'
  | 'stairs'
  | 'dome'
  | 'octahedron'
  | 'capsule'
  | 'star'
  | 'frame'
  | 'rock'
  | 'tree'
  | 'terrain'
  | 'building'
  | 'spiral_stairs'
  | 'bridge'
  | 'nature'
  | 'conduit'
  | 'text'
  | 'fence'
  | 'water'
  | 'prop'
  | 'island'
  | 'brick_wall'
  | 'ruin_tower'
  | 'mushroom_cluster'
  | 'crystal_cluster'
  | 'empty';

export type TreeSpecies = 'oak' | 'pine' | 'birch' | 'willow' | 'palm' | 'cherry' | 'dead';

export type TreeCanopyStyle = 'round' | 'layered' | 'drooping' | 'fronds' | 'sparse' | 'none';

export interface TreeGeneratorOptions {
  species: TreeSpecies;
  canopyStyle: TreeCanopyStyle;
  trunkHeightRatio: number;
  trunkThickness: number;
  trunkTaper: number;
  trunkCurve: number;
  rootFlare: number;
  branchCount: number;
  branchDepth: number;
  branchSpread: number;
  canopyScale: number;
  foliageDensity: number;
  leafClusterRadius: number;
  barkColor: string;
  leafColor: string;
  leafHighlightColor: string;
  colorVariation: number;
}

export type TerrainMode = 'island' | 'hills' | 'mesa' | 'crater' | 'peaks';

export interface TerrainGeneratorOptions {
  mode: TerrainMode;
  noiseScale: number; // 0.5..4
  steepness: number; // 0.2..2.0
  terracing: number; // 0 = smooth, 2..12 = steps
  undersideTaper: number; // 0.3..1.5 (floating island cone)
  waterLevel: number; // 0..0.75 (0 = disabled)
  topColor: string;
  subsoilColor: string;
  stoneColor: string;
  waterColor: string;
  colorVariation: number;
}

export type BuildingStyle = 'cottage' | 'manor' | 'pagoda' | 'tower' | 'modern';
export type BuildingWindowMode = 'lit' | 'dark' | 'open';

export interface BuildingGeneratorOptions {
  style: BuildingStyle;
  floors: number;
  roofHeightRatio: number; // 0.15..0.55
  roofOverhang: number; // 0..4
  windowMode: BuildingWindowMode;
  windowSpacing: number; // 2..8
  addDoor: boolean;
  addChimney: boolean;
  wallColor: string;
  roofColor: string;
  trimColor: string;
  windowColor: string;
}

export interface SpiralStairsGeneratorOptions {
  turns: number; // 0.25..8
  stepThickness: number; // 1..4
  pillarRadius: number; // 0..6 (0 = open core)
  railingHeight: number; // 0..8 (0 = none)
  clockwise: boolean;
  stepColor: string;
  pillarColor: string;
  railingColor: string;
}

export type BridgeStyle = 'stone_arch' | 'rope_suspension' | 'wooden_truss' | 'aqueduct';

export interface BridgeGeneratorOptions {
  style: BridgeStyle;
  archHeight: number; // 0..1 (fraction of height)
  deckThickness: number; // 1..4
  pillarCount: number; // 0..8
  railingHeight: number; // 0..6
  deckColor: string;
  pillarColor: string;
  accentColor: string;
}

export type NatureKind = 'crystal' | 'cloud' | 'bush';

export interface NatureGeneratorOptions {
  kind: NatureKind;
  count: number; // shards / puffs / lobes
  spread: number; // 0.3..1.8
  detailDensity: number; // 0..1 (flowers / base rocks / glow tips)
  baseColor: string;
  tipColor: string;
  accentColor: string;
}

export type ConduitKind = 'cable' | 'chain' | 'pipe';
export type ConduitLayout = 'span' | 'l_bend' | 'u_loop' | 'zigzag';

export interface ConduitGeneratorOptions {
  kind: ConduitKind;
  layout: ConduitLayout;
  radius: number; // 0.5..6
  sag: number; // 0..1 (gravity droop for cable/chain)
  interval: number; // flange spacing or chain link length
  primaryColor: string;
  accentColor: string;
}

export type TextExtrudeMode = 'extrude' | 'heightmap';
export type TextSourceMode = 'text' | 'image';

export interface TextGeneratorOptions {
  sourceMode: TextSourceMode;
  text: string;
  fontFamily: string;
  bold: boolean;
  extrudeMode: TextExtrudeMode;
  bevelFront: boolean;
  imageDataUrl?: string;
  imageThreshold: number; // 0.05..0.95
  frontColor: string;
  sideColor: string;
}

export type FenceKind = 'picket' | 'ranch' | 'stone_wall' | 'curtain_wall' | 'hedge' | 'cobble_path';

export interface FenceGeneratorOptions {
  kind: FenceKind;
  postSpacing: number; // 2..12
  gateGap: number; // 0 = no gate, 1..10 = center opening
  addCaps: boolean;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export type WaterKind = 'waterfall' | 'river' | 'campfire' | 'smoke';

export interface WaterGeneratorOptions {
  kind: WaterKind;
  flowWidth: number; // 0.25..1.0
  foamAmount: number; // 0..1
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export type PropKind =
  | 'table'
  | 'chair'
  | 'bed'
  | 'bookshelf'
  | 'crate'
  | 'lantern'
  | 'boat'
  | 'wheel';

export interface PropGeneratorOptions {
  kind: PropKind;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export interface ShapeGeneratorParams {
  type: ShapePrimitiveType;
  width: number;
  height: number;
  depth: number;
  hollow: boolean;
  thickness: number;
  color: string;
  gradientColor?: string;
  useGradient: boolean;
  seed: number;
  tree?: TreeGeneratorOptions;
  terrain?: TerrainGeneratorOptions;
  building?: BuildingGeneratorOptions;
  spiralStairs?: SpiralStairsGeneratorOptions;
  bridge?: BridgeGeneratorOptions;
  nature?: NatureGeneratorOptions;
  conduit?: ConduitGeneratorOptions;
  text?: TextGeneratorOptions;
  fence?: FenceGeneratorOptions;
  water?: WaterGeneratorOptions;
  prop?: PropGeneratorOptions;
}

// ============================================================
// Procedural Modifiers (Applied to Existing Voxel Shapes)
// ============================================================

export type ProceduralModifierType =
  | 'bricks'
  | 'weathering'
  | 'facade'
  | 'sculpt'
  | 'autoshade'
  | 'array'
  | 'boolean'
  | 'hollow'
  | 'deform'
  | 'outline'
  | 'pattern'
  | 'shatter'
  | 'dither'
  | 'cleanup'
  | 'symmetry'
  | 'island_taper'
  | 'flora_scatter'
  | 'terraces'
  | 'ivy_overgrow';

export interface IslandTaperModifierOptions {
  depth: number;
  roughness: number;
  stoneColor: string;
  dirtColor: string;
  vineChance: number;
  vineColor: string;
  seed: number;
}

export interface FloraScatterModifierOptions {
  density: number;
  grassHeight: number;
  grassColor: string;
  flowerChance: number;
  flowerColor: string;
  pebbleChance: number;
  pebbleColor: string;
  seed: number;
}

export interface TerracesModifierOptions {
  stepHeight: number;
  lipOverhang: boolean;
  strataStrength: number;
  bandColorA: string;
  bandColorB: string;
  seed: number;
}

export interface IvyOvergrowModifierOptions {
  coverage: number;
  climbHeight: number;
  ivyColor: string;
  mossColor: string;
  blossomChance: number;
  blossomColor: string;
  seed: number;
}

export type DeformMode = 'bend' | 'twist' | 'taper' | 'wave' | 'shear';

export interface DeformModifierOptions {
  mode: DeformMode;
  axis: 'x' | 'y' | 'z';
  strength: number; // bend/twist angle deg or amplitude/ratio
  frequency: number; // wave frequency
  keepColor: boolean;
}

export type OutlineMode = 'outline_shell' | 'edge_trim' | 'roof_cap' | 'cornice';

export interface OutlineModifierOptions {
  mode: OutlineMode;
  color: string;
  secondaryColor: string;
  thickness: number; // 1..4
  overhang: number; // 0..4 for roof_cap / cornice
  onlySilhouette: boolean; // outline shell wraps outside air
}

export type SurfacePatternKind = 'circuit' | 'rivets' | 'honeycomb' | 'checker' | 'wood_grain';

export interface PatternModifierOptions {
  kind: SurfacePatternKind;
  scale: number; // 2..12
  baseColor: string;
  accentColor: string;
  secondaryColor: string;
  relief: boolean; // 1-voxel extrude/carve
  applyWallsOnly: boolean;
  seed: number;
}

export interface ShatterModifierOptions {
  cellCount: number; // 2..28
  gap: number; // 0..6 explosion spread
  crackDarken: number; // 0..0.8
  verticalDrift: number; // 0..8
  deleteFraction: number; // 0..0.6 (turn into debris/ruin chunks)
  seed: number;
}

export type DitherMode = 'bayer_dither' | 'biome_bands' | 'directional_wash';

export interface DitherModifierOptions {
  mode: DitherMode;
  axis: 'x' | 'y' | 'z';
  colorA: string;
  colorB: string;
  colorC: string;
  colorD: string;
  bandJitter: number; // 0..0.25
  mixStrength: number; // 0..1
  preserveLuminance: boolean;
  seed: number;
}

export type CleanupMode = 'remove_specks' | 'fill_pinholes' | 'thicken';

export interface CleanupModifierOptions {
  mode: CleanupMode;
  minClusterSize: number; // 1..50 for remove_specks
  passes: number; // 1..3 for fill_pinholes / thicken
  onlyEmptyInterior: boolean;
}

export type SymmetryModMode = 'axis_mirror' | 'kaleidoscope';

export interface SymmetryModifierOptions {
  mode: SymmetryModMode;
  axis: 'x' | 'y' | 'z';
  mirrorPositiveToNegative: boolean;
  folds: number; // 4, 6, 8, 12 for kaleidoscope
  gapOffset: number; // optional spacing at mirror plane
}

export type BooleanOperation = 'subtract' | 'union' | 'intersect';

export interface BooleanModifierOptions {
  targetShapeId: string;
  operation: BooleanOperation;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  keepTargetColor: boolean;
}

export type HollowMode = 'trim_interior' | 'shell' | 'slice_cut';

export interface HollowModifierOptions {
  mode: HollowMode;
  thickness: number;
  cutAxis: 'x' | 'y' | 'z';
  cutRatio: number; // 0..1
  cutKeepSide: 'below' | 'above';
}

export type SliceAxis = 'x' | 'y' | 'z';

export interface SliceSettings {
  enabled: boolean;
  axis: SliceAxis;
  position: number;
  invert: boolean;
}

export type BlueprintAxis = 'front' | 'side' | 'top';

export interface ReferenceBlueprint {
  id: string;
  name: string;
  axis: BlueprintAxis;
  dataUrl: string;
  opacity: number; // 0.05..1
  scale: number; // 2..200 voxels
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  visible: boolean;
}

export interface VoxelRegionSelection {
  enabled: boolean;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export type BrickPattern = 'running_bond' | 'cobble' | 'planks' | 'tiles' | 'herringbone';
export type BrickReliefMode = 'flat' | 'recessed_mortar' | 'extruded_bricks';
export type BrickApplyFaces = 'all' | 'walls_only' | 'top_only';

export interface BrickModifierOptions {
  pattern: BrickPattern;
  brickWidth: number;
  brickHeight: number;
  mortarThickness: number;
  reliefMode: BrickReliefMode;
  applyFaces: BrickApplyFaces;
  brickColor: string;
  secondaryColor: string;
  mortarColor: string;
  colorVariation: number; // 0..1
  missingChance: number; // 0..0.4
  seed: number;
}

export interface WeatheringModifierOptions {
  snowEnabled: boolean;
  snowThickness: number; // 1..6
  snowCoverage: number; // 0..1
  snowColor: string;
  icicleChance: number; // 0..1
  icicleMaxLength: number; // 1..8
  mossEnabled: boolean;
  mossCoverage: number; // 0..1
  mossColor: string;
  mossHighlightColor: string;
  vineLength: number; // 0..10
  rustEnabled: boolean;
  rustIntensity: number; // 0..1
  rustColor: string;
  erodeChance: number; // 0..0.6 (chipped corners/ruins)
  seed: number;
}

export type FacadeWindowStyle = 'rect' | 'arched' | 'slit';
export type FacadeSides = 'front' | 'front_back' | 'all_walls';

export interface FacadeModifierOptions {
  sides: FacadeSides;
  windowsEnabled: boolean;
  windowStyle: FacadeWindowStyle;
  windowWidth: number;
  windowHeight: number;
  spacingX: number;
  spacingY: number;
  carveDepth: number; // 1..4
  fillGlass: boolean;
  glassColor: string;
  frameEnabled: boolean;
  frameColor: string;
  doorEnabled: boolean;
  doorWidth: number;
  doorHeight: number;
  battlementsEnabled: boolean;
  merlonWidth: number;
  merlonHeight: number;
  cornerPillars: boolean;
  pillarColor: string;
}

export type SculptMode = 'bevel' | 'smooth' | 'roughen';

export interface SculptModifierOptions {
  mode: SculptMode;
  bevelPasses: number; // 1..4
  smoothIterations: number; // 1..5
  roughenScale: number; // 0.5..4
  roughenStrength: number; // 0.1..1
  roughenAdd: boolean;
  roughenCarve: boolean;
  seed: number;
}

export interface AutoShadeModifierOptions {
  aoStrength: number; // 0..0.6
  edgeHighlight: number; // 0..0.5
  sunStrength: number; // 0..0.5
  sunAzimuth: number; // 0..360
  sunElevation: number; // 10..85
  warmTint: number; // 0..1
  grainStrength: number; // 0..0.25
  seed: number;
}

export type ArrayMode = 'grid' | 'radial' | 'scatter';

export interface ArrayModifierOptions {
  mode: ArrayMode;
  mergeIntoSingle: boolean;
  // Grid
  countX: number;
  countY: number;
  countZ: number;
  spacingX: number;
  spacingY: number;
  spacingZ: number;
  // Radial
  radialCount: number;
  radialRadius: number;
  radialArc: number; // degrees 30..720
  radialRise: number; // spiral vertical step
  radialRotate90: boolean;
  // Scatter
  scatterCount: number;
  scatterRadius: number;
  scatterRandomYaw: boolean;
  scatterSeed: number;
}

export type PaletteHarmony =
  | 'painterly'
  | 'split_comp'
  | 'analogous'
  | 'triadic'
  | 'pastel_arch'
  | 'nordic'
  | 'sunset_dusk'
  | 'cyber_industrial'
  | 'monochrome';

export interface PaletteGeneratorConfig {
  harmony: PaletteHarmony;
  baseHue: number; // 0..360
  saturation: number; // 0..1
  contrast: number; // 0.3..1
  hueShift: number; // 0..1 (cool shadows, warm highlights)
  swatchCount: number; // 16, 24, 32
  seed: number;
}

export interface AppliedModifierEntry {
  id: string;
  type: ProceduralModifierType;
  label: string;
  enabled: boolean;
  options: Record<string, unknown>;
}

export interface StampAsset {
  id: string;
  name: string;
  voxels: Record<string, string>;
  size: Vec3;
  voxelCount: number;
  createdAt: number;
}

export interface CameraBookmark {
  id: string;
  name: string;
  position: Vec3;
  target: Vec3;
  ortho: boolean;
}

export type EnvMapPreset = 'studio' | 'warm_sun' | 'cool_sky' | 'neon_dark';

export interface RenderStudioSettings {
  sunAzimuth: number; // 0..360
  sunElevation: number; // 10..85
  customSunEnabled: boolean;
  skyGradientEnabled: boolean;
  skyTopColor: string;
  skyBottomColor: string;
  bloomEnabled: boolean;
  bloomStrength: number; // 0..1.8
  bloomThreshold: number; // 0..1
  emissiveLightsEnabled: boolean;
  showDimensionOverlay: boolean;
  exposure: number; // 0.6..1.8
  /** Procedural HDR environment reflections for glass, metal, chrome & clearcoat */
  envEnabled?: boolean;
  envIntensity?: number; // 0..2.0
  envPreset?: EnvMapPreset;
  /** Atmospheric exponential depth fog */
  fogEnabled?: boolean;
  fogColor?: string;
  fogDensity?: number; // 0.001..0.04
  /** Soft bounce fill light / GI approximation intensity */
  bounceIntensity?: number; // 0..1.5
  /** Physical glass transmission/refraction boost in Render Studio */
  glassTransmission?: number; // 0..1
  /** Depth-of-field tilt/blur look-dev for progressive photo renders */
  dofEnabled?: boolean;
  dofAmount?: number; // 0..1
  dofFocus?: number; // 0.1..1
}

export type AnimationInterpolation = 'linear' | 'easeInOut' | 'step';

export interface AnimationKeyframe {
  time: number; // seconds >= 0
  position?: Vec3;
  rotation?: Vec3; // radians
  scale?: Vec3;
  visible?: boolean;
  interp?: AnimationInterpolation;
}

export interface AnimationTrack {
  id: string;
  targetType: 'shape' | 'group';
  targetId: string;
  keyframes: AnimationKeyframe[];
}

export interface VoxelAnimationClip {
  id: string;
  name: string;
  duration: number; // seconds
  fps: number; // 12, 24, 30, 60
  loop: boolean;
  tracks: AnimationTrack[];
}

export interface VoxelSubSelection {
  shapeId: string;
  keys: string[];
}

export interface MeasurePoints {
  start: Vec3 | null;
  end: Vec3 | null;
  shapeNameStart?: string;
  shapeNameEnd?: string;
}

export interface HistoryEntryMeta {
  label: string;
  timestamp: number;
  shapeCount: number;
  voxelCount: number;
}
