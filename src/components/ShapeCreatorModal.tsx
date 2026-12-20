import React, { useMemo, useState } from 'react';
import { CustomColorInput } from './CustomColorInput';
import { X, Dices, Plus } from 'lucide-react';
import {
  BridgeGeneratorOptions,
  BuildingGeneratorOptions,
  ConduitGeneratorOptions,
  FenceGeneratorOptions,
  NatureGeneratorOptions,
  PaletteSwatch,
  PropGeneratorOptions,
  ShapeGeneratorParams,
  ShapePrimitiveType,
  SpiralStairsGeneratorOptions,
  TerrainGeneratorOptions,
  TextGeneratorOptions,
  TreeCanopyStyle,
  TreeGeneratorOptions,
  TreeSpecies,
  WaterGeneratorOptions,
} from '../types/voxel';
import {
  BRIDGE_PRESETS,
  BUILDING_PRESETS,
  CONDUIT_PRESETS,
  DEFAULT_SPIRAL_STAIRS_OPTIONS,
  DEFAULT_TEXT_OPTIONS,
  FENCE_PRESETS,
  NATURE_PRESETS,
  PROP_PRESETS,
  SHAPE_PRIMITIVES,
  TERRAIN_PRESETS,
  TREE_SPECIES_PRESETS,
  WATER_PRESETS,
} from '../engine/shapeGenerators';
import {
  InteractiveVoxelPreview3D,
  PreviewThemeColors,
} from './InteractiveVoxelPreview3D';
import { ProceduralGeneratorControls } from './ProceduralGeneratorControls';
import { measureNaturalTextAspect } from '../engine/extraGenerators';

interface ShapeCreatorModalProps {
  isOpen: boolean;
  activeColor: string;
  palette: PaletteSwatch[];
  hasSelectedShape: boolean;
  previewTheme?: PreviewThemeColors;
  onClose: () => void;
  onCreateShape: (
    params: ShapeGeneratorParams,
    placement: 'origin' | 'beside' | 'above',
    name: string
  ) => void;
}

const DEFAULT_PREVIEW_THEME: PreviewThemeColors = {
  bg: '#13161e',
  gridMajor: '#3a465c',
  gridMinor: '#232a38',
  isLight: false,
};

