import React, { useEffect, useMemo, useState } from 'react';
import { CustomColorInput } from './CustomColorInput';
import {
  X,
  Dices,
  Wand2,
  BrickWall,
  Snowflake,
  Building2,
  Hammer,
  SunMedium,
  LayoutGrid,
  CopyPlus,
  Check,
  Eye,
  Combine,
  Scissors,
  BoxSelect,
  Waves,
  Frame,
  Cpu,
  Zap,
  Contrast,
  Sparkles,
  FlipHorizontal2,
  Mountain,
  Flower2,
  Layers,
  Sprout,
} from 'lucide-react';
import {
  ArrayMode,
  ArrayModifierOptions,
  AutoShadeModifierOptions,
  BooleanModifierOptions,
  BooleanOperation,
  BrickApplyFaces,
  BrickModifierOptions,
  BrickPattern,
  BrickReliefMode,
  CleanupModifierOptions,
  DeformModifierOptions,
  DitherModifierOptions,
  FacadeModifierOptions,
  FacadeSides,
  FacadeWindowStyle,
  HollowMode,
  HollowModifierOptions,
  OutlineModifierOptions,
  PatternModifierOptions,
  ProceduralModifierType,
  SculptMode,
  SculptModifierOptions,
  ShatterModifierOptions,
  SymmetryModifierOptions,
  VoxelRegionSelection,
  VoxelShape,
  WeatheringModifierOptions,
  IslandTaperModifierOptions,
  FloraScatterModifierOptions,
  TerracesModifierOptions,
  IvyOvergrowModifierOptions,
} from '../types/voxel';
import {
  BRICK_STYLE_PRESETS,
  DEFAULT_ARRAY_OPTIONS,
  DEFAULT_AUTOSHADE_OPTIONS,
  DEFAULT_BOOLEAN_OPTIONS,
  DEFAULT_BRICK_OPTIONS,
  DEFAULT_FACADE_OPTIONS,
  DEFAULT_HOLLOW_OPTIONS,
  DEFAULT_SCULPT_OPTIONS,
  DEFAULT_WEATHERING_OPTIONS,
  WEATHERING_PRESETS,
  applyAutoShadeModifier,
  applyBooleanModifier,
  applyBrickModifier,
  applyFacadeModifier,
  applyHollowModifier,
  applySculptModifier,
  applyWeatheringModifier,
  blendWithRegionMask,
  buildClonedArrayShapes,
  computeArrayModifier,
  computeAutoShadePatch,
  computeBrickPatch,
  computeFacadePatch,
  computeSculptPatch,
  computeWeatheringPatch,
} from '../engine/proceduralModifiers';
import {
  VoxelPatch,
  filterPatchByRegionMask,
  materializeVoxelPatch,
} from '../engine/voxelSurfaceCache';
import {
  buildRecenteredPieceShape,
  getShapeBounds,
  getVoxelCount,
  mergeShapesIntoOne,
  splitVoxelMapIntoIslands,
} from '../engine/voxelMath';
import {
  InteractiveVoxelPreview3D,
  PreviewPatchItem,
  PreviewThemeColors,
} from './InteractiveVoxelPreview3D';
import {
  DEFAULT_CLEANUP_OPTIONS,
  DEFAULT_DEFORM_OPTIONS,
  DEFAULT_DITHER_OPTIONS,
  DEFAULT_OUTLINE_OPTIONS,
  DEFAULT_PATTERN_OPTIONS,
  DEFAULT_SHATTER_OPTIONS,
  DEFAULT_SYMMETRY_OPTIONS,
  applyCleanupModifier,
  applyDeformModifier,
  applyDitherModifier,
  applyOutlineModifier,
  applyPatternModifier,
  applyShatterModifier,
  applyShatterModifierPieces,
  applySymmetryModifier,
} from '../engine/extraModifiers';
import { ExtraModifierControls } from './ExtraModifierControls';
import { V11ModifierControls } from './V11ModifierControls';
import {
  DEFAULT_FLORA_SCATTER_OPTIONS,
  DEFAULT_ISLAND_TAPER_OPTIONS,
  DEFAULT_IVY_OVERGROW_OPTIONS,
  DEFAULT_TERRACES_OPTIONS,
  applyFloraScatterModifier,
  applyIslandTaperModifier,
  applyIvyOvergrowModifier,
  applyTerracesModifier,
} from '../engine/v11Modifiers';

interface ProceduralModifiersModalProps {
  isOpen: boolean;
  shape: VoxelShape | null;
  selectedShapes?: VoxelShape[];
  allShapes: VoxelShape[];
  previewTheme: PreviewThemeColors;
  onClose: () => void;
  onApplyVoxels: (
    shapeId: string,
    newVoxels: Record<string, string>,
    mode: 'replace' | 'duplicate',
    label: string
  ) => void;
  onApplyMultiVoxels?: (
    sourceShapes: VoxelShape[],
    combinedBaseShape: VoxelShape,
    newVoxels: Record<string, string>,
    mode: 'replace' | 'duplicate',
    mergeIntoOne: boolean,
    label: string
  ) => void;
  onApplyPerShapeVoxels?: (
    updates: Array<{ shapeId: string; newVoxels: Record<string, string> }>,
    mode: 'replace' | 'duplicate',
    label: string
  ) => void;
  onApplyArrayShapes: (
    baseShapeId: string,
    clonedShapes: VoxelShape[],
    label: string,
    removeShapeIds?: string[]
  ) => void;
  onApplySplitShapes?: (
    removeShapeIds: string[],
    pieceShapes: VoxelShape[],
    groupName: string,
    mode: 'replace' | 'duplicate',
    label: string
  ) => void;
  onAddToStack?: (
    shapeId: string,
    type: ProceduralModifierType,
    label: string,
    options: Record<string, unknown>
  ) => void;
}

const MODIFIER_TABS: Array<{
  id: ProceduralModifierType;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'bricks', label: 'Bricks & Planks', shortLabel: 'Bricks', icon: BrickWall },
  { id: 'weathering', label: 'Snow, Moss & Ruins', shortLabel: 'Weather', icon: Snowflake },
  { id: 'facade', label: 'Facade & Windows', shortLabel: 'Facade', icon: Building2 },
  { id: 'sculpt', label: 'Bevel & Sculpt', shortLabel: 'Sculpt', icon: Hammer },
  { id: 'autoshade', label: 'Auto-Shade', shortLabel: 'Shade', icon: SunMedium },
  { id: 'array', label: 'Array & Scatter', shortLabel: 'Array', icon: LayoutGrid },
  { id: 'boolean', label: 'Boolean CSG', shortLabel: 'Boolean', icon: Combine },
  { id: 'hollow', label: 'Hollow / Trim / Cut', shortLabel: 'Hollow', icon: Scissors },
  { id: 'deform', label: 'Deform (Bend / Twist)', shortLabel: 'Deform', icon: Waves },
  { id: 'outline', label: 'Outline, Trim & Cap', shortLabel: 'Outline', icon: Frame },
  { id: 'pattern', label: 'Sci-Fi & Tile Patterns', shortLabel: 'Pattern', icon: Cpu },
  { id: 'shatter', label: 'Shatter & Fracture', shortLabel: 'Shatter', icon: Zap },
  { id: 'dither', label: 'Dither & Color Remap', shortLabel: 'Dither', icon: Contrast },
  { id: 'cleanup', label: 'Cleanup & Thicken', shortLabel: 'Cleanup', icon: Sparkles },
  { id: 'symmetry', label: 'Mirror & Kaleidoscope', shortLabel: 'Symmetry', icon: FlipHorizontal2 },
  { id: 'island_taper', label: 'Floating Island Base', shortLabel: 'Island', icon: Mountain },
  { id: 'flora_scatter', label: 'Grass & Wildflowers', shortLabel: 'Flora', icon: Flower2 },
  { id: 'terraces', label: 'Erosion Terraces', shortLabel: 'Terraces', icon: Layers },
  { id: 'ivy_overgrow', label: 'Creeping Ivy & Moss', shortLabel: 'Ivy', icon: Sprout },
];