function ShapeIconSvg({ type }: { type: ShapePrimitiveType }) {
  const stroke = 'currentColor';
  switch (type) {
    case 'box':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M14 4 L23 9 L23 19 L14 24 L5 19 L5 9 Z" />
          <path d="M14 14 L23 9 M14 14 L5 9 M14 14 L14 24" />
        </svg>
      );
    case 'sphere':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <circle cx="14" cy="14" r="9" />
          <ellipse cx="14" cy="14" rx="9" ry="3.5" />
          <ellipse cx="14" cy="14" rx="3.5" ry="9" />
        </svg>
      );
    case 'cylinder':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <ellipse cx="14" cy="7" rx="7.5" ry="3" />
          <path d="M6.5 7 V21 A7.5 3 0 0 0 21.5 21 V7" />
        </svg>
      );
    case 'cone':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M14 4 L22 20 A8 3 0 0 1 6 20 Z" />
          <ellipse cx="14" cy="20" rx="8" ry="3" />
        </svg>
      );
    case 'pyramid':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M14 4 L23 19 L14 23 L5 19 Z" />
          <path d="M14 4 L14 23" />
        </svg>
      );
    case 'torus':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <ellipse cx="14" cy="14" rx="9.5" ry="6" />
          <ellipse cx="14" cy="14" rx="4" ry="2.3" />
        </svg>
      );
    case 'arch':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M5 23 V12 A9 9 0 0 1 23 12 V23 H18 V14 A4 4 0 0 0 10 14 V23 Z" />
        </svg>
      );
    case 'wedge':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M5 21 L23 21 L23 8 Z" />
          <path d="M23 8 L17 5 L5 18 L5 21" />
        </svg>
      );
    case 'stairs':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M5 22 H23 V7 H18 V12 H13 V17 H5 Z" />
        </svg>
      );
    case 'dome':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M5 19 A9 9 0 0 1 23 19 Z" />
          <ellipse cx="14" cy="19" rx="9" ry="3" />
        </svg>
      );
    case 'octahedron':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M14 3 L23 14 L14 25 L5 14 Z" />
          <path d="M5 14 L14 17 L23 14 M14 3 L14 25" />
        </svg>
      );
    case 'capsule':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <rect x="8.5" y="4" width="11" height="20" rx="5.5" />
          <path d="M8.5 14 H19.5" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M14 4 L16.9 10.2 L23.5 11 L18.6 15.6 L19.9 22.2 L14 19 L8.1 22.2 L9.4 15.6 L4.5 11 L11.1 10.2 Z" />
        </svg>
      );
    case 'frame':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <rect x="5" y="5" width="18" height="18" />
          <rect x="9" y="9" width="10" height="10" />
        </svg>
      );
    case 'rock':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M6 21 L4 14 L9 7 L17 6 L23 12 L22 21 Z" />
          <path d="M9 7 L14 14 L23 12 M14 14 L12 21" />
        </svg>
      );
    case 'tree':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M14 24 V14 M14 18 L10 15 M14 16 L18 13" />
          <path d="M8.5 15 A5 5 0 0 1 9 7.5 A5.5 5.5 0 0 1 19 7.5 A5 5 0 0 1 19.5 15 Z" />
        </svg>
      );
    case 'terrain':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M4 14 L10 8 L15 12 L19 9 L24 14 Z" />
          <path d="M6 14 L10 22 L14 24 L18 21 L22 14" />
        </svg>
      );
    case 'building':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M4 13 L14 5 L24 13" />
          <path d="M7 11 V23 H21 V11" />
          <path d="M12 23 V17 H16 V23" />
        </svg>
      );
    case 'spiral_stairs':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M14 4 V24" />
          <path d="M14 8 H22 M14 13 H6 M14 18 H22 M14 22 H7" />
        </svg>
      );
    case 'bridge':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M3 13 H25" />
          <path d="M5 13 V22 M23 13 V22" />
          <path d="M5 20 A9 7 0 0 1 23 20" />
          <path d="M5 13 L14 7 L23 13" />
        </svg>
      );
    case 'nature':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M14 4 L18 14 L15 23 H13 L10 14 Z" />
          <path d="M9 12 L5 10 L7 21 H12" />
          <path d="M19 12 L23 10 L21 21 H16" />
        </svg>
      );
    case 'conduit':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M5 9 Q14 22 23 9" />
          <circle cx="5" cy="9" r="2" />
          <circle cx="23" cy="9" r="2" />
        </svg>
      );
    case 'text':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M6 7 H22 M14 7 V22 M10 22 H18" />
        </svg>
      );
    case 'fence':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M6 9 L8 6 L10 9 V22 H6 Z M12 9 L14 6 L16 9 V22 H12 Z M18 9 L20 6 L22 9 V22 H18 Z" />
          <path d="M4 13 H24 M4 18 H24" />
        </svg>
      );
    case 'water':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M14 4 C14 4 7 12 7 17 A7 7 0 0 0 21 17 C21 12 14 4 14 4 Z" />
        </svg>
      );
    case 'prop':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M5 12 H23 V15 H5 Z M8 15 V23 M20 15 V23 M9 8 H19 V12" />
        </svg>
      );
    case 'island':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M4 11 L14 6 L24 11 L18 14 L14 23 L10 14 Z" />
          <path d="M4 11 L14 14 L24 11" />
        </svg>
      );
    case 'brick_wall':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M4 8 H24 V22 H4 Z M4 13 H24 M4 17.5 H24 M11 8 V13 M17 8 V13 M8 13 V17.5 M14 13 V17.5 M20 13 V17.5 M11 17.5 V22 M17 17.5 V22" />
        </svg>
      );
    case 'ruin_tower':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M8 23 V9 H11 V6 H14 V9 H17 V7 H20 V23 Z" />
          <path d="M12 23 V18 A2 2 0 0 1 16 18 V23" />
        </svg>
      );
    case 'mushroom_cluster':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M6 14 A8 7 0 0 1 22 14 Z" />
          <path d="M12 14 V22 H16 V14" />
        </svg>
      );
    case 'crystal_cluster':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M14 4 L19 13 L16 23 H12 L9 13 Z" />
          <path d="M19 13 L23 10 L21 22 H16" />
          <path d="M9 13 L5 11 L7 22 H12" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.6">
          <rect x="10" y="10" width="8" height="8" />
        </svg>
      );
  }
}