export const ProceduralModifiersModal: React.FC<ProceduralModifiersModalProps> = ({
  isOpen,
  shape,
  selectedShapes,
  allShapes,
  previewTheme,
  onClose,
  onApplyVoxels,
  onApplyMultiVoxels,
  onApplyPerShapeVoxels,
  onApplyArrayShapes,
  onApplySplitShapes,
  onAddToStack,
}) => {
  const [activeTab, setActiveTab] = useState<ProceduralModifierType>('bricks');
  const [showOriginal, setShowOriginal] = useState(false);
  const [mergeMultiIntoOne, setMergeMultiIntoOne] = useState(false);
  const [splitIntoShapes, setSplitIntoShapes] = useState(false);

  const [brickOpts, setBrickOpts] = useState<BrickModifierOptions>(() => ({
    ...DEFAULT_BRICK_OPTIONS,
  }));
  const [weatherOpts, setWeatherOpts] = useState<WeatheringModifierOptions>(() => ({
    ...DEFAULT_WEATHERING_OPTIONS,
  }));
  const [facadeOpts, setFacadeOpts] = useState<FacadeModifierOptions>(() => ({
    ...DEFAULT_FACADE_OPTIONS,
  }));
  const [sculptOpts, setSculptOpts] = useState<SculptModifierOptions>(() => ({
    ...DEFAULT_SCULPT_OPTIONS,
  }));
  const [shadeOpts, setShadeOpts] = useState<AutoShadeModifierOptions>(() => ({
    ...DEFAULT_AUTOSHADE_OPTIONS,
  }));
  const [arrayOpts, setArrayOpts] = useState<ArrayModifierOptions>(() => ({
    ...DEFAULT_ARRAY_OPTIONS,
  }));
  const [boolOpts, setBoolOpts] = useState<BooleanModifierOptions>(() => ({
    ...DEFAULT_BOOLEAN_OPTIONS,
  }));
  const [hollowOpts, setHollowOpts] = useState<HollowModifierOptions>(() => ({
    ...DEFAULT_HOLLOW_OPTIONS,
  }));
  const [deformOpts, setDeformOpts] = useState<DeformModifierOptions>(() => ({
    ...DEFAULT_DEFORM_OPTIONS,
  }));
  const [outlineOpts, setOutlineOpts] = useState<OutlineModifierOptions>(() => ({
    ...DEFAULT_OUTLINE_OPTIONS,
  }));
  const [patternOpts, setPatternOpts] = useState<PatternModifierOptions>(() => ({
    ...DEFAULT_PATTERN_OPTIONS,
  }));
  const [shatterOpts, setShatterOpts] = useState<ShatterModifierOptions>(() => ({
    ...DEFAULT_SHATTER_OPTIONS,
  }));
  const [ditherOpts, setDitherOpts] = useState<DitherModifierOptions>(() => ({
    ...DEFAULT_DITHER_OPTIONS,
  }));
  const [cleanupOpts, setCleanupOpts] = useState<CleanupModifierOptions>(() => ({
    ...DEFAULT_CLEANUP_OPTIONS,
  }));
  const [symmetryOpts, setSymmetryOpts] = useState<SymmetryModifierOptions>(() => ({
    ...DEFAULT_SYMMETRY_OPTIONS,
  }));
  const [islandTaperOpts, setIslandTaperOpts] = useState<IslandTaperModifierOptions>(() => ({
    ...DEFAULT_ISLAND_TAPER_OPTIONS,
  }));
  const [floraScatterOpts, setFloraScatterOpts] = useState<FloraScatterModifierOptions>(() => ({
    ...DEFAULT_FLORA_SCATTER_OPTIONS,
  }));
  const [terracesOpts, setTerracesOpts] = useState<TerracesModifierOptions>(() => ({
    ...DEFAULT_TERRACES_OPTIONS,
  }));
  const [ivyOvergrowOpts, setIvyOvergrowOpts] = useState<IvyOvergrowModifierOptions>(() => ({
    ...DEFAULT_IVY_OVERGROW_OPTIONS,
  }));
  const [regionOpen, setRegionOpen] = useState(false);
  const [regionMask, setRegionMask] = useState<VoxelRegionSelection>({
    enabled: false,
    minX: 0,
    maxX: 16,
    minY: 0,
    maxY: 16,
    minZ: 0,
    maxZ: 16,
  });

  const activeSelectedShapes = useMemo<VoxelShape[]>(() => {
    const raw =
      selectedShapes && selectedShapes.length > 0
        ? selectedShapes
        : shape
        ? [shape]
        : [];
    const visible = raw.filter((s) => s.visible);
    return visible.length > 0 ? visible : raw;
  }, [selectedShapes, shape]);

  const isMultiShape = activeSelectedShapes.length > 1;
  const selectedIdSet = useMemo(
    () => new Set(activeSelectedShapes.map((s) => s.id)),
    [activeSelectedShapes]
  );
  const selectedKey = useMemo(
    () => activeSelectedShapes.map((s) => s.id).join(','),
    [activeSelectedShapes]
  );

  const totalSourceVoxels = useMemo(() => {
    if (!isOpen || activeSelectedShapes.length === 0) return 0;
    let sum = 0;
    for (let i = 0; i < activeSelectedShapes.length; i++) {
      sum += getVoxelCount(activeSelectedShapes[i].voxels);
    }
    return sum;
  }, [isOpen, activeSelectedShapes]);

  const isPerShapeSafeTab =
    activeTab !== 'array' && activeTab !== 'boolean' && activeTab !== 'shatter';
  const usePerShapePreview = isMultiShape && !mergeMultiIntoOne && isPerShapeSafeTab;

  // Build exact 1:1 combined shape ONLY when needed (mergeIntoOne, boolean, array, or shatter).
  // For multi-shape per-shape modifiers, we keep every shape separate (zero giant merge dict!).
  const combinedShape = useMemo<VoxelShape | null>(() => {
    if (!isOpen || activeSelectedShapes.length === 0) return null;
    if (activeSelectedShapes.length === 1) return activeSelectedShapes[0];
    if (usePerShapePreview) return null;
    return mergeShapesIntoOne(
      activeSelectedShapes,
      `${activeSelectedShapes.length} Shapes Combined`
    );
  }, [isOpen, activeSelectedShapes, usePerShapePreview]);

  const effectiveShape = combinedShape ?? activeSelectedShapes[0] ?? null;

  const shapeBounds = useMemo(() => {
    if (!isOpen || activeSelectedShapes.length === 0) return null;
    if (combinedShape) return getShapeBounds(combinedShape.voxels);
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    let count = 0;
    for (let i = 0; i < activeSelectedShapes.length; i++) {
      const s = activeSelectedShapes[i];
      const b = getShapeBounds(s.voxels);
      if (b.count === 0) continue;
      const ox = Math.round(s.position[0]) - Math.round(s.pivot[0]);
      const oy = Math.round(s.position[1]) - Math.round(s.pivot[1]);
      const oz = Math.round(s.position[2]) - Math.round(s.pivot[2]);
      if (b.min[0] + ox < minX) minX = b.min[0] + ox;
      if (b.min[1] + oy < minY) minY = b.min[1] + oy;
      if (b.min[2] + oz < minZ) minZ = b.min[2] + oz;
      if (b.max[0] + ox > maxX) maxX = b.max[0] + ox;
      if (b.max[1] + oy > maxY) maxY = b.max[1] + oy;
      if (b.max[2] + oz > maxZ) maxZ = b.max[2] + oz;
      count += b.count;
    }
    if (count === 0) return null;
    return {
      min: [minX, minY, minZ] as [number, number, number],
      max: [maxX, maxY, maxZ] as [number, number, number],
      size: [maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1] as [number, number, number],
      center: [(minX + maxX + 1) / 2, (minY + maxY + 1) / 2, (minZ + maxZ + 1) / 2] as [number, number, number],
      count,
    };
  }, [isOpen, activeSelectedShapes, combinedShape]);

  // Initialize region box to active (single or combined) shape bounds when selection changes
  useEffect(() => {
    if (shapeBounds && shapeBounds.count > 0) {
      setRegionMask((prev) => ({
        ...prev,
        minX: shapeBounds.min[0],
        maxX: shapeBounds.max[0],
        minY: shapeBounds.min[1],
        maxY: shapeBounds.max[1],
        minZ: shapeBounds.min[2],
        maxZ: shapeBounds.max[2],
      }));
    }
  }, [selectedKey]);

  // Auto-select first shape outside the current selection as Boolean target
  const otherShapes = useMemo(
    () => allShapes.filter((s) => !selectedIdSet.has(s.id)),
    [allShapes, selectedIdSet]
  );
  useEffect(() => {
    if (
      otherShapes.length > 0 &&
      !otherShapes.some((s) => s.id === boolOpts.targetShapeId)
    ) {
      setBoolOpts((prev) => ({ ...prev, targetShapeId: otherShapes[0].id }));
    }
  }, [otherShapes, boolOpts.targetShapeId]);

  // Debounce modifier computation slightly so slider dragging stays smooth even on big shapes
  const [debouncedState, setDebouncedState] = useState({
    activeTab,
    brickOpts,
    weatherOpts,
    facadeOpts,
    sculptOpts,
    shadeOpts,
    arrayOpts,
    boolOpts,
    hollowOpts,
    deformOpts,
    outlineOpts,
    patternOpts,
    shatterOpts,
    ditherOpts,
    cleanupOpts,
    symmetryOpts,
    islandTaperOpts,
    floraScatterOpts,
    terracesOpts,
    ivyOvergrowOpts,
    regionMask,
  });

  useEffect(() => {
    if (!isOpen) return;
    const delay =
      totalSourceVoxels > 800_000
        ? 360
        : totalSourceVoxels > 150_000
        ? 220
        : totalSourceVoxels > 25_000
        ? 120
        : 40;
    const timer = window.setTimeout(() => {
      setDebouncedState({
        activeTab,
        brickOpts,
        weatherOpts,
        facadeOpts,
        sculptOpts,
        shadeOpts,
        arrayOpts,
        boolOpts,
        hollowOpts,
        deformOpts,
        outlineOpts,
        patternOpts,
        shatterOpts,
        ditherOpts,
        cleanupOpts,
        symmetryOpts,
        islandTaperOpts,
        floraScatterOpts,
        terracesOpts,
        ivyOvergrowOpts,
        regionMask,
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    totalSourceVoxels,
    activeTab,
    brickOpts,
    weatherOpts,
    facadeOpts,
    sculptOpts,
    shadeOpts,
    arrayOpts,
    boolOpts,
    hollowOpts,
    deformOpts,
    outlineOpts,
    patternOpts,
    shatterOpts,
    ditherOpts,
    cleanupOpts,
    symmetryOpts,
    islandTaperOpts,
    floraScatterOpts,
    terracesOpts,
    ivyOvergrowOpts,
    regionMask,
  ]);

  const isPatchSupported = (tab: ProceduralModifierType, sOpts: SculptModifierOptions): boolean => {
    if (tab === 'bricks' || tab === 'weathering' || tab === 'facade' || tab === 'autoshade') {
      return true;
    }
    if (tab === 'sculpt') {
      return sOpts.mode === 'roughen' || (sOpts.mode === 'bevel' && Math.round(sOpts.bevelPasses) <= 1);
    }
    return false;
  };

  const computePatchForShape = (
    targetShape: VoxelShape,
    st: typeof debouncedState
  ): VoxelPatch | null => {
    const src = targetShape.voxels;
    let raw: VoxelPatch | null = null;
    switch (st.activeTab) {
      case 'bricks':
        raw = computeBrickPatch(src, st.brickOpts);
        break;
      case 'weathering':
        raw = computeWeatheringPatch(src, st.weatherOpts);
        break;
      case 'facade':
        raw = computeFacadePatch(src, st.facadeOpts);
        break;
      case 'autoshade':
        raw = computeAutoShadePatch(src, st.shadeOpts);
        break;
      case 'sculpt':
        raw = computeSculptPatch(src, st.sculptOpts);
        break;
      default:
        return null;
    }
    if (!raw) return null;
    return st.regionMask.enabled ? filterPatchByRegionMask(raw, src, st.regionMask) : raw;
  };

  const evalModifierForShape = (
    targetShape: VoxelShape,
    st: typeof debouncedState
  ): Record<string, string> => {
    const src = targetShape.voxels;
    let res: Record<string, string>;
    switch (st.activeTab) {
      case 'bricks':
        res = applyBrickModifier(src, st.brickOpts);
        break;
      case 'weathering':
        res = applyWeatheringModifier(src, st.weatherOpts);
        break;
      case 'facade':
        res = applyFacadeModifier(src, st.facadeOpts);
        break;
      case 'sculpt':
        res = applySculptModifier(src, st.sculptOpts);
        break;
      case 'autoshade':
        res = applyAutoShadeModifier(src, st.shadeOpts);
        break;
      case 'array':
        return computeArrayModifier(src, st.arrayOpts).mergedVoxels;
      case 'boolean': {
        const target = allShapes.find((s) => s.id === st.boolOpts.targetShapeId) || null;
        res = applyBooleanModifier(targetShape, target, st.boolOpts);
        break;
      }
      case 'hollow':
        res = applyHollowModifier(src, st.hollowOpts);
        break;
      case 'deform':
        res = applyDeformModifier(src, st.deformOpts);
        break;
      case 'outline':
        res = applyOutlineModifier(src, st.outlineOpts);
        break;
      case 'pattern':
        res = applyPatternModifier(src, st.patternOpts);
        break;
      case 'shatter':
        res = applyShatterModifier(src, st.shatterOpts);
        break;
      case 'dither':
        res = applyDitherModifier(src, st.ditherOpts);
        break;
      case 'cleanup':
        res = applyCleanupModifier(src, st.cleanupOpts);
        break;
      case 'symmetry':
        res = applySymmetryModifier(src, st.symmetryOpts);
        break;
      case 'island_taper':
        res = applyIslandTaperModifier(src, st.islandTaperOpts);
        break;
      case 'flora_scatter':
        res = applyFloraScatterModifier(src, st.floraScatterOpts);
        break;
      case 'terraces':
        res = applyTerracesModifier(src, st.terracesOpts);
        break;
      case 'ivy_overgrow':
        res = applyIvyOvergrowModifier(src, st.ivyOvergrowOpts);
        break;
      default:
        return src;
    }
    return blendWithRegionMask(src, res, st.regionMask);
  };

  // Async non-blocking preview state (NEVER freezes the main thread on modal open or option switch!)
  const [asyncPreview, setAsyncPreview] = useState<{
    patches: PreviewPatchItem[] | null;
    voxels: Record<string, string> | null;
    shapes: VoxelShape[] | null;
    modCount: number;
    readyState: typeof debouncedState | null;
    statusText: string;
  }>({
    patches: null,
    voxels: null,
    shapes: null,
    modCount: 0,
    readyState: null,
    statusText: '',
  });

  useEffect(() => {
    if (!isOpen || activeSelectedShapes.length === 0) return;

    let cancelled = false;
    let timer = 0;

    const st = debouncedState;
    const perShape =
      isMultiShape &&
      !mergeMultiIntoOne &&
      st.activeTab !== 'array' &&
      st.activeTab !== 'boolean' &&
      st.activeTab !== 'shatter';

    const canPatch = isPatchSupported(st.activeTab, st.sculptOpts);

    // Yield immediately before any heavy work so modal open / button clicks / sliders paint in <16ms!
    const targets: Array<{ id: string; shape: VoxelShape }> = perShape
      ? activeSelectedShapes.map((s) => ({ id: s.id, shape: s }))
      : combinedShape
      ? [{ id: '__single_orig__', shape: combinedShape }]
      : [];

    if (targets.length === 0) return;

    setAsyncPreview((prev) => ({
      ...prev,
      statusText: targets.length > 1 ? `Updating 0/${targets.length}…` : 'Updating…',
    }));

    if (canPatch) {
      const nextPatches: PreviewPatchItem[] = [];
      let totalDelta = 0;
      let idx = 0;

      const stepPatch = () => {
        if (cancelled) return;
        if (idx < targets.length) {
          const item = targets[idx++];
          if (item.shape.locked && perShape) {
            nextPatches.push({ id: item.id, patch: { changed: new Map(), deleted: new Set(), deltaCount: 0 } });
          } else {
            const patch = computePatchForShape(item.shape, st);
            if (patch) {
              nextPatches.push({ id: item.id, patch });
              totalDelta += patch.deltaCount;
            }
          }
          if (targets.length > 1 && idx < targets.length) {
            setAsyncPreview((prev) => ({
              ...prev,
              statusText: `Updating ${idx}/${targets.length}…`,
            }));
          }
          timer = window.setTimeout(stepPatch, 0);
          return;
        }
        const origTotal = perShape ? totalSourceVoxels : getVoxelCount(targets[0].shape.voxels);
        setAsyncPreview({
          patches: nextPatches,
          voxels: null,
          shapes: null,
          modCount: Math.max(0, origTotal + totalDelta),
          readyState: st,
          statusText: '',
        });
      };

      timer = window.setTimeout(stepPatch, 0);
    } else if (perShape) {
      const nextShapes: VoxelShape[] = [];
      let total = 0;
      let idx = 0;

      const stepShape = () => {
        if (cancelled) return;
        if (idx < targets.length) {
          const item = targets[idx++];
          const nextVox = item.shape.locked
            ? item.shape.voxels
            : evalModifierForShape(item.shape, st);
          nextShapes.push({ ...item.shape, voxels: nextVox });
          total += getVoxelCount(nextVox);
          if (idx < targets.length) {
            setAsyncPreview((prev) => ({
              ...prev,
              statusText: `Updating ${idx}/${targets.length}…`,
            }));
          }
          timer = window.setTimeout(stepShape, 0);
          return;
        }
        setAsyncPreview({
          patches: null,
          voxels: null,
          shapes: nextShapes,
          modCount: total,
          readyState: st,
          statusText: '',
        });
      };

      timer = window.setTimeout(stepShape, 0);
    } else {
      timer = window.setTimeout(() => {
        if (cancelled) return;
        const nextVox = evalModifierForShape(targets[0].shape, st);
        setAsyncPreview({
          patches: null,
          voxels: nextVox,
          shapes: null,
          modCount: getVoxelCount(nextVox),
          readyState: st,
          statusText: '',
        });
      }, 0);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, activeSelectedShapes, isMultiShape, mergeMultiIntoOne, combinedShape, allShapes, debouncedState]);

  if (!isOpen || !effectiveShape) return null;

  const activeMeta = MODIFIER_TABS.find((t) => t.id === activeTab)!;

  const runModifierOn = (targetShape: VoxelShape, useDebounced = false): Record<string, string> => {
    const src = targetShape.voxels;
    const tab = useDebounced ? debouncedState.activeTab : activeTab;
    const bOpts = useDebounced ? debouncedState.brickOpts : brickOpts;
    const wOpts = useDebounced ? debouncedState.weatherOpts : weatherOpts;
    const fOpts = useDebounced ? debouncedState.facadeOpts : facadeOpts;
    const sOpts = useDebounced ? debouncedState.sculptOpts : sculptOpts;
    const shOpts = useDebounced ? debouncedState.shadeOpts : shadeOpts;
    const aOpts = useDebounced ? debouncedState.arrayOpts : arrayOpts;
    const boOpts = useDebounced ? debouncedState.boolOpts : boolOpts;
    const hOpts = useDebounced ? debouncedState.hollowOpts : hollowOpts;
    const dOpts = useDebounced ? debouncedState.deformOpts : deformOpts;
    const oOpts = useDebounced ? debouncedState.outlineOpts : outlineOpts;
    const pOpts = useDebounced ? debouncedState.patternOpts : patternOpts;
    const shtOpts = useDebounced ? debouncedState.shatterOpts : shatterOpts;
    const diOpts = useDebounced ? debouncedState.ditherOpts : ditherOpts;
    const cOpts = useDebounced ? debouncedState.cleanupOpts : cleanupOpts;
    const syOpts = useDebounced ? debouncedState.symmetryOpts : symmetryOpts;
    const itOpts = useDebounced ? debouncedState.islandTaperOpts : islandTaperOpts;
    const flOpts = useDebounced ? debouncedState.floraScatterOpts : floraScatterOpts;
    const trOpts = useDebounced ? debouncedState.terracesOpts : terracesOpts;
    const ivOpts = useDebounced ? debouncedState.ivyOvergrowOpts : ivyOvergrowOpts;
    const rMask = useDebounced ? debouncedState.regionMask : regionMask;

    let res: Record<string, string>;
    switch (tab) {
      case 'bricks':
        res = applyBrickModifier(src, bOpts);
        break;
      case 'weathering':
        res = applyWeatheringModifier(src, wOpts);
        break;
      case 'facade':
        res = applyFacadeModifier(src, fOpts);
        break;
      case 'sculpt':
        res = applySculptModifier(src, sOpts);
        break;
      case 'autoshade':
        res = applyAutoShadeModifier(src, shOpts);
        break;
      case 'array':
        return computeArrayModifier(src, aOpts).mergedVoxels;
      case 'boolean': {
        const target = allShapes.find((s) => s.id === boOpts.targetShapeId) || null;
        res = applyBooleanModifier(targetShape, target, boOpts);
        break;
      }
      case 'hollow':
        res = applyHollowModifier(src, hOpts);
        break;
      case 'deform':
        res = applyDeformModifier(src, dOpts);
        break;
      case 'outline':
        res = applyOutlineModifier(src, oOpts);
        break;
      case 'pattern':
        res = applyPatternModifier(src, pOpts);
        break;
      case 'shatter':
        res = applyShatterModifier(src, shtOpts);
        break;
      case 'dither':
        res = applyDitherModifier(src, diOpts);
        break;
      case 'cleanup':
        res = applyCleanupModifier(src, cOpts);
        break;
      case 'symmetry':
        res = applySymmetryModifier(src, syOpts);
        break;
      case 'island_taper':
        res = applyIslandTaperModifier(src, itOpts);
        break;
      case 'flora_scatter':
        res = applyFloraScatterModifier(src, flOpts);
        break;
      case 'terraces':
        res = applyTerracesModifier(src, trOpts);
        break;
      case 'ivy_overgrow':
        res = applyIvyOvergrowModifier(src, ivOpts);
        break;
    }
    if (!rMask.enabled) return res;
    return blendWithRegionMask(src, res, rMask);
  };

  const previewMatchesCurrent =
    asyncPreview.readyState !== null &&
    asyncPreview.readyState.activeTab === activeTab &&
    asyncPreview.readyState.brickOpts === brickOpts &&
    asyncPreview.readyState.weatherOpts === weatherOpts &&
    asyncPreview.readyState.facadeOpts === facadeOpts &&
    asyncPreview.readyState.sculptOpts === sculptOpts &&
    asyncPreview.readyState.shadeOpts === shadeOpts &&
    asyncPreview.readyState.arrayOpts === arrayOpts &&
    asyncPreview.readyState.boolOpts === boolOpts &&
    asyncPreview.readyState.hollowOpts === hollowOpts &&
    asyncPreview.readyState.deformOpts === deformOpts &&
    asyncPreview.readyState.outlineOpts === outlineOpts &&
    asyncPreview.readyState.patternOpts === patternOpts &&
    asyncPreview.readyState.shatterOpts === shatterOpts &&
    asyncPreview.readyState.ditherOpts === ditherOpts &&
    asyncPreview.readyState.cleanupOpts === cleanupOpts &&
    asyncPreview.readyState.symmetryOpts === symmetryOpts &&
    asyncPreview.readyState.islandTaperOpts === islandTaperOpts &&
    asyncPreview.readyState.floraScatterOpts === floraScatterOpts &&
    asyncPreview.readyState.terracesOpts === terracesOpts &&
    asyncPreview.readyState.ivyOvergrowOpts === ivyOvergrowOpts &&
    asyncPreview.readyState.regionMask === regionMask;

  const handleApply = (mode: 'replace' | 'duplicate') => {
    // 1. Array spawn-as-separate-shapes
    if (activeTab === 'array' && !arrayOpts.mergeIntoSingle) {
      const fullBase =
        activeSelectedShapes.length === 1
          ? activeSelectedShapes[0]
          : combinedShape ??
            mergeShapesIntoOne(
              activeSelectedShapes,
              `${activeSelectedShapes.length} Shapes Combined`
            );
      const cloned = buildClonedArrayShapes(fullBase, arrayOpts);
      onApplyArrayShapes(
        fullBase.id,
        cloned,
        `Array (${cloned.length} shapes)`,
        isMultiShape ? activeSelectedShapes.map((s) => s.id) : undefined
      );
      onClose();
      return;
    }

    const getCopyOffsetX = (baseShape: VoxelShape): number => {
      if (mode !== 'duplicate') return 0;
      const b = getShapeBounds(baseShape.voxels);
      return Math.max(4, b.size[0] + 4);
    };

    // 2. Per-shape multi-shape fast path: reuse already-computed patch or dict directly!
    if (
      isMultiShape &&
      !mergeMultiIntoOne &&
      isPerShapeSafeTab &&
      (splitIntoShapes && onApplySplitShapes
        ? true
        : mode === 'replace' && Boolean(onApplyPerShapeVoxels))
    ) {
      if (splitIntoShapes && onApplySplitShapes) {
        const unlocked = activeSelectedShapes.filter((s) => !s.locked);
        const dupOffset =
          mode === 'duplicate' && shapeBounds ? Math.max(4, shapeBounds.size[0] + 4) : 0;
        const pieceShapes: VoxelShape[] = [];
        for (let i = 0; i < unlocked.length; i++) {
          const s = unlocked[i];
          const origIdx = activeSelectedShapes.indexOf(s);
          let nextVox: Record<string, string>;
          if (previewMatchesCurrent && asyncPreview.patches) {
            const entry = asyncPreview.patches.find((p) => p.id === s.id);
            nextVox = entry ? materializeVoxelPatch(s.voxels, entry.patch) : runModifierOn(s, false);
          } else if (previewMatchesCurrent && origIdx >= 0 && asyncPreview.shapes?.[origIdx]) {
            nextVox = asyncPreview.shapes[origIdx].voxels;
          } else {
            nextVox = runModifierOn(s, false);
          }
          const islands = splitVoxelMapIntoIslands(nextVox);
          if (islands.length <= 1) {
            if (islands.length === 1) {
              pieceShapes.push(
                buildRecenteredPieceShape(s, islands[0], s.name, dupOffset)
              );
            }
          } else {
            for (let j = 0; j < islands.length; j++) {
              pieceShapes.push(
                buildRecenteredPieceShape(s, islands[j], `${s.name} #${j + 1}`, dupOffset)
              );
            }
          }
        }
        onApplySplitShapes(
          unlocked.map((s) => s.id),
          pieceShapes,
          `${unlocked.length} Shapes (${activeMeta.shortLabel})`,
          mode,
          activeMeta.label
        );
        onClose();
        return;
      }

      if (onApplyPerShapeVoxels) {
        const updates: Array<{ shapeId: string; newVoxels: Record<string, string> }> = [];
        for (let i = 0; i < activeSelectedShapes.length; i++) {
          const s = activeSelectedShapes[i];
          if (s.locked) continue;
          let nextVox: Record<string, string>;
          if (previewMatchesCurrent && asyncPreview.patches) {
            const entry = asyncPreview.patches.find((p) => p.id === s.id);
            nextVox = entry ? materializeVoxelPatch(s.voxels, entry.patch) : runModifierOn(s, false);
          } else if (previewMatchesCurrent && asyncPreview.shapes?.[i]) {
            nextVox = asyncPreview.shapes[i].voxels;
          } else {
            nextVox = runModifierOn(s, false);
          }
          updates.push({ shapeId: s.id, newVoxels: nextVox });
        }
        onApplyPerShapeVoxels(updates, mode, activeMeta.label);
        onClose();
        return;
      }
    }

    // 3. Single-shape path (reuse already-computed patch or exact dict!)
    if (!isMultiShape) {
      const fullShape = activeSelectedShapes[0];
      if (splitIntoShapes && onApplySplitShapes && !(mode === 'replace' && fullShape.locked)) {
        const dupOffset = getCopyOffsetX(fullShape);
        let pieceMaps: Record<string, string>[];
        if (activeTab === 'shatter' && !regionMask.enabled) {
          pieceMaps = applyShatterModifierPieces(fullShape.voxels, shatterOpts);
        } else {
          let result: Record<string, string>;
          if (previewMatchesCurrent && asyncPreview.patches?.[0]) {
            result = materializeVoxelPatch(fullShape.voxels, asyncPreview.patches[0].patch);
          } else if (previewMatchesCurrent && asyncPreview.voxels) {
            result = asyncPreview.voxels;
          } else {
            result = runModifierOn(fullShape, false);
          }
          pieceMaps = splitVoxelMapIntoIslands(result);
        }

        if (pieceMaps.length >= 2) {
          const pieceShapes = pieceMaps.map((vox, idx) =>
            buildRecenteredPieceShape(
              fullShape,
              vox,
              activeTab === 'shatter'
                ? `${fullShape.name} Shard #${idx + 1}`
                : `${fullShape.name} #${idx + 1}`,
              dupOffset
            )
          );
          onApplySplitShapes(
            [fullShape.id],
            pieceShapes,
            `${fullShape.name} (${activeMeta.shortLabel})`,
            mode,
            activeMeta.label
          );
          onClose();
          return;
        }
        // Only 1 piece remained — apply normally with single voxel dict
        onApplyVoxels(
          fullShape.id,
          pieceMaps[0] ?? fullShape.voxels,
          mode,
          activeMeta.label
        );
        onClose();
        return;
      }

      let result: Record<string, string>;
      if (previewMatchesCurrent && asyncPreview.patches?.[0]) {
        result = materializeVoxelPatch(fullShape.voxels, asyncPreview.patches[0].patch);
      } else if (previewMatchesCurrent && asyncPreview.voxels) {
        result = asyncPreview.voxels;
      } else {
        result = runModifierOn(fullShape, false);
      }
      onApplyVoxels(fullShape.id, result, mode, activeMeta.label);
      onClose();
      return;
    }

    // 4. Combined multi-shape path (mergeIntoOne, duplicate, boolean/array/shatter)
    const fullCombined =
      combinedShape ??
      mergeShapesIntoOne(
        activeSelectedShapes,
        `${activeSelectedShapes.length} Shapes Combined`
      );

    if (splitIntoShapes && onApplySplitShapes) {
      const unlocked = activeSelectedShapes.filter((s) => !s.locked);
      const dupOffset = getCopyOffsetX(fullCombined);
      let pieceMaps: Record<string, string>[];
      if (activeTab === 'shatter' && !regionMask.enabled) {
        pieceMaps = applyShatterModifierPieces(fullCombined.voxels, shatterOpts);
      } else {
        let result: Record<string, string>;
        if (previewMatchesCurrent && asyncPreview.patches?.[0]) {
          result = materializeVoxelPatch(fullCombined.voxels, asyncPreview.patches[0].patch);
        } else if (previewMatchesCurrent && asyncPreview.voxels) {
          result = asyncPreview.voxels;
        } else {
          result = runModifierOn(fullCombined, false);
        }
        pieceMaps = splitVoxelMapIntoIslands(result);
      }

      if (pieceMaps.length >= 2) {
        const templateBase = {
          ...fullCombined,
          finish: unlocked[0]?.finish ?? fullCombined.finish,
        };
        const pieceShapes = pieceMaps.map((vox, idx) =>
          buildRecenteredPieceShape(
            templateBase,
            vox,
            activeTab === 'shatter'
              ? `Shard #${idx + 1}`
              : `${activeMeta.shortLabel} #${idx + 1}`,
            dupOffset
          )
        );
        onApplySplitShapes(
          unlocked.map((s) => s.id),
          pieceShapes,
          `${unlocked.length} Shapes (${activeMeta.shortLabel})`,
          mode,
          activeMeta.label
        );
        onClose();
        return;
      }
    }

    let result: Record<string, string>;
    if (previewMatchesCurrent && asyncPreview.patches?.[0]) {
      result = materializeVoxelPatch(fullCombined.voxels, asyncPreview.patches[0].patch);
    } else if (previewMatchesCurrent && asyncPreview.voxels) {
      result = asyncPreview.voxels;
    } else {
      result = runModifierOn(fullCombined, false);
    }

    if (onApplyMultiVoxels) {
      onApplyMultiVoxels(
        activeSelectedShapes,
        fullCombined,
        result,
        mode,
        mergeMultiIntoOne,
        activeMeta.label
      );
    } else {
      onApplyVoxels(fullCombined.id, result, mode, activeMeta.label);
    }
    onClose();
  };

  const origCount = usePerShapePreview
    ? totalSourceVoxels
    : combinedShape
    ? getVoxelCount(combinedShape.voxels)
    : totalSourceVoxels;
  const modCount = asyncPreview.readyState ? asyncPreview.modCount : origCount;
  const deltaCount = modCount - origCount;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-strong)] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[var(--vxl-accent-tint)] border border-[var(--vxl-accent-border)] flex items-center justify-center shrink-0">
              <Wand2 className="w-4 h-4 text-[var(--vxl-accent-soft)]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--vxl-text-primary)] truncate">
                Procedural Modifiers —{' '}
                {isMultiShape
                  ? `${activeSelectedShapes.length} Shapes (Combined)`
                  : effectiveShape.name}
              </h2>
              <p className="text-xs text-[var(--vxl-text-muted)] hidden sm:block">
                {isMultiShape
                  ? 'All selected shapes are combined in preview and modified together as one shape'
                  : 'Generate brickwork, snow, moss, windows, bevels, baked shading, or arrays onto your selected shape'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modifier Tab Bar */}
        <div className="px-3.5 sm:px-5 py-2 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-base)] flex flex-wrap items-center gap-1 shrink-0">
          {MODIFIER_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                title={tab.label}
                onClick={() => {
                  setActiveTab(tab.id);
                  setShowOriginal(false);
                }}
                className={`h-7 px-2.5 rounded-md text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)] hover:text-[var(--vxl-text-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Main Split Body */}
        <div className="grid grid-cols-1 md:grid-cols-12 overflow-y-auto md:overflow-hidden flex-1 min-h-0">
          {/* Left: Interactive 3D Before/After Preview */}
          <div className="md:col-span-6 p-3.5 sm:p-4 border-b md:border-b-0 md:border-r border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-base)]/60 flex flex-col gap-2.5">
            <InteractiveVoxelPreview3D
              voxels={asyncPreview.voxels ?? undefined}
              originalVoxels={usePerShapePreview ? undefined : (combinedShape ?? effectiveShape).voxels}
              shapes={asyncPreview.shapes ?? undefined}
              originalShapes={usePerShapePreview ? activeSelectedShapes : undefined}
              patches={asyncPreview.patches ?? undefined}
              showOriginal={showOriginal}
              statusText={asyncPreview.statusText || undefined}
              themeColors={previewTheme}
              badgeLabel={showOriginal ? 'Original' : activeMeta.shortLabel}
              className="w-full h-56 sm:h-64 md:flex-1 md:min-h-[300px]"
            />

            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex p-0.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)]">
                <button
                  type="button"
                  onClick={() => setShowOriginal(false)}
                  className={`h-7 px-3 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                    !showOriginal
                      ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                      : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                  }`}
                >
                  <Wand2 className="w-3 h-3" />
                  Modified
                </button>
                <button
                  type="button"
                  onClick={() => setShowOriginal(true)}
                  className={`h-7 px-3 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                    showOriginal
                      ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                      : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  Original
                </button>
              </div>

              <span className="text-[11px] font-mono text-[var(--vxl-text-muted)] text-right">
                {origCount.toLocaleString()} → {modCount.toLocaleString()} vox{' '}
                {deltaCount !== 0 && (
                  <span className={deltaCount < 0 ? 'text-emerald-400' : 'text-[var(--vxl-accent-soft)]'}>
                    ({deltaCount > 0 ? `+${deltaCount.toLocaleString()}` : deltaCount.toLocaleString()})
                  </span>
                )}
              </span>
            </div>
          </div>

          {/* Right: Modifier Controls */}
          <div className="md:col-span-6 p-4 space-y-4 bg-[var(--vxl-bg-surface)] md:overflow-y-auto md:max-h-[68dvh]">
            {/* ==================== 1. BRICKS & PLANKS ==================== */}
            {activeTab === 'bricks' && (
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--vxl-text-primary)]">
                      Material Presets
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setBrickOpts((p) => ({ ...p, seed: Math.floor(Math.random() * 99999) }))
                      }
                      className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
                    >
                      <Dices className="w-3 h-3" /> #{brickOpts.seed}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                    {BRICK_STYLE_PRESETS.map((pr) => (
                      <button
                        key={pr.label}
                        type="button"
                        onClick={() => setBrickOpts((prev) => ({ ...prev, ...pr.patch }))}
                        className="h-7 px-1.5 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] truncate cursor-pointer"
                      >
                        {pr.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Pattern */}
                <div className="space-y-1">
                  <span className="text-[11px] text-[var(--vxl-text-muted)] block">Pattern</span>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                    {(
                      [
                        { id: 'running_bond', label: 'Bricks' },
                        { id: 'cobble', label: 'Cobble' },
                        { id: 'planks', label: 'Planks' },
                        { id: 'tiles', label: 'Tiles' },
                        { id: 'herringbone', label: 'Herring' },
                      ] as Array<{ id: BrickPattern; label: string }>
                    ).map((pat) => (
                      <button
                        key={pat.id}
                        type="button"
                        onClick={() => setBrickOpts((p) => ({ ...p, pattern: pat.id }))}
                        className={`h-7 px-1.5 rounded text-[11px] font-medium cursor-pointer ${
                          brickOpts.pattern === pat.id
                            ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                            : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                        }`}
                      >
                        {pat.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3D Relief Mode & Apply Faces */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <span className="text-[11px] text-[var(--vxl-text-muted)] block">3D Relief</span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'flat', label: 'Flat' },
                          { id: 'recessed_mortar', label: 'Carved' },
                          { id: 'extruded_bricks', label: 'Raised' },
                        ] as Array<{ id: BrickReliefMode; label: string }>
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setBrickOpts((p) => ({ ...p, reliefMode: m.id }))}
                          className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                            brickOpts.reliefMode === m.id
                              ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                              : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] text-[var(--vxl-text-muted)] block">Apply To</span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'walls_only', label: 'Walls' },
                          { id: 'all', label: 'All' },
                          { id: 'top_only', label: 'Top' },
                        ] as Array<{ id: BrickApplyFaces; label: string }>
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setBrickOpts((p) => ({ ...p, applyFaces: f.id }))}
                          className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                            brickOpts.applyFaces === f.id
                              ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                              : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Sliders */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Brick Width</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">{brickOpts.brickWidth}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={Math.max(16, brickOpts.brickWidth)}
                      value={brickOpts.brickWidth}
                      onChange={(e) => setBrickOpts((p) => ({ ...p, brickWidth: Number(e.target.value) }))}
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Brick Height</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">{brickOpts.brickHeight}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={Math.max(12, brickOpts.brickHeight)}
                      value={brickOpts.brickHeight}
                      onChange={(e) => setBrickOpts((p) => ({ ...p, brickHeight: Number(e.target.value) }))}
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Mortar Gap</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">{brickOpts.mortarThickness}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={3}
                      value={brickOpts.mortarThickness}
                      onChange={(e) =>
                        setBrickOpts((p) => ({ ...p, mortarThickness: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Color Variation</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(brickOpts.colorVariation * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={brickOpts.colorVariation}
                      onChange={(e) =>
                        setBrickOpts((p) => ({ ...p, colorVariation: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Chipped / Missing Bricks</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(brickOpts.missingChance * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.4}
                      step={0.02}
                      value={brickOpts.missingChance}
                      onChange={(e) =>
                        setBrickOpts((p) => ({ ...p, missingChance: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>
                </div>

                {/* Colors */}
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { label: 'Primary', key: 'brickColor' },
                      { label: 'Secondary', key: 'secondaryColor' },
                      { label: 'Mortar', key: 'mortarColor' },
                    ] as const
                  ).map((c) => (
                    <label
                      key={c.key}
                      className="flex flex-col gap-1 p-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] cursor-pointer"
                    >
                      <span className="text-[10px] text-[var(--vxl-text-muted)]">{c.label}</span>
                      <div className="flex items-center gap-1.5">
                        <CustomColorInput
                          value={brickOpts[c.key]}
                          onChange={(e) =>
                            setBrickOpts((p) => ({ ...p, [c.key]: e.target.value }))
                          }
                          className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
                        />
                        <span className="text-[10px] font-mono text-[var(--vxl-text-primary)] uppercase">
                          {brickOpts[c.key]}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* ==================== 2. SNOW, MOSS & WEATHERING ==================== */}
            {activeTab === 'weathering' && (
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--vxl-text-primary)]">
                      Weathering Presets
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setWeatherOpts((p) => ({ ...p, seed: Math.floor(Math.random() * 99999) }))
                      }
                      className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
                    >
                      <Dices className="w-3 h-3" /> #{weatherOpts.seed}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                    {WEATHERING_PRESETS.map((pr) => (
                      <button
                        key={pr.label}
                        type="button"
                        onClick={() => setWeatherOpts((prev) => ({ ...prev, ...pr.patch }))}
                        className="h-7 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] truncate cursor-pointer"
                      >
                        {pr.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Snow & Icicles */}
                <div className="p-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs font-medium text-[var(--vxl-text-primary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={weatherOpts.snowEnabled}
                        onChange={(e) =>
                          setWeatherOpts((p) => ({ ...p, snowEnabled: e.target.checked }))
                        }
                        className="accent-[var(--vxl-accent)] w-4 h-4"
                      />
                      Snow Blanket & Icicles
                    </label>
                    <CustomColorInput
                      value={weatherOpts.snowColor}
                      onChange={(e) => setWeatherOpts((p) => ({ ...p, snowColor: e.target.value }))}
                      className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
                    />
                  </div>
                  {weatherOpts.snowEnabled && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--vxl-text-secondary)]">Thickness</span>
                          <span className="font-mono text-[var(--vxl-text-primary)]">
                            {weatherOpts.snowThickness} vox
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={6}
                          value={weatherOpts.snowThickness}
                          onChange={(e) =>
                            setWeatherOpts((p) => ({ ...p, snowThickness: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--vxl-text-secondary)]">Coverage</span>
                          <span className="font-mono text-[var(--vxl-text-primary)]">
                            {Math.round(weatherOpts.snowCoverage * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={weatherOpts.snowCoverage}
                          onChange={(e) =>
                            setWeatherOpts((p) => ({ ...p, snowCoverage: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--vxl-text-secondary)]">Icicle Chance</span>
                          <span className="font-mono text-[var(--vxl-text-primary)]">
                            {Math.round(weatherOpts.icicleChance * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={weatherOpts.icicleChance}
                          onChange={(e) =>
                            setWeatherOpts((p) => ({ ...p, icicleChance: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--vxl-text-secondary)]">Icicle Length</span>
                          <span className="font-mono text-[var(--vxl-text-primary)]">
                            {weatherOpts.icicleMaxLength}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={10}
                          value={weatherOpts.icicleMaxLength}
                          onChange={(e) =>
                            setWeatherOpts((p) => ({ ...p, icicleMaxLength: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Moss & Vines */}
                <div className="p-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs font-medium text-[var(--vxl-text-primary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={weatherOpts.mossEnabled}
                        onChange={(e) =>
                          setWeatherOpts((p) => ({ ...p, mossEnabled: e.target.checked }))
                        }
                        className="accent-[var(--vxl-accent)] w-4 h-4"
                      />
                      Moss & Hanging Vines
                    </label>
                    <div className="flex items-center gap-1.5">
                      <CustomColorInput
                        value={weatherOpts.mossColor}
                        onChange={(e) => setWeatherOpts((p) => ({ ...p, mossColor: e.target.value }))}
                        className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
                      />
                      <CustomColorInput
                        value={weatherOpts.mossHighlightColor}
                        onChange={(e) =>
                          setWeatherOpts((p) => ({ ...p, mossHighlightColor: e.target.value }))
                        }
                        className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
                      />
                    </div>
                  </div>
                  {weatherOpts.mossEnabled && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--vxl-text-secondary)]">Moss Spread</span>
                          <span className="font-mono text-[var(--vxl-text-primary)]">
                            {Math.round(weatherOpts.mossCoverage * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={weatherOpts.mossCoverage}
                          onChange={(e) =>
                            setWeatherOpts((p) => ({ ...p, mossCoverage: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--vxl-text-secondary)]">Vine Length</span>
                          <span className="font-mono text-[var(--vxl-text-primary)]">
                            {weatherOpts.vineLength} vox
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={14}
                          value={weatherOpts.vineLength}
                          onChange={(e) =>
                            setWeatherOpts((p) => ({ ...p, vineLength: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Rust Streaks & Ruin Erosion */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--vxl-text-primary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={weatherOpts.rustEnabled}
                          onChange={(e) =>
                            setWeatherOpts((p) => ({ ...p, rustEnabled: e.target.checked }))
                          }
                          className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
                        />
                        Rust / Grime
                      </label>
                      <CustomColorInput
                        value={weatherOpts.rustColor}
                        onChange={(e) => setWeatherOpts((p) => ({ ...p, rustColor: e.target.value }))}
                        className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      disabled={!weatherOpts.rustEnabled}
                      value={weatherOpts.rustIntensity}
                      onChange={(e) =>
                        setWeatherOpts((p) => ({ ...p, rustIntensity: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>

                  <div className="p-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[var(--vxl-text-primary)]">Ruin Erosion</span>
                      <span className="font-mono text-[var(--vxl-text-muted)]">
                        {Math.round(weatherOpts.erodeChance * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.6}
                      step={0.03}
                      value={weatherOpts.erodeChance}
                      onChange={(e) =>
                        setWeatherOpts((p) => ({ ...p, erodeChance: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ==================== 3. ARCHITECTURAL FACADE ==================== */}
            {activeTab === 'facade' && (
              <div className="space-y-3.5">
                <div className="space-y-1">
                  <span className="text-[11px] text-[var(--vxl-text-muted)] block">Apply Sides</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'front', label: 'Front Only' },
                        { id: 'front_back', label: 'Front & Back' },
                        { id: 'all_walls', label: 'All 4 Walls' },
                      ] as Array<{ id: FacadeSides; label: string }>
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setFacadeOpts((p) => ({ ...p, sides: s.id }))}
                        className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                          facadeOpts.sides === s.id
                            ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                            : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Windows */}
                <div className="p-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs font-medium text-[var(--vxl-text-primary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={facadeOpts.windowsEnabled}
                        onChange={(e) =>
                          setFacadeOpts((p) => ({ ...p, windowsEnabled: e.target.checked }))
                        }
                        className="accent-[var(--vxl-accent)] w-4 h-4"
                      />
                      Cut & Frame Windows
                    </label>
                    <div className="flex gap-1">
                      {(
                        [
                          { id: 'rect', label: 'Rect' },
                          { id: 'arched', label: 'Arch' },
                          { id: 'slit', label: 'Slit' },
                        ] as Array<{ id: FacadeWindowStyle; label: string }>
                      ).map((ws) => (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => setFacadeOpts((p) => ({ ...p, windowStyle: ws.id }))}
                          className={`h-6 px-2 rounded text-[10px] font-medium cursor-pointer ${
                            facadeOpts.windowStyle === ws.id
                              ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                              : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                          }`}
                        >
                          {ws.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {facadeOpts.windowsEnabled && (
                    <>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[var(--vxl-text-secondary)]">Window Width</span>
                            <span className="font-mono text-[var(--vxl-text-primary)]">
                              {facadeOpts.windowWidth}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={6}
                            value={facadeOpts.windowWidth}
                            onChange={(e) =>
                              setFacadeOpts((p) => ({ ...p, windowWidth: Number(e.target.value) }))
                            }
                            className="w-full"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[var(--vxl-text-secondary)]">Window Height</span>
                            <span className="font-mono text-[var(--vxl-text-primary)]">
                              {facadeOpts.windowHeight}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={8}
                            value={facadeOpts.windowHeight}
                            onChange={(e) =>
                              setFacadeOpts((p) => ({ ...p, windowHeight: Number(e.target.value) }))
                            }
                            className="w-full"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[var(--vxl-text-secondary)]">Horiz Spacing</span>
                            <span className="font-mono text-[var(--vxl-text-primary)]">
                              {facadeOpts.spacingX}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={2}
                            max={12}
                            value={facadeOpts.spacingX}
                            onChange={(e) =>
                              setFacadeOpts((p) => ({ ...p, spacingX: Number(e.target.value) }))
                            }
                            className="w-full"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[var(--vxl-text-secondary)]">Floor Spacing</span>
                            <span className="font-mono text-[var(--vxl-text-primary)]">
                              {facadeOpts.spacingY}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={2}
                            max={12}
                            value={facadeOpts.spacingY}
                            onChange={(e) =>
                              setFacadeOpts((p) => ({ ...p, spacingY: Number(e.target.value) }))
                            }
                            className="w-full"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-[11px] cursor-pointer">
                          <span className="flex items-center gap-1.5 text-[var(--vxl-text-secondary)]">
                            <input
                              type="checkbox"
                              checked={facadeOpts.fillGlass}
                              onChange={(e) =>
                                setFacadeOpts((p) => ({ ...p, fillGlass: e.target.checked }))
                              }
                              className="accent-[var(--vxl-accent)]"
                            />
                            Glass Fill
                          </span>
                          <CustomColorInput
                            value={facadeOpts.glassColor}
                            onChange={(e) =>
                              setFacadeOpts((p) => ({ ...p, glassColor: e.target.value }))
                            }
                            className="w-5 h-5 rounded border border-[var(--vxl-border-strong)]"
                          />
                        </label>
                        <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-[11px] cursor-pointer">
                          <span className="flex items-center gap-1.5 text-[var(--vxl-text-secondary)]">
                            <input
                              type="checkbox"
                              checked={facadeOpts.frameEnabled}
                              onChange={(e) =>
                                setFacadeOpts((p) => ({ ...p, frameEnabled: e.target.checked }))
                              }
                              className="accent-[var(--vxl-accent)]"
                            />
                            Trim Frame
                          </span>
                          <CustomColorInput
                            value={facadeOpts.frameColor}
                            onChange={(e) =>
                              setFacadeOpts((p) => ({ ...p, frameColor: e.target.value }))
                            }
                            className="w-5 h-5 rounded border border-[var(--vxl-border-strong)]"
                          />
                        </label>
                      </div>
                    </>
                  )}
                </div>

                {/* Doorway, Battlements, Pillars */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-xs text-[var(--vxl-text-primary)] cursor-pointer">
                    <span>Doorway</span>
                    <input
                      type="checkbox"
                      checked={facadeOpts.doorEnabled}
                      onChange={(e) =>
                        setFacadeOpts((p) => ({ ...p, doorEnabled: e.target.checked }))
                      }
                      className="accent-[var(--vxl-accent)] w-4 h-4"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-xs text-[var(--vxl-text-primary)] cursor-pointer">
                    <span>Battlements</span>
                    <input
                      type="checkbox"
                      checked={facadeOpts.battlementsEnabled}
                      onChange={(e) =>
                        setFacadeOpts((p) => ({ ...p, battlementsEnabled: e.target.checked }))
                      }
                      className="accent-[var(--vxl-accent)] w-4 h-4"
                    />
                  </label>

                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-xs text-[var(--vxl-text-primary)]">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={facadeOpts.cornerPillars}
                        onChange={(e) =>
                          setFacadeOpts((p) => ({ ...p, cornerPillars: e.target.checked }))
                        }
                        className="accent-[var(--vxl-accent)] w-4 h-4"
                      />
                      <span>Pillars</span>
                    </label>
                    <CustomColorInput
                      value={facadeOpts.pillarColor}
                      onChange={(e) =>
                        setFacadeOpts((p) => ({ ...p, pillarColor: e.target.value }))
                      }
                      className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ==================== 4. BEVEL, SMOOTH & ROUGHEN ==================== */}
            {activeTab === 'sculpt' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'bevel', label: 'Edge Bevel' },
                      { id: 'smooth', label: 'Smooth' },
                      { id: 'roughen', label: 'Roughen' },
                    ] as Array<{ id: SculptMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSculptOpts((p) => ({ ...p, mode: m.id }))}
                      className={`h-8 rounded-md text-xs font-medium cursor-pointer ${
                        sculptOpts.mode === m.id
                          ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                          : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {sculptOpts.mode === 'bevel' && (
                  <div className="space-y-1.5 p-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--vxl-text-secondary)]">Chamfer Passes</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {sculptOpts.bevelPasses}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={sculptOpts.bevelPasses}
                      onChange={(e) =>
                        setSculptOpts((p) => ({ ...p, bevelPasses: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                    <p className="text-[11px] text-[var(--vxl-text-muted)]">
                      Shaves sharp 90° outer ridges and corners into clean voxel chamfers.
                    </p>
                  </div>
                )}

                {sculptOpts.mode === 'smooth' && (
                  <div className="space-y-1.5 p-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--vxl-text-secondary)]">Smooth Iterations</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {sculptOpts.smoothIterations}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={sculptOpts.smoothIterations}
                      onChange={(e) =>
                        setSculptOpts((p) => ({ ...p, smoothIterations: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                    <p className="text-[11px] text-[var(--vxl-text-muted)]">
                      Fills concave pits and softens jagged spikes for organic silhouettes.
                    </p>
                  </div>
                )}

                {sculptOpts.mode === 'roughen' && (
                  <div className="space-y-3 p-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--vxl-text-primary)]">
                        3D Surface Displacement
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSculptOpts((p) => ({ ...p, seed: Math.floor(Math.random() * 99999) }))
                        }
                        className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
                      >
                        <Dices className="w-3 h-3" /> #{sculptOpts.seed}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--vxl-text-secondary)]">Noise Scale</span>
                          <span className="font-mono text-[var(--vxl-text-primary)]">
                            {sculptOpts.roughenScale.toFixed(1)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.5}
                          max={4}
                          step={0.1}
                          value={sculptOpts.roughenScale}
                          onChange={(e) =>
                            setSculptOpts((p) => ({ ...p, roughenScale: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--vxl-text-secondary)]">Intensity</span>
                          <span className="font-mono text-[var(--vxl-text-primary)]">
                            {Math.round(sculptOpts.roughenStrength * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={sculptOpts.roughenStrength}
                          onChange={(e) =>
                            setSculptOpts((p) => ({ ...p, roughenStrength: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-xs cursor-pointer">
                        <span>Add Bumps</span>
                        <input
                          type="checkbox"
                          checked={sculptOpts.roughenAdd}
                          onChange={(e) =>
                            setSculptOpts((p) => ({ ...p, roughenAdd: e.target.checked }))
                          }
                          className="accent-[var(--vxl-accent)]"
                        />
                      </label>
                      <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-xs cursor-pointer">
                        <span>Carve Pits</span>
                        <input
                          type="checkbox"
                          checked={sculptOpts.roughenCarve}
                          onChange={(e) =>
                            setSculptOpts((p) => ({ ...p, roughenCarve: e.target.checked }))
                          }
                          className="accent-[var(--vxl-accent)]"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ==================== 5. AUTO-SHADER / CAVITY PAINTER ==================== */}
            {activeTab === 'autoshade' && (
              <div className="space-y-3">
                <p className="text-xs text-[var(--vxl-text-muted)]">
                  Bakes cavity ambient occlusion, crisp edge highlights, and warm/cool sunlight directly into your voxel colors.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Cavity AO Darken</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(shadeOpts.aoStrength * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.8}
                      step={0.02}
                      value={shadeOpts.aoStrength}
                      onChange={(e) =>
                        setShadeOpts((p) => ({ ...p, aoStrength: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Edge Highlight</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(shadeOpts.edgeHighlight * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.7}
                      step={0.02}
                      value={shadeOpts.edgeHighlight}
                      onChange={(e) =>
                        setShadeOpts((p) => ({ ...p, edgeHighlight: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Sun Shading</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(shadeOpts.sunStrength * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.7}
                      step={0.02}
                      value={shadeOpts.sunStrength}
                      onChange={(e) =>
                        setShadeOpts((p) => ({ ...p, sunStrength: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Warm / Cool Shift</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(shadeOpts.warmTint * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={shadeOpts.warmTint}
                      onChange={(e) =>
                        setShadeOpts((p) => ({ ...p, warmTint: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Sun Angle</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {shadeOpts.sunAzimuth}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={5}
                      value={shadeOpts.sunAzimuth}
                      onChange={(e) =>
                        setShadeOpts((p) => ({ ...p, sunAzimuth: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-secondary)]">Painterly Grain</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(shadeOpts.grainStrength * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.35}
                      step={0.01}
                      value={shadeOpts.grainStrength}
                      onChange={(e) =>
                        setShadeOpts((p) => ({ ...p, grainStrength: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ==================== 6. ARRAY, RADIAL & SCATTER ==================== */}
            {activeTab === 'array' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'grid', label: 'Grid Array' },
                      { id: 'radial', label: 'Radial / Spiral' },
                      { id: 'scatter', label: 'Organic Scatter' },
                    ] as Array<{ id: ArrayMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setArrayOpts((p) => ({ ...p, mode: m.id }))}
                      className={`h-8 rounded-md text-xs font-medium cursor-pointer ${
                        arrayOpts.mode === m.id
                          ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                          : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {arrayOpts.mode === 'grid' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { label: 'Count X', key: 'countX', min: 1 },
                        { label: 'Gap X', key: 'spacingX', min: -32 },
                        { label: 'Count Y', key: 'countY', min: 1 },
                        { label: 'Gap Y', key: 'spacingY', min: -32 },
                        { label: 'Count Z', key: 'countZ', min: 1 },
                        { label: 'Gap Z', key: 'spacingZ', min: -32 },
                      ] as const
                    ).map((f) => (
                      <div key={f.key} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--vxl-text-secondary)]">{f.label}</span>
                          <input
                            type="number"
                            min={f.min}
                            value={arrayOpts[f.key]}
                            onChange={(e) =>
                              setArrayOpts((p) => ({
                                ...p,
                                [f.key]: Math.max(f.min, parseInt(e.target.value, 10) || f.min),
                              }))
                            }
                            className="w-16 h-5 px-1 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-right font-mono text-[11px] text-[var(--vxl-text-primary)]"
                          />
                        </div>
                        <input
                          type="range"
                          min={f.min < 0 ? -8 : 1}
                          max={Math.max(f.min < 0 ? 16 : 10, arrayOpts[f.key])}
                          value={arrayOpts[f.key]}
                          onChange={(e) =>
                            setArrayOpts((p) => ({ ...p, [f.key]: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {arrayOpts.mode === 'radial' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[var(--vxl-text-secondary)]">Instances</span>
                        <span className="font-mono text-[var(--vxl-text-primary)]">
                          {arrayOpts.radialCount}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={Math.max(24, arrayOpts.radialCount)}
                        value={arrayOpts.radialCount}
                        onChange={(e) =>
                          setArrayOpts((p) => ({ ...p, radialCount: Number(e.target.value) }))
                        }
                        className="w-full"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[var(--vxl-text-secondary)]">Radius (vox)</span>
                        <span className="font-mono text-[var(--vxl-text-primary)]">
                          {arrayOpts.radialRadius}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(40, arrayOpts.radialRadius)}
                        value={arrayOpts.radialRadius}
                        onChange={(e) =>
                          setArrayOpts((p) => ({ ...p, radialRadius: Number(e.target.value) }))
                        }
                        className="w-full"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[var(--vxl-text-secondary)]">Arc Degrees</span>
                        <span className="font-mono text-[var(--vxl-text-primary)]">
                          {arrayOpts.radialArc}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={30}
                        max={720}
                        step={15}
                        value={arrayOpts.radialArc}
                        onChange={(e) =>
                          setArrayOpts((p) => ({ ...p, radialArc: Number(e.target.value) }))
                        }
                        className="w-full"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[var(--vxl-text-secondary)]">Spiral Rise / Step</span>
                        <span className="font-mono text-[var(--vxl-text-primary)]">
                          {arrayOpts.radialRise}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-6}
                        max={10}
                        value={arrayOpts.radialRise}
                        onChange={(e) =>
                          setArrayOpts((p) => ({ ...p, radialRise: Number(e.target.value) }))
                        }
                        className="w-full"
                      />
                    </div>
                    <label className="col-span-2 flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-xs cursor-pointer">
                      <span>Rotate Clones Around Ring (90° snaps)</span>
                      <input
                        type="checkbox"
                        checked={arrayOpts.radialRotate90}
                        onChange={(e) =>
                          setArrayOpts((p) => ({ ...p, radialRotate90: e.target.checked }))
                        }
                        className="accent-[var(--vxl-accent)] w-4 h-4"
                      />
                    </label>
                  </div>
                )}

                {arrayOpts.mode === 'scatter' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--vxl-text-primary)]">
                        Scatter Seed
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setArrayOpts((p) => ({
                            ...p,
                            scatterSeed: Math.floor(Math.random() * 99999),
                          }))
                        }
                        className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
                      >
                        <Dices className="w-3 h-3" /> #{arrayOpts.scatterSeed}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--vxl-text-secondary)]">Clones</span>
                          <span className="font-mono text-[var(--vxl-text-primary)]">
                            {arrayOpts.scatterCount}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={2}
                          max={Math.max(30, arrayOpts.scatterCount)}
                          value={arrayOpts.scatterCount}
                          onChange={(e) =>
                            setArrayOpts((p) => ({ ...p, scatterCount: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--vxl-text-secondary)]">Spread Radius</span>
                          <span className="font-mono text-[var(--vxl-text-primary)]">
                            {arrayOpts.scatterRadius}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={4}
                          max={Math.max(60, arrayOpts.scatterRadius)}
                          value={arrayOpts.scatterRadius}
                          onChange={(e) =>
                            setArrayOpts((p) => ({ ...p, scatterRadius: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </div>
                    </div>
                    <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-xs cursor-pointer">
                      <span>Random 90° Yaw Rotations</span>
                      <input
                        type="checkbox"
                        checked={arrayOpts.scatterRandomYaw}
                        onChange={(e) =>
                          setArrayOpts((p) => ({ ...p, scatterRandomYaw: e.target.checked }))
                        }
                        className="accent-[var(--vxl-accent)] w-4 h-4"
                      />
                    </label>
                  </div>
                )}

                <label className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-xs cursor-pointer">
                  <div>
                    <span className="font-medium text-[var(--vxl-text-primary)] block">
                      Merge Into Single Shape
                    </span>
                    <span className="text-[11px] text-[var(--vxl-text-muted)]">
                      Uncheck to create separate editable shapes inside a Group
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={arrayOpts.mergeIntoSingle}
                    onChange={(e) =>
                      setArrayOpts((p) => ({ ...p, mergeIntoSingle: e.target.checked }))
                    }
                    className="accent-[var(--vxl-accent)] w-4 h-4 shrink-0"
                  />
                </label>
              </div>
            )}

            {/* ==================== 7. BOOLEAN CSG ==================== */}
            {activeTab === 'boolean' && (
              <div className="space-y-3.5">
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  Combine, carve, or intersect{' '}
                  <strong className="text-[var(--vxl-text-primary)]">
                    {isMultiShape
                      ? `${activeSelectedShapes.length} selected shapes`
                      : effectiveShape.name}
                  </strong>{' '}
                  with another shape in world space.
                </p>

                {otherShapes.length === 0 ? (
                  <div className="p-4 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-xs text-[var(--vxl-text-muted)] text-center">
                    Add a second shape to the scene to perform Boolean CSG operations.
                  </div>
                ) : (
                  <>
                    <div className="space-y-1">
                      <span className="text-[11px] text-[var(--vxl-text-muted)] block">
                        Target Shape
                      </span>
                      <select
                        value={boolOpts.targetShapeId}
                        onChange={(e) =>
                          setBoolOpts((p) => ({ ...p, targetShapeId: e.target.value }))
                        }
                        className="w-full h-8 px-2.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-xs text-[var(--vxl-text-primary)]"
                      >
                        {otherShapes.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({getVoxelCount(s.voxels).toLocaleString()} vox)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] text-[var(--vxl-text-muted)] block">
                        Operation
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'subtract', label: 'Subtract (Carve)' },
                            { id: 'union', label: 'Union (Merge)' },
                            { id: 'intersect', label: 'Intersect' },
                          ] as Array<{ id: BooleanOperation; label: string }>
                        ).map((op) => (
                          <button
                            key={op.id}
                            type="button"
                            onClick={() => setBoolOpts((p) => ({ ...p, operation: op.id }))}
                            className={`h-8 px-2 rounded text-[11px] font-medium cursor-pointer ${
                              boolOpts.operation === op.id
                                ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                                : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                            }`}
                          >
                            {op.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[11px] text-[var(--vxl-text-muted)] block">
                        Target Offset Nudge (voxels)
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { key: 'offsetX', label: 'X' },
                            { key: 'offsetY', label: 'Y' },
                            { key: 'offsetZ', label: 'Z' },
                          ] as const
                        ).map((ax) => (
                          <label
                            key={ax.key}
                            className="flex items-center gap-1.5 px-2 h-8 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)]"
                          >
                            <span className="text-[10px] font-mono text-[var(--vxl-text-muted)]">
                              {ax.label}
                            </span>
                            <input
                              type="number"
                              step={1}
                              value={boolOpts[ax.key]}
                              onChange={(e) =>
                                setBoolOpts((p) => ({
                                  ...p,
                                  [ax.key]: parseInt(e.target.value, 10) || 0,
                                }))
                              }
                              className="w-full bg-transparent text-xs font-mono text-[var(--vxl-text-primary)] focus:outline-none"
                            />
                          </label>
                        ))}
                      </div>
                    </div>

                    {boolOpts.operation !== 'subtract' && (
                      <label className="flex items-center justify-between p-2.5 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-xs cursor-pointer">
                        <span>Keep Target Shape Colors</span>
                        <input
                          type="checkbox"
                          checked={boolOpts.keepTargetColor}
                          onChange={(e) =>
                            setBoolOpts((p) => ({ ...p, keepTargetColor: e.target.checked }))
                          }
                          className="accent-[var(--vxl-accent)] w-4 h-4"
                        />
                      </label>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ==================== 8. HOLLOW / TRIM INTERIOR / PLANAR SLICE-CUT ==================== */}
            {activeTab === 'hollow' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'trim_interior', label: 'Trim Buried' },
                      { id: 'shell', label: 'Hollow Shell' },
                      { id: 'slice_cut', label: 'Planar Cut' },
                    ] as Array<{ id: HollowMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setHollowOpts((p) => ({ ...p, mode: m.id }))}
                      className={`h-8 px-2 rounded text-[11px] font-medium cursor-pointer ${
                        hollowOpts.mode === m.id
                          ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                          : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {hollowOpts.mode === 'trim_interior' && (
                  <div className="p-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-xs text-[var(--vxl-text-secondary)] space-y-1.5">
                    <p className="font-medium text-[var(--vxl-text-primary)]">
                      Optimize Hidden Voxels
                    </p>
                    <p className="text-[11px] text-[var(--vxl-text-muted)] leading-relaxed">
                      Removes every completely surrounded interior voxel so the shape looks identical from outside while drastically reducing memory and file size.
                    </p>
                    {deltaCount < 0 && (
                      <p className="text-xs font-mono text-emerald-400 pt-1">
                        Saves {Math.abs(deltaCount).toLocaleString()} hidden voxels (
                        {Math.round((Math.abs(deltaCount) / Math.max(1, origCount)) * 100)}%)
                      </p>
                    )}
                  </div>
                )}

                {hollowOpts.mode === 'shell' && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--vxl-text-secondary)]">Wall Shell Thickness</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {hollowOpts.thickness} vox
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={8}
                      value={hollowOpts.thickness}
                      onChange={(e) =>
                        setHollowOpts((p) => ({ ...p, thickness: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>
                )}

                {hollowOpts.mode === 'slice_cut' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['x', 'y', 'z'] as const).map((ax) => (
                        <button
                          key={ax}
                          type="button"
                          onClick={() => setHollowOpts((p) => ({ ...p, cutAxis: ax }))}
                          className={`h-7 rounded text-xs font-mono uppercase cursor-pointer ${
                            hollowOpts.cutAxis === ax
                              ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                              : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                          }`}
                        >
                          {ax}-Axis
                        </button>
                      ))}
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--vxl-text-secondary)]">Cut Position</span>
                        <span className="font-mono text-[var(--vxl-text-primary)]">
                          {Math.round(hollowOpts.cutRatio * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={0.95}
                        step={0.02}
                        value={hollowOpts.cutRatio}
                        onChange={(e) =>
                          setHollowOpts((p) => ({ ...p, cutRatio: Number(e.target.value) }))
                        }
                        className="w-full"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['below', 'above'] as const).map((side) => (
                        <button
                          key={side}
                          type="button"
                          onClick={() => setHollowOpts((p) => ({ ...p, cutKeepSide: side }))}
                          className={`h-7 rounded text-xs font-medium cursor-pointer ${
                            hollowOpts.cutKeepSide === side
                              ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                              : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                          }`}
                        >
                          Keep {side === 'below' ? 'Lower Half' : 'Upper Half'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ==================== 7 NEW PROCEDURAL MODIFIERS ==================== */}
            <ExtraModifierControls
              activeTab={activeTab}
              deformOpts={deformOpts}
              onChangeDeform={setDeformOpts}
              outlineOpts={outlineOpts}
              onChangeOutline={setOutlineOpts}
              patternOpts={patternOpts}
              onChangePattern={setPatternOpts}
              shatterOpts={shatterOpts}
              onChangeShatter={setShatterOpts}
              ditherOpts={ditherOpts}
              onChangeDither={setDitherOpts}
              cleanupOpts={cleanupOpts}
              onChangeCleanup={setCleanupOpts}
              symmetryOpts={symmetryOpts}
              onChangeSymmetry={setSymmetryOpts}
              splitIntoShapes={splitIntoShapes}
              onToggleSplitIntoShapes={setSplitIntoShapes}
            />

            {/* ==================== V1.1 ORGANIC & GEOLOGICAL MODIFIERS ==================== */}
            {(activeTab === 'island_taper' ||
              activeTab === 'flora_scatter' ||
              activeTab === 'terraces' ||
              activeTab === 'ivy_overgrow') && (
              <V11ModifierControls
                activeTab={activeTab}
                islandTaperOpts={islandTaperOpts}
                setIslandTaperOpts={setIslandTaperOpts}
                floraScatterOpts={floraScatterOpts}
                setFloraScatterOpts={setFloraScatterOpts}
                terracesOpts={terracesOpts}
                setTerracesOpts={setTerracesOpts}
                ivyOvergrowOpts={ivyOvergrowOpts}
                setIvyOvergrowOpts={setIvyOvergrowOpts}
              />
            )}

            {/* ==================== REGION BOX MASK (ALL NON-ARRAY MODIFIERS) ==================== */}
            {activeTab !== 'array' && (
              <div className="pt-3 border-t border-[var(--vxl-border-subtle)] space-y-2">
                <button
                  type="button"
                  onClick={() => setRegionOpen((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <BoxSelect className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
                    Region Box Mask {regionMask.enabled ? '(Active)' : '(Optional)'}
                  </span>
                  <span className="text-[10px] text-[var(--vxl-text-muted)]">
                    {regionOpen ? 'Hide' : 'Configure'}
                  </span>
                </button>
                {regionOpen && (
                  <div className="p-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-2">
                    <label className="flex items-center justify-between text-xs cursor-pointer">
                      <span>Restrict modifier to X/Y/Z sub-box</span>
                      <input
                        type="checkbox"
                        checked={regionMask.enabled}
                        onChange={(e) =>
                          setRegionMask((p) => ({ ...p, enabled: e.target.checked }))
                        }
                        className="accent-[var(--vxl-accent)] w-4 h-4"
                      />
                    </label>
                    {regionMask.enabled && (
                      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                        {(
                          [
                            { label: 'Min X', key: 'minX' },
                            { label: 'Max X', key: 'maxX' },
                            { label: 'Min Y', key: 'minY' },
                            { label: 'Max Y', key: 'maxY' },
                            { label: 'Min Z', key: 'minZ' },
                            { label: 'Max Z', key: 'maxZ' },
                          ] as const
                        ).map((f) => (
                          <label
                            key={f.key}
                            className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)]"
                          >
                            <span className="text-[var(--vxl-text-muted)]">{f.label}</span>
                            <input
                              type="number"
                              value={regionMask[f.key]}
                              onChange={(e) =>
                                setRegionMask((p) => ({
                                  ...p,
                                  [f.key]: parseInt(e.target.value, 10) || 0,
                                }))
                              }
                              className="w-14 bg-transparent text-right font-mono text-[var(--vxl-text-primary)] focus:outline-none"
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)] shrink-0">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {isMultiShape && !(activeTab === 'array' && !arrayOpts.mergeIntoSingle) && (
              <label className="flex items-center gap-2 text-xs text-[var(--vxl-text-primary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={mergeMultiIntoOne}
                  onChange={(e) => setMergeMultiIntoOne(e.target.checked)}
                  className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
                />
                <span>Merge into 1 shape</span>
              </label>
            )}
            {!(activeTab === 'array' && !arrayOpts.mergeIntoSingle) && onApplySplitShapes && (
              <label
                className="flex items-center gap-2 text-xs text-[var(--vxl-text-primary)] cursor-pointer select-none"
                title="Splits disconnected pieces (or individual shatter shards) into separate shapes inside one group folder"
              >
                <input
                  type="checkbox"
                  checked={splitIntoShapes}
                  onChange={(e) => setSplitIntoShapes(e.target.checked)}
                  className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
                />
                <span>Split into separate shapes</span>
              </label>
            )}
            {!isMultiShape && (activeTab === 'array' && !arrayOpts.mergeIntoSingle) && (
              <span className="text-xs text-[var(--vxl-text-muted)] hidden sm:inline">
                Undoable with Ctrl+Z after applying
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-secondary)] cursor-pointer"
            >
              Cancel
            </button>
            {!isMultiShape &&
              onAddToStack &&
              activeTab !== 'boolean' &&
              !(activeTab === 'array' && !arrayOpts.mergeIntoSingle) && (
                <button
                  type="button"
                  onClick={() => {
                    const optsMap: Record<ProceduralModifierType, unknown> = {
                      bricks: brickOpts,
                      weathering: weatherOpts,
                      facade: facadeOpts,
                      sculpt: sculptOpts,
                      autoshade: shadeOpts,
                      array: arrayOpts,
                      boolean: boolOpts,
                      hollow: hollowOpts,
                      deform: deformOpts,
                      outline: outlineOpts,
                      pattern: patternOpts,
                      shatter: shatterOpts,
                      dither: ditherOpts,
                      cleanup: cleanupOpts,
                      symmetry: symmetryOpts,
                      island_taper: islandTaperOpts,
                      flora_scatter: floraScatterOpts,
                      terraces: terracesOpts,
                      ivy_overgrow: ivyOvergrowOpts,
                    };
                    onAddToStack(
                      effectiveShape.id,
                      activeTab,
                      activeMeta.shortLabel,
                      { ...(optsMap[activeTab] as Record<string, unknown>) }
                    );
                    onClose();
                  }}
                  className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-accent-soft)] cursor-pointer"
                >
                  Add to Stack
                </button>
              )}
            {!(activeTab === 'array' && !arrayOpts.mergeIntoSingle) && (
              <button
                type="button"
                onClick={() => handleApply('duplicate')}
                className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
              >
                <CopyPlus className="w-3.5 h-3.5" />
                Apply as Copy
              </button>
            )}
            <button
              type="button"
              onClick={() => handleApply('replace')}
              className="h-8 px-4 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              {activeTab === 'array' && !arrayOpts.mergeIntoSingle
                ? 'Spawn Array Group'
                : splitIntoShapes && onApplySplitShapes
                ? isMultiShape
                  ? `Split & Group (${activeSelectedShapes.length})`
                  : 'Split into Group'
                : isMultiShape
                ? mergeMultiIntoOne
                  ? 'Merge & Apply as 1 Shape'
                  : `Apply to Group (${activeSelectedShapes.length})`
                : 'Apply to Shape'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