const TREE_SPECIES_LIST: TreeSpecies[] = ['oak', 'pine', 'birch', 'willow', 'palm', 'cherry', 'dead'];

const CANOPY_STYLE_OPTIONS: Array<{ id: TreeCanopyStyle; label: string }> = [
  { id: 'round', label: 'Round' },
  { id: 'layered', label: 'Pine Tiers' },
  { id: 'drooping', label: 'Willow' },
  { id: 'fronds', label: 'Palm' },
  { id: 'sparse', label: 'Bonsai' },
  { id: 'none', label: 'Bare' },
];

export const ShapeCreatorModal: React.FC<ShapeCreatorModalProps> = ({
  isOpen,
  activeColor,
  palette,
  hasSelectedShape,
  previewTheme = DEFAULT_PREVIEW_THEME,
  onClose,
  onCreateShape,
}) => {
  const [category, setCategory] = useState<'All' | 'Basic' | 'Architectural' | 'Organic & Detail'>('All');
  const [selectedType, setSelectedType] = useState<ShapePrimitiveType>('box');
  const [width, setWidth] = useState(8);
  const [height, setHeight] = useState(8);
  const [depth, setDepth] = useState(8);
  const [hollow, setHollow] = useState(false);
  const [thickness, setThickness] = useState(1);
  const [useGradient, setUseGradient] = useState(false);
  const [gradientColor, setGradientColor] = useState(palette[palette.length - 1]?.hex || '#f1f3f5');
  const [seed, setSeed] = useState(42);
  const [placement, setPlacement] = useState<'origin' | 'beside' | 'above'>('beside');
  const [customName, setCustomName] = useState('');
  const [treeOpts, setTreeOpts] = useState<TreeGeneratorOptions>(() => ({
    ...TREE_SPECIES_PRESETS.oak.options,
  }));
  const [terrainOpts, setTerrainOpts] = useState<TerrainGeneratorOptions>(() => ({
    ...TERRAIN_PRESETS.island.options,
  }));
  const [buildingOpts, setBuildingOpts] = useState<BuildingGeneratorOptions>(() => ({
    ...BUILDING_PRESETS.cottage.options,
  }));
  const [spiralOpts, setSpiralOpts] = useState<SpiralStairsGeneratorOptions>(() => ({
    ...DEFAULT_SPIRAL_STAIRS_OPTIONS,
  }));
  const [bridgeOpts, setBridgeOpts] = useState<BridgeGeneratorOptions>(() => ({
    ...BRIDGE_PRESETS.stone_arch.options,
  }));
  const [natureOpts, setNatureOpts] = useState<NatureGeneratorOptions>(() => ({
    ...NATURE_PRESETS.crystal.options,
  }));
  const [conduitOpts, setConduitOpts] = useState<ConduitGeneratorOptions>(() => ({
    ...CONDUIT_PRESETS.pipe.options,
  }));
  const [textOpts, setTextOpts] = useState<TextGeneratorOptions>(() => ({
    ...DEFAULT_TEXT_OPTIONS,
  }));
  const [fenceOpts, setFenceOpts] = useState<FenceGeneratorOptions>(() => ({
    ...FENCE_PRESETS.picket.options,
  }));
  const [waterOpts, setWaterOpts] = useState<WaterGeneratorOptions>(() => ({
    ...WATER_PRESETS.waterfall.options,
  }));
  const [propOpts, setPropOpts] = useState<PropGeneratorOptions>(() => ({
    ...PROP_PRESETS.table.options,
  }));
  const [lockTextAspect, setLockTextAspect] = useState(true);

  const activeMeta = SHAPE_PRIMITIVES.find((p) => p.type === selectedType)!;

  const isMultiColorGenerator =
    selectedType === 'tree' ||
    selectedType === 'terrain' ||
    selectedType === 'building' ||
    selectedType === 'spiral_stairs' ||
    selectedType === 'bridge' ||
    selectedType === 'nature' ||
    selectedType === 'conduit' ||
    selectedType === 'text' ||
    selectedType === 'fence' ||
    selectedType === 'water' ||
    selectedType === 'prop';

  const livePreviewParams = useMemo<ShapeGeneratorParams>(
    () => ({
      type: selectedType,
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
      depth: Math.max(1, Math.round(depth)),
      hollow: activeMeta.supportsHollow && hollow,
      thickness: Math.max(1, Math.round(thickness)),
      color: activeColor,
      gradientColor,
      useGradient,
      seed,
      tree: selectedType === 'tree' ? { ...treeOpts } : undefined,
      terrain: selectedType === 'terrain' ? { ...terrainOpts } : undefined,
      building: selectedType === 'building' ? { ...buildingOpts } : undefined,
      spiralStairs: selectedType === 'spiral_stairs' ? { ...spiralOpts } : undefined,
      bridge: selectedType === 'bridge' ? { ...bridgeOpts } : undefined,
      nature: selectedType === 'nature' ? { ...natureOpts } : undefined,
      conduit: selectedType === 'conduit' ? { ...conduitOpts } : undefined,
      text: selectedType === 'text' ? { ...textOpts } : undefined,
      fence: selectedType === 'fence' ? { ...fenceOpts } : undefined,
      water: selectedType === 'water' ? { ...waterOpts } : undefined,
      prop: selectedType === 'prop' ? { ...propOpts } : undefined,
    }),
    [
      selectedType,
      width,
      height,
      depth,
      activeMeta.supportsHollow,
      hollow,
      thickness,
      activeColor,
      gradientColor,
      useGradient,
      seed,
      treeOpts,
      terrainOpts,
      buildingOpts,
      spiralOpts,
      bridgeOpts,
      natureOpts,
      conduitOpts,
      textOpts,
      fenceOpts,
      waterOpts,
      propOpts,
    ]
  );

  if (!isOpen) return null;

  const filtered =
    category === 'All'
      ? SHAPE_PRIMITIVES
      : SHAPE_PRIMITIVES.filter((p) => p.category === category);

  const handleSelectPrimitive = (type: ShapePrimitiveType) => {
    const meta = SHAPE_PRIMITIVES.find((p) => p.type === type);
    setSelectedType(type);
    if (meta) {
      if (type === 'text') {
        const aspect = measureNaturalTextAspect(textOpts);
        const h = meta.defaultSize[1];
        setHeight(h);
        setWidth(Math.max(4, Math.round(h * aspect)));
        setDepth(meta.defaultSize[2]);
      } else {
        setWidth(meta.defaultSize[0]);
        setHeight(meta.defaultSize[1]);
        setDepth(meta.defaultSize[2]);
      }
      if (!meta.supportsHollow) setHollow(false);
    }
  };

  const handleSetDimension = (axis: 'w' | 'h' | 'd', rawVal: number) => {
    const val = Math.max(1, Math.round(rawVal) || 1);
    if (axis === 'd') {
      setDepth(val);
      return;
    }
    if (selectedType === 'text' && lockTextAspect) {
      const aspect = measureNaturalTextAspect(textOpts);
      if (axis === 'w') {
        setWidth(val);
        setHeight(Math.max(2, Math.round(val / aspect)));
      } else {
        setHeight(val);
        setWidth(Math.max(2, Math.round(val * aspect)));
      }
      return;
    }
    if (axis === 'w') setWidth(val);
    else setHeight(val);
  };

  const handleChangeTextOpts = (next: TextGeneratorOptions) => {
    setTextOpts(next);
    if (
      lockTextAspect &&
      (next.text !== textOpts.text ||
        next.fontFamily !== textOpts.fontFamily ||
        next.bold !== textOpts.bold ||
        next.sourceMode !== textOpts.sourceMode ||
        next.imageDataUrl !== textOpts.imageDataUrl)
    ) {
      const aspect = measureNaturalTextAspect(next);
      setWidth(Math.max(4, Math.round(height * aspect)));
    }
  };

  const handleSelectTreeSpecies = (species: TreeSpecies) => {
    const preset = TREE_SPECIES_PRESETS[species];
    setTreeOpts({ ...preset.options });
    setWidth(preset.defaultSize[0]);
    setHeight(preset.defaultSize[1]);
    setDepth(preset.defaultSize[2]);
  };

  const updateTree = (patch: Partial<TreeGeneratorOptions>) => {
    setTreeOpts((prev) => ({ ...prev, ...patch }));
  };

  const getDefaultShapeLabel = () => {
    if (selectedType === 'tree') return `${TREE_SPECIES_PRESETS[treeOpts.species].label} Tree`;
    if (selectedType === 'terrain') return TERRAIN_PRESETS[terrainOpts.mode].label;
    if (selectedType === 'building') return BUILDING_PRESETS[buildingOpts.style].label;
    if (selectedType === 'bridge') return BRIDGE_PRESETS[bridgeOpts.style].label;
    if (selectedType === 'nature') return NATURE_PRESETS[natureOpts.kind].label;
    if (selectedType === 'conduit') return CONDUIT_PRESETS[conduitOpts.kind].label;
    if (selectedType === 'text')
      return textOpts.sourceMode === 'image'
        ? 'Voxel Image'
        : (textOpts.text || 'Text').trim() || 'Voxel Text';
    if (selectedType === 'fence') return FENCE_PRESETS[fenceOpts.kind].label;
    if (selectedType === 'water') return WATER_PRESETS[waterOpts.kind].label;
    if (selectedType === 'prop') return PROP_PRESETS[propOpts.kind].label;
    return activeMeta.label.split(' / ')[0];
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateShape(
      livePreviewParams,
      hasSelectedShape ? placement : 'origin',
      customName.trim() || getDefaultShapeLabel()
    );
    setCustomName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-5xl bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-strong)] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)] shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-[var(--vxl-text-primary)]">Add Voxel Shape</h2>
            <p className="text-xs text-[var(--vxl-text-muted)] mt-0.5 hidden sm:block">
              Inspect and orbit the live 3D preview as you customize shapes, trees, and dimensions
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 md:grid-cols-12 overflow-y-auto md:overflow-hidden flex-1 min-h-0">
          {/* Left: Live Interactive 3D Preview + Shape Gallery */}
          <div className="md:col-span-6 flex flex-col border-b md:border-b-0 md:border-r border-[var(--vxl-border-subtle)] md:max-h-[72dvh] min-h-0">
            {/* Pinned Interactive 3D Preview Window */}
            <div className="p-3.5 sm:p-4 pb-3 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-base)]/60 shrink-0">
              <InteractiveVoxelPreview3D
                params={livePreviewParams}
                themeColors={previewTheme}
                className="w-full h-48 sm:h-56 md:h-60"
              />
            </div>

            {/* Scrollable Shape Gallery */}
            <div className="p-3.5 sm:p-4 space-y-3 md:overflow-y-auto md:flex-1 min-h-0">
              <div className="flex items-center gap-1 p-1 bg-[var(--vxl-bg-base)] rounded-lg border border-[var(--vxl-border-subtle)] overflow-x-auto no-scrollbar">
                {(['All', 'Basic', 'Architectural', 'Organic & Detail'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`flex-1 py-1 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      category === cat
                        ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                        : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {filtered.map((item) => {
                  const active = item.type === selectedType;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => handleSelectPrimitive(item.type)}
                      className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent)] text-[var(--vxl-text-primary)]'
                          : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-secondary)] hover:border-[var(--vxl-border-strong)] hover:text-[var(--vxl-text-primary)]'
                      }`}
                    >
                      <ShapeIconSvg type={item.type} />
                      <span className="text-[11px] font-medium text-center leading-tight">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Uncapped Parameters & Tree Builder */}
          <div className="md:col-span-6 p-4 space-y-4 bg-[var(--vxl-bg-surface)] md:overflow-y-auto md:max-h-[72dvh]">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--vxl-text-muted)]">Shape Name</label>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={
                  selectedType === 'tree'
                    ? `${TREE_SPECIES_PRESETS[treeOpts.species].label} Tree`
                    : activeMeta.label.split(' / ')[0]
                }
                className="w-full h-8 px-2.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-xs text-[var(--vxl-text-primary)] placeholder:text-[var(--vxl-text-muted)] focus:outline-none focus:border-[var(--vxl-accent)]"
              />
            </div>

            {/* Unlimited Integer Dimensions */}
            {selectedType !== 'empty' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--vxl-text-muted)]">
                    Dimensions (voxels)
                  </span>
                  <div className="flex items-center gap-2">
                    {selectedType === 'text' && (
                      <label className="flex items-center gap-1.5 text-[11px] text-[var(--vxl-text-secondary)] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={lockTextAspect}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setLockTextAspect(checked);
                            if (checked) {
                              const aspect = measureNaturalTextAspect(textOpts);
                              setWidth(Math.max(4, Math.round(height * aspect)));
                            }
                          }}
                          className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
                        />
                        <span>Lock aspect</span>
                      </label>
                    )}
                    <span className="text-[11px] font-mono text-[var(--vxl-text-muted)]">
                      Uncapped
                    </span>
                  </div>
                </div>

                {(
                  [
                    { axis: 'w' as const, label: 'Width (X)', val: width },
                    { axis: 'h' as const, label: 'Height (Y)', val: height },
                    { axis: 'd' as const, label: selectedType === 'text' ? 'Extrude Depth (Z)' : 'Depth (Z)', val: depth },
                  ]
                ).map((dim) => {
                  const sliderMax = Math.max(selectedType === 'text' && dim.axis === 'w' ? 160 : 128, dim.val);
                  return (
                    <div key={dim.axis} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[var(--vxl-text-secondary)]">
                          {dim.label}
                        </span>
                        <input
                          type="number"
                          min={1}
                          value={dim.val}
                          onChange={(e) => handleSetDimension(dim.axis, Number(e.target.value))}
                          className="w-20 h-6 px-1.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-right text-xs font-mono text-[var(--vxl-text-primary)] focus:outline-none focus:border-[var(--vxl-accent)]"
                        />
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={sliderMax}
                        value={dim.val}
                        onChange={(e) => handleSetDimension(dim.axis, Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Hollow / Thickness (Uncapped) */}
            {(activeMeta.supportsHollow || selectedType === 'frame') && (
              <div className="space-y-2 pt-2 border-t border-[var(--vxl-border-subtle)]">
                {activeMeta.supportsHollow && (
                  <label className="flex items-center justify-between text-xs text-[var(--vxl-text-secondary)] cursor-pointer">
                    <span>Hollow Shell</span>
                    <input
                      type="checkbox"
                      checked={hollow}
                      onChange={(e) => setHollow(e.target.checked)}
                      className="accent-[var(--vxl-accent)] w-4 h-4"
                    />
                  </label>
                )}
                {(hollow || selectedType === 'frame') && (
                  <div className="flex items-center justify-between text-xs text-[var(--vxl-text-muted)]">
                    <span>Wall Thickness</span>
                    <input
                      type="number"
                      min={1}
                      value={thickness}
                      onChange={(e) => setThickness(Math.max(1, Number(e.target.value) || 1))}
                      className="w-20 h-7 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-right font-mono text-[var(--vxl-text-primary)]"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Procedural Tree Generator Arguments */}
            {selectedType === 'tree' && (
              <div className="space-y-3 pt-2 border-t border-[var(--vxl-border-subtle)]">
                {/* Species Preset Chips */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--vxl-text-primary)]">
                      Tree Species Preset
                    </span>
                    <button
                      type="button"
                      onClick={() => setSeed(Math.floor(Math.random() * 99999))}
                      className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
                    >
                      <Dices className="w-3 h-3" /> #{seed}
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {TREE_SPECIES_LIST.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => handleSelectTreeSpecies(sp)}
                        className={`h-7 px-1.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                          treeOpts.species === sp
                            ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                            : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                        }`}
                      >
                        {TREE_SPECIES_PRESETS[sp].label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Canopy Style */}
                <div className="space-y-1">
                  <span className="text-[11px] text-[var(--vxl-text-muted)] block">Canopy Style</span>
                  <div className="grid grid-cols-3 gap-1">
                    {CANOPY_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateTree({ canopyStyle: opt.id })}
                        className={`h-6 px-1.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          treeOpts.canopyStyle === opt.id
                            ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                            : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Trunk & Branch Numeric Arguments */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Trunk Height</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(treeOpts.trunkHeightRatio * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.12}
                      max={0.94}
                      step={0.02}
                      value={treeOpts.trunkHeightRatio}
                      onChange={(e) => updateTree({ trunkHeightRatio: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Trunk Radius</span>
                      <input
                        type="number"
                        min={0.5}
                        step={0.2}
                        value={treeOpts.trunkThickness}
                        onChange={(e) =>
                          updateTree({ trunkThickness: Math.max(0.5, Number(e.target.value) || 0.5) })
                        }
                        className="w-14 h-5 px-1 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-right font-mono text-[11px] text-[var(--vxl-text-primary)]"
                      />
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={Math.max(8, treeOpts.trunkThickness)}
                      step={0.1}
                      value={treeOpts.trunkThickness}
                      onChange={(e) => updateTree({ trunkThickness: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Trunk Taper</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(treeOpts.trunkTaper * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.95}
                      step={0.05}
                      value={treeOpts.trunkTaper}
                      onChange={(e) => updateTree({ trunkTaper: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Trunk Curve</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {treeOpts.trunkCurve.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={treeOpts.trunkCurve}
                      onChange={(e) => updateTree({ trunkCurve: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Root Flare</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(treeOpts.rootFlare * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={treeOpts.rootFlare}
                      onChange={(e) => updateTree({ rootFlare: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Branches</span>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={treeOpts.branchCount}
                        onChange={(e) =>
                          updateTree({ branchCount: Math.max(0, parseInt(e.target.value, 10) || 0) })
                        }
                        className="w-14 h-5 px-1 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-right font-mono text-[11px] text-[var(--vxl-text-primary)]"
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(20, treeOpts.branchCount)}
                      step={1}
                      value={treeOpts.branchCount}
                      onChange={(e) => updateTree({ branchCount: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Sub-Branches</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        Depth {treeOpts.branchDepth}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={4}
                      step={1}
                      value={treeOpts.branchDepth}
                      onChange={(e) => updateTree({ branchDepth: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Branch Spread</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {treeOpts.branchSpread.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={2.0}
                      step={0.05}
                      value={treeOpts.branchSpread}
                      onChange={(e) => updateTree({ branchSpread: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Canopy Scale</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {treeOpts.canopyScale.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.25}
                      max={2.5}
                      step={0.05}
                      value={treeOpts.canopyScale}
                      onChange={(e) => updateTree({ canopyScale: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Leaf Density</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(treeOpts.foliageDensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.04}
                      value={treeOpts.foliageDensity}
                      onChange={(e) => updateTree({ foliageDensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Clump Radius</span>
                      <input
                        type="number"
                        min={1}
                        step={0.2}
                        value={treeOpts.leafClusterRadius}
                        onChange={(e) =>
                          updateTree({
                            leafClusterRadius: Math.max(0.8, Number(e.target.value) || 1),
                          })
                        }
                        className="w-14 h-5 px-1 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-right font-mono text-[11px] text-[var(--vxl-text-primary)]"
                      />
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={Math.max(10, treeOpts.leafClusterRadius)}
                      step={0.2}
                      value={treeOpts.leafClusterRadius}
                      onChange={(e) => updateTree({ leafClusterRadius: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Color Variation</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(treeOpts.colorVariation * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={treeOpts.colorVariation}
                      onChange={(e) => updateTree({ colorVariation: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                </div>

                {/* Bark & Foliage Colors */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <label className="flex flex-col gap-1 p-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] cursor-pointer">
                    <span className="text-[10px] text-[var(--vxl-text-muted)]">Bark Color</span>
                    <div className="flex items-center gap-1.5">
                      <CustomColorInput
                        value={treeOpts.barkColor}
                        onChange={(e) => updateTree({ barkColor: e.target.value })}
                        className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
                      />
                      <span className="text-[10px] font-mono text-[var(--vxl-text-primary)] uppercase">
                        {treeOpts.barkColor}
                      </span>
                    </div>
                  </label>

                  <label className="flex flex-col gap-1 p-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] cursor-pointer">
                    <span className="text-[10px] text-[var(--vxl-text-muted)]">Leaf Base</span>
                    <div className="flex items-center gap-1.5">
                      <CustomColorInput
                        value={treeOpts.leafColor}
                        onChange={(e) => updateTree({ leafColor: e.target.value })}
                        className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
                      />
                      <span className="text-[10px] font-mono text-[var(--vxl-text-primary)] uppercase">
                        {treeOpts.leafColor}
                      </span>
                    </div>
                  </label>

                  <label className="flex flex-col gap-1 p-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] cursor-pointer">
                    <span className="text-[10px] text-[var(--vxl-text-muted)]">Leaf Sunlit</span>
                    <div className="flex items-center gap-1.5">
                      <CustomColorInput
                        value={treeOpts.leafHighlightColor}
                        onChange={(e) => updateTree({ leafHighlightColor: e.target.value })}
                        className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
                      />
                      <span className="text-[10px] font-mono text-[var(--vxl-text-primary)] uppercase">
                        {treeOpts.leafHighlightColor}
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {/* Six New Procedural Generators (Terrain, Building, Spiral Stairs, Bridge, Nature, Conduits) */}
            <ProceduralGeneratorControls
              selectedType={selectedType}
              seed={seed}
              onRandomizeSeed={() => setSeed(Math.floor(Math.random() * 99999))}
              onApplyDefaultSize={([dw, dh, dd]) => {
                setWidth(dw);
                setHeight(dh);
                setDepth(dd);
              }}
              terrainOpts={terrainOpts}
              onChangeTerrain={setTerrainOpts}
              buildingOpts={buildingOpts}
              onChangeBuilding={setBuildingOpts}
              spiralOpts={spiralOpts}
              onChangeSpiral={setSpiralOpts}
              bridgeOpts={bridgeOpts}
              onChangeBridge={setBridgeOpts}
              natureOpts={natureOpts}
              onChangeNature={setNatureOpts}
              conduitOpts={conduitOpts}
              onChangeConduit={setConduitOpts}
              textOpts={textOpts}
              onChangeText={handleChangeTextOpts}
              fenceOpts={fenceOpts}
              onChangeFence={setFenceOpts}
              waterOpts={waterOpts}
              onChangeWater={setWaterOpts}
              propOpts={propOpts}
              onChangeProp={setPropOpts}
            />

            {/* Rock Noise Seed */}
            {selectedType === 'rock' && (
              <div className="flex items-center justify-between pt-2 border-t border-[var(--vxl-border-subtle)]">
                <span className="text-xs text-[var(--vxl-text-muted)]">Terrain Noise Seed</span>
                <button
                  type="button"
                  onClick={() => setSeed(Math.floor(Math.random() * 99999))}
                  className="h-7 px-2.5 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-mono text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Dices className="w-3.5 h-3.5" />
                  #{seed}
                </button>
              </div>
            )}

            {/* Color & Vertical Gradient (single-color primitive shapes) */}
            {!isMultiColorGenerator && (
              <div className="space-y-2 pt-2 border-t border-[var(--vxl-border-subtle)]">
                <label className="flex items-center justify-between text-xs text-[var(--vxl-text-secondary)] cursor-pointer">
                  <span>Vertical Color Gradient</span>
                  <input
                    type="checkbox"
                    checked={useGradient}
                    onChange={(e) => setUseGradient(e.target.checked)}
                    className="accent-[var(--vxl-accent)] w-4 h-4"
                  />
                </label>

                {useGradient && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--vxl-text-muted)]">Top Blend Color</span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-5 h-5 rounded border border-[var(--vxl-border-strong)]"
                        style={{ backgroundColor: activeColor }}
                        title="Base color"
                      />
                      <span className="text-[11px] text-[var(--vxl-text-muted)]">→</span>
                      <CustomColorInput
                        value={gradientColor}
                        onChange={(e) => setGradientColor(e.target.value)}
                        className="w-6 h-6 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Placement */}
            {hasSelectedShape && (
              <div className="space-y-1.5 pt-2 border-t border-[var(--vxl-border-subtle)]">
                <span className="text-xs font-medium text-[var(--vxl-text-muted)] block">
                  Placement
                </span>
                <div className="grid grid-cols-3 gap-1 p-0.5 bg-[var(--vxl-bg-base)] rounded-md border border-[var(--vxl-border-subtle)]">
                  {(
                    [
                      { id: 'beside', label: 'Beside' },
                      { id: 'above', label: 'On Top' },
                      { id: 'origin', label: 'Origin' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPlacement(p.id)}
                      className={`h-7 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                        placement === p.id
                          ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                          : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)]">
          <span className="text-xs text-[var(--vxl-text-muted)] font-mono">
            {selectedType === 'empty'
              ? '1×1×1 seed voxel'
              : `Bounds: ${width}×${height}×${depth} (${(width * height * depth).toLocaleString()} max)`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-secondary)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-8 px-4 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Shape to Model
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
