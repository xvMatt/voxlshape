import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MousePointer2,
  Move,
  RotateCw,
  RotateCcw,
  Maximize2,
  PlusSquare,
  Eraser,
  Paintbrush,
  Sparkles,
  SprayCan,
  SunMoon,
  PaintBucket,
  ArrowUpFromLine,
  BoxSelect,
  Pipette,
  Undo2,
  Redo2,
  FolderOpen,
  Plus,
  Grid3x3,
  Box,
  Focus,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  ChevronDown,
  ChevronUp,
  Layers,
  Palette,
  FilePlus2,
  Smartphone,
  Monitor,
  Hand,
  Menu,
  X,
  Eye,
  Minus,
  Wand2,
  Scissors,
  Command,
  Circle,
  Stamp,
  Ruler,
  SlidersHorizontal,
  Upload,
  Settings,
} from 'lucide-react';
import {
  AnimationInterpolation,
  BrushColorMode,
  BrushPaintTarget,
  BrushSettings,
  BrushTip,
  CameraBookmark,
  HistoryEntryMeta,
  LibraryModelItem,
  LightingPreset,
  MaterialFinish,
  MeasurePoints,
  PaletteGeneratorConfig,
  PaletteSwatch,
  ProceduralModifierType,
  ReferenceBlueprint,
  RenderStudioSettings,
  ShapeGeneratorParams,
  ShapeGroup,
  SliceSettings,
  StampAsset,
  ToolMode,
  TransformMode,
  Vec3,
  ViewportSettings,
  VoxelAnimationClip,
  VoxelMaterial,
  VoxelMaterialOverrides,
  VoxelModel,
  VoxelShape,
  VoxelSubSelection,
  WholeShapePaintConfig,
  WholeShapePaintMode,
} from './types/voxel';
import {
  VoxelViewport,
  VoxelViewportHandle,
  CameraPreset,
  VoxelStrokeDelta,
} from './components/VoxelViewport';
import { createCustomVoxelMaterial } from './engine/voxelMaterials';
import { ShapesPanel, AlignMode } from './components/ShapesPanel';
import { PalettePanel } from './components/PalettePanel';
import { ShapeCreatorModal } from './components/ShapeCreatorModal';
import { ModelLibraryModal } from './components/ModelLibraryModal';
import { ThemeStudioModal } from './components/ThemeStudioModal';
import { SettingsModal, SettingsTab } from './components/SettingsModal';
import {
  loadSimpleModeConfig,
  SIMPLE_MODE_STORAGE_KEY,
  SimpleModeConfig,
} from './types/settings';
import { ProceduralModifiersModal } from './components/ProceduralModifiersModal';
import { SliceBlueprintsModal } from './components/SliceBlueprintsModal';
import { SlicePainterModal } from './components/SlicePainterModal';
import {
  ImportExportStudioModal,
  ImportExportStudioTab,
} from './components/ImportExportStudioModal';
import { PaletteAuditModal } from './components/PaletteAuditModal';
import { StudioSideToolsModal, StudioToolsTab } from './components/StudioSideToolsModal';
import {
  MenuDivider,
  MenuDropdown,
  MenuItem,
  MenuSectionLabel,
  ViewSettingsPopover,
} from './components/StudioMenus';
import { CanvasDock } from './components/CanvasDock';
import { extractVoxelsByKeys, replaceColorInVoxels } from './engine/sculptGeometry';
import { rebuildShapeFromStack } from './engine/modifierStack';
import { snapVoxelsToPalette } from './engine/paletteAudit';
import {
  getDescendantGroupIds,
  getGroupMemberShapeIds,
  isGroupInsideAncestor,
} from './engine/groupUtils';
import {
  CommandPaletteModal,
  CommandItem,
  DEFAULT_KEYBINDS,
  KeybindActionId,
} from './components/CommandPaletteModal';
import { AnimationTimelinePanel } from './components/AnimationTimelinePanel';
import { ShaderConsoleModal } from './components/ShaderConsoleModal';
import {
  clearIndexedDbAutosave,
  getIndexedDbAutosaveMeta,
  saveModelToIndexedDb,
} from './engine/autosaveDb';
import {
  createPresetAnimationClip,
  deleteKeyframe as deleteAnimKeyframe,
  evaluateAnimationClip,
  upsertKeyframe,
} from './engine/animationEngine';
import {
  PathTracedRenderHandle,
  PathTracedRenderViewport,
} from './components/PathTracedRenderViewport';
import {
  DEFAULT_PATHTRACER_SETTINGS,
  PathTracerSettings,
  RenderInspectorPanel,
} from './components/RenderInspectorPanel';
import { StudioTheme } from './types/theme';
import {
  applyThemeToDocument,
  loadSavedTheme,
  saveThemeToStorage,
} from './engine/themeEngine';
import { performMultiShapeBoolean } from './engine/booleanOps';
import { voxelizeMeshFile } from './engine/advancedImportExport';
import { buildExplorerRoverModel, getStarterLibraryModels } from './engine/starterModels';
import {
  cloneShape,
  flipShapeVoxels,
  generateId,
  getModelWorldBounds,
  getShapeBounds,
  getVoxelCount,
  integerPivotForBounds,
  mergeShapesIntoOne,
  parseVoxelKey,
  parseVoxelKeyInto,
  rotateShapeVoxels90,
  rotateShapeVoxelsEuler,
  splitShapeByIslands,
  voxelKey,
} from './engine/voxelMath';
import {
  resizeShapeVoxelsSmart,
  scaleShapeVoxelsSmart,
  VoxelScaleMode,
} from './engine/voxelScale';
import {
  describeToolColorSource,
  paintEntireShapeVoxels,
  resolveBrushColorPool,
} from './engine/shapePainter';
import { createVoxelShapeFromParams, SHAPE_PRIMITIVES } from './engine/shapeGenerators';
import {
  extractPaletteFromShapes,
  generateGoodPalette,
  remapVoxelsToPalette,
} from './engine/paletteGenerator';
import {
  exportEachShapeToSeparateVoxZip,
  exportModelToMagicaVoxel,
  exportModelToObj,
  exportShapeToMagicaVoxel,
  parseMagicaVoxelBuffer,
  parseModelFromJson,
  sanitizeVoxFilename,
} from './engine/ioFormats';
import { exportModelToVxlsAsync, parseVxlsBufferAsync } from './engine/vxlsFormat';
import { parseMinecraftSchematicBuffer } from './engine/minecraftImport';
import { exportModelToGLTF, exportModelToSTL } from './engine/exportStudio';
import {
  generateShapeInRust,
  isTauriDesktop,
  saveBlobNative,
} from './engine/tauriBridge';

const SAVED_LIBRARY_KEY = 'voxlshape_voxel_library_v1';
const AUTOSAVE_MODEL_KEY = 'voxlshape_voxel_autosave_v1';
const KEYBINDS_STORAGE_KEY = 'voxlshape_keybinds_v1';

function loadSavedKeybinds(): Record<KeybindActionId, string> {
  try {
    const raw = localStorage.getItem(KEYBINDS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEYBINDS };
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return { ...DEFAULT_KEYBINDS, ...parsed };
    }
  } catch {
    // Fall back to defaults
  }
  return { ...DEFAULT_KEYBINDS };
}

type HistoryEntry =
  | VoxelShape[]
  | {
      kind: 'delta';
      deltas: VoxelStrokeDelta[];
    };

interface HistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
}

function isDeltaEntry(entry: HistoryEntry): entry is { kind: 'delta'; deltas: VoxelStrokeDelta[] } {
  return !Array.isArray(entry) && entry.kind === 'delta';
}

function applyDeltasToShapes(
  currShapes: VoxelShape[],
  deltas: VoxelStrokeDelta[],
  direction: 'undo' | 'redo'
): VoxelShape[] {
  const byId = new Map(deltas.map((d) => [d.shapeId, d]));
  return currShapes.map((s) => {
    const d = byId.get(s.id);
    if (!d) return s;

    const voxPatch = direction === 'undo' ? d.prevVoxels : d.nextVoxels;
    const voxKeys = Object.keys(voxPatch);
    let nextVoxels = s.voxels;
    if (voxKeys.length > 0) {
      nextVoxels = { ...s.voxels };
      for (const k of voxKeys) {
        const val = voxPatch[k];
        if (val === null) delete nextVoxels[k];
        else nextVoxels[k] = val;
      }
    }

    const matPatch = direction === 'undo' ? d.prevMaterials : d.nextMaterials;
    let nextMaterials = s.voxelMaterials;
    if (matPatch) {
      const matKeys = Object.keys(matPatch);
      if (matKeys.length > 0) {
        const copy = s.voxelMaterials ? { ...s.voxelMaterials } : {};
        for (const k of matKeys) {
          const val = matPatch[k];
          if (val === null) delete copy[k];
          else copy[k] = val;
        }
        nextMaterials = Object.keys(copy).length > 0 ? copy : undefined;
      }
    }

    const gen = direction === 'undo' ? d.prevGenerator : d.nextGenerator;
    const painted = direction === 'undo' ? d.prevGeneratorPainted : d.nextGeneratorPainted;

    return {
      ...s,
      voxels: nextVoxels,
      voxelMaterials: nextMaterials,
      generator: gen === null ? undefined : gen ?? s.generator,
      generatorPainted: gen === null ? false : painted ?? s.generatorPainted,
    };
  });
}

function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function downloadBlob(blob: Blob, filename: string) {
  if (isTauriDesktop()) {
    void saveBlobNative(blob, filename).then((status) => {
      if (status === 'unsupported') {
        triggerBrowserDownload(blob, filename);
      }
    });
    return;
  }
  triggerBrowserDownload(blob, filename);
}

function loadInitialModel(): VoxelModel {
  try {
    const raw = localStorage.getItem(AUTOSAVE_MODEL_KEY);
    if (raw) {
      const parsed = parseModelFromJson(raw);
      if (parsed.shapes.length > 0) {
        return {
          ...parsed,
          shapes: parsed.shapes.map((s) => ({
            ...s,
            position: [
              Math.round(s.position[0]),
              Math.round(s.position[1]),
              Math.round(s.position[2]),
            ],
            pivot: [Math.round(s.pivot[0]), Math.round(s.pivot[1]), Math.round(s.pivot[2])],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
          })),
        };
      }
    }
  } catch {
    // Fall through to starter model
  }
  return buildExplorerRoverModel();
}

function loadSavedLibrary(): LibraryModelItem[] {
  try {
    const raw = localStorage.getItem(SAVED_LIBRARY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

const AUTOSAVE_STORAGE_KEY = 'voxlshape_autosave_v1';
const BOOKMARKS_STORAGE_KEY = 'voxlshape_camera_bookmarks_v1';
const STAMPS_STORAGE_KEY = 'voxlshape_stamps_v1';

const DEFAULT_RENDER_STUDIO: RenderStudioSettings = {
  sunAzimuth: 42,
  sunElevation: 56,
  customSunEnabled: false,
  skyGradientEnabled: false,
  skyTopColor: '#1e3a5f',
  skyBottomColor: '#0f172a',
  bloomEnabled: false,
  bloomStrength: 0.55,
  bloomThreshold: 0.72,
  emissiveLightsEnabled: false,
  showDimensionOverlay: false,
  exposure: 1.08,
};

const TOOL_ITEMS: Array<{
  id: ToolMode;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'transform' | 'sculpt' | 'paint';
}> = [
  { id: 'select', label: 'Select & Move', shortcut: 'V', icon: MousePointer2, group: 'transform' },
  { id: 'box_select', label: 'Box Select', shortcut: '', icon: BoxSelect, group: 'transform' },
  { id: 'magic_wand', label: 'Magic Wand', shortcut: '', icon: Wand2, group: 'transform' },
  { id: 'measure', label: 'Ruler / Measure', shortcut: '', icon: Ruler, group: 'transform' },
  { id: 'add', label: 'Build Brush', shortcut: 'B', icon: PlusSquare, group: 'sculpt' },
  { id: 'erase', label: 'Erase Brush', shortcut: 'E', icon: Eraser, group: 'sculpt' },
  { id: 'box_drag', label: 'Box Drag', shortcut: 'U', icon: BoxSelect, group: 'sculpt' },
  { id: 'line_drag', label: '3D Line Drag', shortcut: '', icon: Minus, group: 'sculpt' },
  { id: 'cylinder_drag', label: 'Cylinder Drag', shortcut: '', icon: Layers, group: 'sculpt' },
  { id: 'sphere_drag', label: 'Sphere Drag', shortcut: '', icon: Circle, group: 'sculpt' },
  { id: 'stamp', label: 'Stamp Brush', shortcut: '', icon: Stamp, group: 'sculpt' },
  { id: 'extrude', label: 'Face Extrude', shortcut: 'X', icon: ArrowUpFromLine, group: 'sculpt' },
  { id: 'paint', label: 'Solid Paint', shortcut: 'P', icon: Paintbrush, group: 'paint' },
  { id: 'noise_paint', label: 'Noise Brush', shortcut: 'N', icon: Sparkles, group: 'paint' },
  { id: 'spray', label: 'Spray Brush', shortcut: 'A', icon: SprayCan, group: 'paint' },
  { id: 'shade', label: 'Shade Brush', shortcut: 'D', icon: SunMoon, group: 'paint' },
  { id: 'bucket', label: 'Flood Fill', shortcut: 'K', icon: PaintBucket, group: 'paint' },
  { id: 'eyedropper', label: 'Eyedropper', shortcut: 'I', icon: Pipette, group: 'paint' },
];

const UI_MODE_STORAGE_KEY = 'voxlshape_ui_mode_v1';
const UI_STYLE_STORAGE_KEY = 'voxlshape_ui_style_v1';
const AUTOSAVE_ENABLED_KEY = 'voxlshape_autosave_enabled_v1';

const TOOL_GROUP_LABELS: Record<'transform' | 'sculpt' | 'paint', string> = {
  transform: 'Transform',
  sculpt: 'Sculpt',
  paint: 'Paint',
};

export default function App() {
  const viewportRef = useRef<VoxelViewportHandle | null>(null);

  const [model, setModel] = useState<VoxelModel>(() => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as VoxelModel;
        if (parsed && Array.isArray(parsed.shapes) && parsed.shapes.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Ignore corrupt autosave
    }
    return loadInitialModel();
  });
  const [history, setHistory] = useState<HistoryState>({ past: [], future: [] });
  const [historyMetas, setHistoryMetas] = useState<HistoryEntryMeta[]>(() => [
    {
      label: 'Initial Scene',
      timestamp: Date.now(),
      shapeCount: 0,
      voxelCount: 0,
    },
  ]);
  const [selectedShapeIds, setSelectedShapeIds] = useState<string[]>(() =>
    model.shapes[0] ? [model.shapes[0].id] : []
  );
  const [clipboardShapes, setClipboardShapes] = useState<VoxelShape[]>([]);

  // Active tools & brush state
  const [activeTool, setActiveTool] = useState<ToolMode>('select');
  const [transformMode, setTransformMode] = useState<TransformMode>('translate');
  const [scaleMode, setScaleMode] = useState<VoxelScaleMode>('auto');
  const [activeColor, setActiveColor] = useState<string>(
    () => model.palette[8]?.hex || '#4f86f7'
  );
  const [brush, setBrush] = useState<BrushSettings>({
    size: 1,
    tip: 'cube',
    sprayDensity: 0.45,
    noiseVariance: 0.22,
    shadeStrength: 0.1,
    shadeMode: 'lighten',
    colorMode: 'auto',
    brushColors: [],
    symmetry: { x: false, y: false, z: false },
  });

  // Viewport display settings
  const [viewportSettings, setViewportSettings] = useState<ViewportSettings>({
    showGrid: true,
    showVoxelEdges: false,
    showBoundingBox: true,
    ambientOcclusion: true,
    orthoCamera: false,
    lighting: 'studio',
    snapTranslate: 1,
    snapRotate: 90,
    transformSpace: 'world',
  });

  // Palette generator config
  const [paletteConfig, setPaletteConfig] = useState<PaletteGeneratorConfig>({
    harmony: 'painterly',
    baseHue: 215,
    saturation: 0.68,
    contrast: 0.78,
    hueShift: 0.65,
    swatchCount: 24,
    seed: 1042,
  });

  // UI chrome state
  const [uiMode, setUiMode] = useState<'simple' | 'advanced'>(() => {
    try {
      return localStorage.getItem(UI_MODE_STORAGE_KEY) === 'simple' ? 'simple' : 'advanced';
    } catch {
      return 'advanced';
    }
  });
  const simpleMode = uiMode === 'simple';
  const [uiStyle, setUiStyle] = useState<'studio' | 'canvas'>(() => {
    try {
      return localStorage.getItem(UI_STYLE_STORAGE_KEY) === 'canvas' ? 'canvas' : 'studio';
    } catch {
      return 'studio';
    }
  });
  const [simpleConfig, setSimpleConfig] = useState<SimpleModeConfig>(() => loadSimpleModeConfig());
  const simpleToolSet = useMemo(() => new Set<ToolMode>(simpleConfig.tools), [simpleConfig.tools]);
  const canShow = useCallback(
    (flag: keyof SimpleModeConfig) => !simpleMode || Boolean(simpleConfig[flag]),
    [simpleMode, simpleConfig]
  );
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('general');
  const [autosaveEnabled, setAutosaveEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTOSAVE_ENABLED_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [toolsExpanded, setToolsExpanded] = useState(true);
  const [rightTab, setRightTab] = useState<'shapes' | 'palette'>('shapes');
  const [rightOpen, setRightOpen] = useState(true);
  const [bottomDockOpen, setBottomDockOpen] = useState(true);
  const [zenMode, setZenMode] = useState(false);
  const [shapeModalOpen, setShapeModalOpen] = useState(false);
  const [modifiersModalOpen, setModifiersModalOpen] = useState(false);
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [sliceBlueprintsOpen, setSliceBlueprintsOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [slicePainterOpen, setSlicePainterOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [importExportInitialTab, setImportExportInitialTab] =
    useState<ImportExportStudioTab>('voxelize');
  const [paletteAuditOpen, setPaletteAuditOpen] = useState(false);
  const [studioToolsOpen, setStudioToolsOpen] = useState(false);
  const [studioToolsTab, setStudioToolsTab] = useState<StudioToolsTab>('render');
  const [shaderConsoleOpen, setShaderConsoleOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [animTime, setAnimTime] = useState(0);
  const [animPlaying, setAnimPlaying] = useState(false);
  const [paletteLinked, setPaletteLinked] = useState(true);
  const [soloActive, setSoloActive] = useState(false);
  const soloVisibilityBackupRef = useRef<Map<string, boolean> | null>(null);
  const [workspaceMode, setWorkspaceMode] = useState<'editor' | 'render'>('editor');
  const [ptSettings, setPtSettings] = useState<PathTracerSettings>(DEFAULT_PATHTRACER_SETTINGS);
  const [ptSamples, setPtSamples] = useState(0);
  const [ptPaused, setPtPaused] = useState(false);
  const [ptVolumeInfo, setPtVolumeInfo] = useState<{
    dims: [number, number, number];
    cellSize: number;
    downsampled: boolean;
    filledCells: number;
  } | null>(null);
  const [ptInitialCam, setPtInitialCam] = useState<{ position: Vec3; target: Vec3 } | null>(null);
  const pathTracerRef = useRef<PathTracedRenderHandle | null>(null);
  const [ptTurntableProgress, setPtTurntableProgress] = useState<{ frame: number; total: number } | null>(null);
  const [viewportDragOver, setViewportDragOver] = useState(false);
  const [autosaveTimestamp, setAutosaveTimestamp] = useState<number | null>(null);
  const [renderStudio, setRenderStudio] = useState<RenderStudioSettings>(DEFAULT_RENDER_STUDIO);
  const [subSelection, setSubSelection] = useState<VoxelSubSelection | null>(null);
  const [magicWandMode, setMagicWandMode] = useState<'connected' | 'all_matching'>('connected');
  const [magicWandTolerance, setMagicWandTolerance] = useState(0.08);
  const [measurePoints, setMeasurePoints] = useState<MeasurePoints>({ start: null, end: null });
  const [bookmarks, setBookmarks] = useState<CameraBookmark[]>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CameraBookmark[]) : [];
    } catch {
      return [];
    }
  });
  const [stamps, setStamps] = useState<StampAsset[]>(() => {
    try {
      const raw = localStorage.getItem(STAMPS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as StampAsset[]) : [];
    } catch {
      return [];
    }
  });
  const [activeStampId, setActiveStampId] = useState<string | null>(null);
  const [slice, setSlice] = useState<SliceSettings>({
    enabled: false,
    axis: 'y',
    position: 12,
    invert: false,
  });
  const [blueprints, setBlueprints] = useState<ReferenceBlueprint[]>([]);
  const [keybinds, setKeybinds] = useState<Record<KeybindActionId, string>>(() =>
    loadSavedKeybinds()
  );
  const [theme, setTheme] = useState<StudioTheme>(() => loadSavedTheme());
  const [libraryInitialTab, setLibraryInitialTab] = useState<'library' | 'import' | 'export'>(
    'library'
  );

  // Persist Simple mode config & auto-save toggle
  useEffect(() => {
    try {
      localStorage.setItem(SIMPLE_MODE_STORAGE_KEY, JSON.stringify(simpleConfig));
    } catch {
      // Ignore storage errors
    }
  }, [simpleConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(AUTOSAVE_ENABLED_KEY, String(autosaveEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [autosaveEnabled]);

  // Hydrate last IndexedDB binary autosave timestamp on mount
  useEffect(() => {
    void getIndexedDbAutosaveMeta().then((meta) => {
      if (meta) setAutosaveTimestamp(meta.timestamp);
    });
  }, []);

  // Binary compressed .vxls IndexedDB auto-save (safe for multi-million-voxel scenes, off JSON quota!)
  useEffect(() => {
    if (!autosaveEnabled) return;
    const timer = window.setTimeout(() => {
      const count = model.shapes.reduce((acc, s) => acc + getVoxelCount(s.voxels), 0);
      void saveModelToIndexedDb(model, count).then((meta) => {
        if (meta) setAutosaveTimestamp(meta.timestamp);
      });
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [model, autosaveEnabled]);

  // 60 FPS animation playback loop directly mutating Three.js transforms (zero React model re-renders!)
  const animPoseRef = useRef<{
    shapes: Map<string, { position?: Vec3; rotation?: Vec3; scale?: Vec3; visible?: boolean }>;
    groups: Map<string, { position?: Vec3; rotation?: Vec3; scale?: Vec3; visible?: boolean }>;
  }>({ shapes: new Map(), groups: new Map() });
  useEffect(() => {
    const clips = model.animations ?? [];
    const activeClip = clips.find((c) => c.id === activeClipId) ?? clips[0] ?? null;
    if (!animPlaying || !activeClip) return;
    let raf = 0;
    let last = performance.now();
    let t = animTime;
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      t += dt;
      const dur = Math.max(0.01, activeClip.duration);
      if (!activeClip.loop && t >= dur) {
        t = dur;
        const pose = evaluateAnimationClip(activeClip, t, animPoseRef.current);
        viewportRef.current?.applyAnimationPose(pose, model.shapes);
        setAnimTime(t);
        setAnimPlaying(false);
        return;
      }
      if (activeClip.loop) t = t % dur;
      const pose = evaluateAnimationClip(activeClip, t, animPoseRef.current);
      viewportRef.current?.applyAnimationPose(pose, model.shapes);
      setAnimTime(t);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [animPlaying, activeClipId, model.animations, model.shapes]);

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarks));
    } catch {
      // ignore
    }
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(STAMPS_STORAGE_KEY, JSON.stringify(stamps));
    } catch {
      // ignore
    }
  }, [stamps]);

  // Persist custom keybinds
  useEffect(() => {
    try {
      localStorage.setItem(KEYBINDS_STORAGE_KEY, JSON.stringify(keybinds));
    } catch {
      // Ignore storage errors
    }
  }, [keybinds]);

  // Apply and persist full color & typography theme live
  useEffect(() => {
    applyThemeToDocument(theme);
    saveThemeToStorage(theme);
  }, [theme]);
  const hoverSepRef = useRef<HTMLSpanElement | null>(null);
  const hoverTextRef = useRef<HTMLSpanElement | null>(null);
  const handleHoverCoordChange = useCallback(
    (info: { shapeName: string; coord: Vec3 } | null) => {
      const sep = hoverSepRef.current;
      const txt = hoverTextRef.current;
      if (!sep || !txt) return;
      if (info) {
        sep.style.display = '';
        txt.style.display = '';
        txt.textContent = `${info.shapeName} (${info.coord[0]}, ${info.coord[1]}, ${info.coord[2]})`;
      } else {
        sep.style.display = 'none';
        txt.style.display = 'none';
        txt.textContent = '';
      }
    },
    []
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Mobile compatibility + manual Mobile/Desktop layout toggle
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [mobileOverride, setMobileOverride] = useState<'auto' | 'mobile' | 'desktop'>('auto');
  const [mobileSheet, setMobileSheet] = useState<
    null | 'tools' | 'shapes' | 'palette' | 'view' | 'menu'
  >(null);
  const [touchOrbitLock, setTouchOrbitLock] = useState(false);

  const mobileMode =
    mobileOverride === 'auto' ? isNarrowViewport : mobileOverride === 'mobile';

  useEffect(() => {
    const onResize = () => {
      setIsNarrowViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Reset touch orbit lock whenever switching back to select tool or leaving mobile mode
  useEffect(() => {
    if (!mobileMode || activeTool === 'select') {
      setTouchOrbitLock(false);
    }
  }, [mobileMode, activeTool]);

  const handleToggleMobileMode = useCallback(() => {
    setMobileOverride((prev) => {
      const currentlyMobile = prev === 'auto' ? isNarrowViewport : prev === 'mobile';
      const next = currentlyMobile ? 'desktop' : 'mobile';
      setMobileSheet(null);
      return next;
    });
  }, [isNarrowViewport]);

  // Model library (starters + localStorage saved)
  const [starterModels] = useState<LibraryModelItem[]>(() => getStarterLibraryModels());
  const [savedModels, setSavedModels] = useState<LibraryModelItem[]>(() => loadSavedLibrary());

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  // Auto-save active model quietly (debounced, skipped for massive >120k voxel models so JSON.stringify never stalls the UI)
  useEffect(() => {
    const count = model.shapes.reduce((acc, s) => acc + getVoxelCount(s.voxels), 0);
    if (count > 120_000) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(AUTOSAVE_MODEL_KEY, JSON.stringify(model));
      } catch {
        // Ignore storage quota errors for massive models
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [model]);

  // Keep valid selection IDs
  useEffect(() => {
    const ids = new Set(model.shapes.map((s) => s.id));
    setSelectedShapeIds((prev) => {
      const valid = prev.filter((id) => ids.has(id));
      if (valid.length === prev.length) return prev;
      return valid;
    });
  }, [model.shapes]);

  // Helper to commit a shapes update onto undo history (adaptive depth prevents OOM on multi-million voxel scenes)
  const commitShapes = useCallback(
    (updater: (prev: VoxelShape[]) => VoxelShape[], label = 'Edit') => {
      setModel((curr) => {
        const nextShapes = updater(curr.shapes);
        const total = nextShapes.reduce((acc, s) => acc + getVoxelCount(s.voxels), 0);
        const maxPast =
          total > 1_000_000
            ? 2
            : total > 400_000
            ? 3
            : total > 200_000
            ? 6
            : total > 60_000
            ? 15
            : 40;
        setHistory((h) => ({
          past: [...h.past.slice(-(maxPast - 1)), curr.shapes],
          future: [],
        }));
        setHistoryMetas((hm) => [
          ...hm.slice(-(maxPast - 1)),
          {
            label,
            timestamp: Date.now(),
            shapeCount: nextShapes.length,
            voxelCount: total,
          },
        ]);
        return { ...curr, shapes: nextShapes, updatedAt: Date.now() };
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const entry = h.past[h.past.length - 1];
      if (isDeltaEntry(entry)) {
        setModel((curr) => ({
          ...curr,
          shapes: applyDeltasToShapes(curr.shapes, entry.deltas, 'undo'),
          updatedAt: Date.now(),
        }));
        return {
          past: h.past.slice(0, -1),
          future: [entry, ...h.future.slice(0, 49)],
        };
      }
      setModel((curr) => ({ ...curr, shapes: entry, updatedAt: Date.now() }));
      return {
        past: h.past.slice(0, -1),
        future: [model.shapes, ...h.future.slice(0, 49)],
      };
    });
  }, [model.shapes]);

  const handleRedo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const entry = h.future[0];
      if (isDeltaEntry(entry)) {
        setModel((curr) => ({
          ...curr,
          shapes: applyDeltasToShapes(curr.shapes, entry.deltas, 'redo'),
          updatedAt: Date.now(),
        }));
        return {
          past: [...h.past.slice(-49), entry],
          future: h.future.slice(1),
        };
      }
      setModel((curr) => ({ ...curr, shapes: entry, updatedAt: Date.now() }));
      return {
        past: [...h.past.slice(-49), model.shapes],
        future: h.future.slice(1),
      };
    });
  }, [model.shapes]);

  // ============================================================
  // Shape Actions (Select, Copy, Paste, Duplicate, Delete, Merge, Split)
  // ============================================================
  const handleToggleUiMode = useCallback(
    (nextMode: 'simple' | 'advanced') => {
      setUiMode(nextMode);
      try {
        localStorage.setItem(UI_MODE_STORAGE_KEY, nextMode);
      } catch {
        // Ignore storage errors
      }
      if (nextMode === 'simple') {
        setActiveTool((curr) => (simpleToolSet.has(curr) ? curr : 'select'));
        if (!simpleConfig.showModifiersButton) setModifiersModalOpen(false);
        if (!simpleConfig.showSliceButton) setSliceBlueprintsOpen(false);
        if (!simpleConfig.showSlicePainterButton) setSlicePainterOpen(false);
        if (!simpleConfig.showVoxelizeButton) setImportExportOpen(false);
        if (!simpleConfig.showAuditButton) setPaletteAuditOpen(false);
        if (!simpleConfig.showStudioButton) setStudioToolsOpen(false);
        if (!simpleConfig.showCommandPaletteButton) setCommandPaletteOpen(false);
        if (!simpleToolSet.has('magic_wand')) setSubSelection(null);
      }
      showToast(nextMode === 'simple' ? 'Simple mode enabled' : 'Advanced mode enabled');
    },
    [showToast, simpleToolSet, simpleConfig]
  );

  const handleChangeUiStyle = useCallback(
    (nextStyle: 'studio' | 'canvas') => {
      setUiStyle(nextStyle);
      try {
        localStorage.setItem(UI_STYLE_STORAGE_KEY, nextStyle);
      } catch {
        // Ignore storage errors
      }
      showToast(
        nextStyle === 'canvas' ? 'Switched to Canvas floating UI' : 'Switched to Classic Studio UI'
      );
    },
    [showToast]
  );

  const handleSwitchWorkspaceMode = useCallback(
    (target: 'editor' | 'render') => {
      if (workspaceMode === target) return;
      if (target === 'render') {
        const cam = viewportRef.current?.getCameraState();
        if (cam) setPtInitialCam({ position: cam.position, target: cam.target });
        setPtSamples(0);
        setPtPaused(false);
        setWorkspaceMode('render');
      } else {
        const cam = pathTracerRef.current?.getCameraState();
        setWorkspaceMode('editor');
        if (cam) {
          window.setTimeout(
            () => viewportRef.current?.setCameraState(cam.position, cam.target),
            40
          );
        }
      }
    },
    [workspaceMode]
  );

  const handleSelectShape = useCallback((id: string | null, additive = false) => {
    setSelectedGroupId(null);
    if (!id) {
      setSelectedShapeIds([]);
      return;
    }
    setSelectedShapeIds((prev) => {
      if (!additive) return [id];
      return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    });
  }, []);

  const handleSelectGroup = useCallback(
    (groupId: string, additive = false) => {
      const groups = model.groups || [];
      const memberIds = getGroupMemberShapeIds(model.shapes, groups, groupId);
      if (!additive) {
        setSelectedGroupId(groupId);
        setSelectedShapeIds(memberIds);
        return;
      }
      setSelectedGroupId(null);
      setSelectedShapeIds((prev) => {
        const next = new Set(prev);
        const allIncluded = memberIds.length > 0 && memberIds.every((id) => next.has(id));
        if (allIncluded) {
          for (const id of memberIds) next.delete(id);
        } else {
          for (const id of memberIds) next.add(id);
        }
        return Array.from(next);
      });
    },
    [model.groups, model.shapes]
  );

  const handleCopyShapes = useCallback(() => {
    const selected = model.shapes.filter((s) => selectedShapeIds.includes(s.id));
    if (selected.length === 0) return;
    const cloned = selected.map((s) => cloneShape(s, [0, 0, 0], s.name));
    setClipboardShapes(cloned);
    // Also mirror to system clipboard silently so user can paste across tabs
    try {
      navigator.clipboard?.writeText(JSON.stringify({ voxlshapeClipboard: true, shapes: cloned })).catch(() => {});
    } catch {
      // Ignore clipboard permissions
    }
    showToast(`Copied ${selected.length} shape${selected.length > 1 ? 's' : ''}`);
  }, [model.shapes, selectedShapeIds, showToast]);

  const handlePasteShapes = useCallback(() => {
    if (clipboardShapes.length === 0) return;
    const pasted = clipboardShapes.map((s) =>
      cloneShape(s, [2, 0, 2], `${s.name.replace(/ Copy$/, '')} Copy`)
    );
    commitShapes((prev) => [...prev, ...pasted]);
    setSelectedShapeIds(pasted.map((s) => s.id));
    // Shift clipboard offset slightly for consecutive pastes
    setClipboardShapes(pasted);
    showToast(`Pasted ${pasted.length} shape${pasted.length > 1 ? 's' : ''}`);
  }, [clipboardShapes, commitShapes, showToast]);

  const handleDuplicateShapes = useCallback(() => {
    const selected = model.shapes.filter((s) => selectedShapeIds.includes(s.id));
    if (selected.length === 0) return;
    const dupes = selected.map((s) => cloneShape(s, [2, 0, 2]));
    commitShapes((prev) => [...prev, ...dupes]);
    setSelectedShapeIds(dupes.map((d) => d.id));
    showToast(`Duplicated ${dupes.length} shape${dupes.length > 1 ? 's' : ''}`);
  }, [model.shapes, selectedShapeIds, commitShapes, showToast]);

  const handleDeleteShapes = useCallback(() => {
    if (selectedGroupId) {
      const groups = model.groups || [];
      const targetGroup = groups.find((g) => g.id === selectedGroupId);
      if (targetGroup) {
        const descIds = getDescendantGroupIds(groups, selectedGroupId);
        const delShapeSet = new Set(
          model.shapes
            .filter((s) => s.groupId && descIds.has(s.groupId))
            .map((s) => s.id)
        );
        const removedCount = delShapeSet.size;
        if (removedCount > 0) {
          const nextShapes = model.shapes.filter((s) => !delShapeSet.has(s.id));
          const total = nextShapes.reduce((acc, s) => acc + getVoxelCount(s.voxels), 0);
          const maxPast =
            total > 1_000_000
              ? 2
              : total > 400_000
              ? 3
              : total > 200_000
              ? 6
              : total > 60_000
              ? 15
              : 40;
          setHistory((h) => ({
            past: [...h.past.slice(-(maxPast - 1)), model.shapes],
            future: [],
          }));
          setHistoryMetas((hm) => [
            ...hm.slice(-(maxPast - 1)),
            {
              label: `Delete group ${targetGroup.name}`,
              timestamp: Date.now(),
              shapeCount: nextShapes.length,
              voxelCount: total,
            },
          ]);
        }
        setModel((curr) => ({
          ...curr,
          groups: (curr.groups || []).filter((g) => !descIds.has(g.id)),
          shapes: curr.shapes.filter((s) => !(s.groupId && descIds.has(s.groupId))),
          updatedAt: Date.now(),
        }));
        setSelectedGroupId(null);
        setSelectedShapeIds([]);
        showToast(
          removedCount > 0
            ? `Deleted group "${targetGroup.name}" (${removedCount} shape${removedCount === 1 ? '' : 's'})`
            : `Deleted group "${targetGroup.name}"`
        );
        return;
      }
      setSelectedGroupId(null);
    }
    if (selectedShapeIds.length === 0) return;
    const delSet = new Set(selectedShapeIds);
    commitShapes((prev) => prev.filter((s) => !delSet.has(s.id)));
    setSelectedShapeIds([]);
    showToast(`Deleted ${delSet.size} shape${delSet.size > 1 ? 's' : ''}`);
  }, [selectedGroupId, model.groups, model.shapes, selectedShapeIds, commitShapes, showToast]);

  const handleSelectAllShapes = useCallback(() => {
    if (model.shapes.length === 0) return;
    setSelectedShapeIds(model.shapes.map((s) => s.id));
    showToast(`Selected all ${model.shapes.length} shape${model.shapes.length > 1 ? 's' : ''}`);
  }, [model.shapes, showToast]);

  const handleMergeSelected = useCallback(() => {
    const selected = model.shapes.filter((s) => selectedShapeIds.includes(s.id));
    if (selected.length < 2) return;
    const merged = mergeShapesIntoOne(selected, `${selected[0].name} Merged`);
    const selSet = new Set(selectedShapeIds);
    commitShapes((prev) => [...prev.filter((s) => !selSet.has(s.id)), merged]);
    setSelectedShapeIds([merged.id]);
    showToast(`Merged ${selected.length} shapes into one cluster`);
  }, [model.shapes, selectedShapeIds, commitShapes, showToast]);

  const handleSplitSelected = useCallback(() => {
    if (selectedShapeIds.length !== 1) return;
    const target = model.shapes.find((s) => s.id === selectedShapeIds[0]);
    if (!target) return;
    const parts = splitShapeByIslands(target);
    if (parts.length <= 1) {
      showToast('Shape is already a single connected voxel cluster');
      return;
    }
    commitShapes((prev) => prev.flatMap((s) => (s.id === target.id ? parts : [s])));
    setSelectedShapeIds(parts.map((p) => p.id));
    showToast(`Split into ${parts.length} separate shapes`);
  }, [model.shapes, selectedShapeIds, commitShapes, showToast]);

  const handleBooleanSelected = useCallback(
    async (op: 'union' | 'subtract' | 'intersect') => {
      const selected = model.shapes.filter((s) => selectedShapeIds.includes(s.id));
      if (selected.length < 2) return;
      const ordered = selectedShapeIds
        .map((id) => model.shapes.find((s) => s.id === id))
        .filter((s): s is VoxelShape => Boolean(s));
      const result = await performMultiShapeBoolean(ordered, op);
      if (!result) {
        showToast(`Boolean ${op} produced no voxels`);
        return;
      }
      const selSet = new Set(selectedShapeIds);
      commitShapes((prev) => [...prev.filter((s) => !selSet.has(s.id)), result]);
      setSelectedShapeIds([result.id]);
      showToast(`Boolean ${op} complete (${Object.keys(result.voxels).length.toLocaleString()} voxels)`);
    },
    [model.shapes, selectedShapeIds, commitShapes, showToast]
  );

  // ============================================================
  // Outliner Groups / Nested Folders
  // ============================================================
  const handleCreateGroup = useCallback(
    (parentId?: string) => {
      const existingGroups = model.groups || [];
      const selSet = new Set(selectedShapeIds);
      const selectedShapes = model.shapes.filter((s) => selSet.has(s.id));

      // If creating a subfolder directly inside parentId, do not yank unrelated selected shapes
      const isExplicitSubfolder = typeof parentId === 'string' && parentId.length > 0;
      let resolvedParentId: string | undefined = isExplicitSubfolder ? parentId : undefined;
      if (!isExplicitSubfolder && selectedShapes.length > 0) {
        const commonParent = selectedShapes[0].groupId;
        if (
          commonParent &&
          selectedShapes.every((s) => s.groupId === commonParent) &&
          existingGroups.some((g) => g.id === commonParent)
        ) {
          resolvedParentId = commonParent;
        }
      }

      const newGroup: ShapeGroup = {
        id: generateId('grp'),
        name: isExplicitSubfolder
          ? `Subgroup ${existingGroups.length + 1}`
          : `Group ${existingGroups.length + 1}`,
        parentId: resolvedParentId,
        visible: true,
        locked: false,
        collapsed: false,
      };

      setModel((curr) => ({
        ...curr,
        groups: [
          ...(curr.groups || []).map((g) =>
            g.id === resolvedParentId ? { ...g, collapsed: false } : g
          ),
          newGroup,
        ],
        shapes:
          !isExplicitSubfolder && selSet.size > 0
            ? curr.shapes.map((s) => (selSet.has(s.id) ? { ...s, groupId: newGroup.id } : s))
            : curr.shapes,
        updatedAt: Date.now(),
      }));

      setSelectedGroupId(newGroup.id);
      if (isExplicitSubfolder) {
        setSelectedShapeIds([]);
      }
      showToast(
        !isExplicitSubfolder && selSet.size > 0
          ? `Grouped ${selSet.size} shape${selSet.size > 1 ? 's' : ''} into "${newGroup.name}"`
          : `Created "${newGroup.name}"`
      );
    },
    [model.groups, model.shapes, selectedShapeIds, showToast]
  );

  const handleRenameGroup = useCallback((id: string, name: string) => {
    setModel((curr) => ({
      ...curr,
      groups: (curr.groups || []).map((g) => (g.id === id ? { ...g, name } : g)),
      updatedAt: Date.now(),
    }));
  }, []);

  const handleToggleGroupCollapsed = useCallback((id: string) => {
    setModel((curr) => ({
      ...curr,
      groups: (curr.groups || []).map((g) => (g.id === id ? { ...g, collapsed: !g.collapsed } : g)),
    }));
  }, []);

  const handleToggleGroupVisible = useCallback((id: string) => {
    setModel((curr) => {
      const groups = curr.groups || [];
      const grp = groups.find((g) => g.id === id);
      if (!grp) return curr;
      const nextVis = !grp.visible;
      const descIds = getDescendantGroupIds(groups, id);
      return {
        ...curr,
        groups: groups.map((g) => (descIds.has(g.id) ? { ...g, visible: nextVis } : g)),
        shapes: curr.shapes.map((s) =>
          s.groupId && descIds.has(s.groupId) ? { ...s, visible: nextVis } : s
        ),
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleToggleGroupLocked = useCallback((id: string) => {
    setModel((curr) => {
      const groups = curr.groups || [];
      const grp = groups.find((g) => g.id === id);
      if (!grp) return curr;
      const nextLock = !grp.locked;
      const descIds = getDescendantGroupIds(groups, id);
      return {
        ...curr,
        groups: groups.map((g) => (descIds.has(g.id) ? { ...g, locked: nextLock } : g)),
        shapes: curr.shapes.map((s) =>
          s.groupId && descIds.has(s.groupId) ? { ...s, locked: nextLock } : s
        ),
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleDeleteGroup = useCallback(
    (id: string) => {
      setModel((curr) => {
        const groups = curr.groups || [];
        const target = groups.find((g) => g.id === id);
        const parentOfDeleted = target?.parentId;
        return {
          ...curr,
          groups: groups
            .filter((g) => g.id !== id)
            .map((g) => (g.parentId === id ? { ...g, parentId: parentOfDeleted } : g)),
          shapes: curr.shapes.map((s) =>
            s.groupId === id ? { ...s, groupId: parentOfDeleted } : s
          ),
          updatedAt: Date.now(),
        };
      });
      setSelectedGroupId((curr) => (curr === id ? null : curr));
      showToast('Ungrouped (contents moved up one level)');
    },
    [showToast]
  );

  const handleAssignShapeGroup = useCallback((shapeId: string, groupId: string | undefined) => {
    setModel((curr) => ({
      ...curr,
      groups: groupId
        ? (curr.groups || []).map((g) => (g.id === groupId ? { ...g, collapsed: false } : g))
        : curr.groups,
      shapes: curr.shapes.map((s) => (s.id === shapeId ? { ...s, groupId } : s)),
      updatedAt: Date.now(),
    }));
  }, []);

  const handleMoveGroupParent = useCallback(
    (groupId: string, nextParentId: string | undefined) => {
      setModel((curr) => {
        const groups = curr.groups || [];
        if (nextParentId && isGroupInsideAncestor(groups, nextParentId, groupId)) {
          return curr;
        }
        return {
          ...curr,
          groups: groups.map((g) => {
            if (g.id === groupId) return { ...g, parentId: nextParentId };
            if (nextParentId && g.id === nextParentId) return { ...g, collapsed: false };
            return g;
          }),
          updatedAt: Date.now(),
        };
      });
    },
    []
  );

  const handleUpdateGroupMeta = useCallback(
    (
      id: string,
      patch: { pivot?: Vec3; tags?: string[]; props?: Record<string, string | number | boolean> }
    ) => {
      setModel((curr) => ({
        ...curr,
        groups: (curr.groups || []).map((g) => {
          if (g.id !== id) return g;
          const next = { ...g };
          if ('pivot' in patch) next.pivot = patch.pivot;
          if ('tags' in patch) next.tags = patch.tags;
          if ('props' in patch) next.props = patch.props;
          return next;
        }),
        updatedAt: Date.now(),
      }));
    },
    []
  );

  const handleUpdateShapeMeta = useCallback(
    (
      id: string,
      patch: { tags?: string[]; props?: Record<string, string | number | boolean> }
    ) => {
      setModel((curr) => ({
        ...curr,
        shapes: curr.shapes.map((s) => {
          if (s.id !== id) return s;
          const next = { ...s };
          if ('tags' in patch) next.tags = patch.tags;
          if ('props' in patch) next.props = patch.props;
          return next;
        }),
        updatedAt: Date.now(),
      }));
    },
    []
  );

  // ============================================================
  // Drop-to-Floor & Align / Distribute Tools
  // ============================================================
  const handleDropToFloor = useCallback(() => {
    if (selectedShapeIds.length === 0) {
      showToast('Select a shape to drop to floor');
      return;
    }
    const selSet = new Set(selectedShapeIds);
    const getWorldBox = (s: VoxelShape) => {
      const b = getShapeBounds(s.voxels);
      const ox = s.position[0] - s.pivot[0];
      const oy = s.position[1] - s.pivot[1];
      const oz = s.position[2] - s.pivot[2];
      return {
        minX: b.min[0] + ox,
        maxX: b.max[0] + ox,
        minY: b.min[1] + oy,
        maxY: b.max[1] + oy,
        minZ: b.min[2] + oz,
        maxZ: b.max[2] + oz,
      };
    };

    const otherBoxes = model.shapes
      .filter((s) => s.visible && !selSet.has(s.id) && getVoxelCount(s.voxels) > 0)
      .map(getWorldBox);

    commitShapes((prev) =>
      prev.map((s) => {
        if (!selSet.has(s.id) || s.locked || getVoxelCount(s.voxels) === 0) return s;
        const box = getWorldBox(s);
        let targetFloorY = 0;
        for (const ob of otherBoxes) {
          const overlapsX = box.minX <= ob.maxX && box.maxX >= ob.minX;
          const overlapsZ = box.minZ <= ob.maxZ && box.maxZ >= ob.minZ;
          if (overlapsX && overlapsZ && ob.maxY + 1 <= box.minY + 0.001) {
            if (ob.maxY + 1 > targetFloorY) {
              targetFloorY = ob.maxY + 1;
            }
          }
        }
        const deltaY = Math.round(targetFloorY - box.minY);
        if (deltaY === 0) return s;
        return {
          ...s,
          position: [s.position[0], s.position[1] + deltaY, s.position[2]],
        };
      })
    );
    showToast(`Dropped ${selSet.size} shape${selSet.size > 1 ? 's' : ''} onto floor`);
  }, [model.shapes, selectedShapeIds, commitShapes, showToast]);

  const handleAlignShapes = useCallback(
    (mode: AlignMode) => {
      const selected = model.shapes.filter((s) => selectedShapeIds.includes(s.id) && !s.locked);
      if (selected.length < 2) {
        showToast('Select 2 or more unlocked shapes to align');
        return;
      }

      const entries = selected.map((s) => {
        const b = getShapeBounds(s.voxels);
        const ox = s.position[0] - s.pivot[0];
        const oy = s.position[1] - s.pivot[1];
        const oz = s.position[2] - s.pivot[2];
        const minX = b.min[0] + ox;
        const maxX = b.max[0] + ox;
        const minY = b.min[1] + oy;
        const maxY = b.max[1] + oy;
        const minZ = b.min[2] + oz;
        const maxZ = b.max[2] + oz;
        return {
          id: s.id,
          minX,
          maxX,
          minY,
          maxY,
          minZ,
          maxZ,
          cx: (minX + maxX) / 2,
          cy: (minY + maxY) / 2,
          cz: (minZ + maxZ) / 2,
        };
      });

      const deltas = new Map<string, [number, number, number]>();

      if (mode === 'distributeX' || mode === 'distributeZ') {
        if (entries.length < 3) {
          showToast('Select 3 or more shapes to distribute evenly');
          return;
        }
        const key = mode === 'distributeX' ? 'cx' : 'cz';
        const sorted = [...entries].sort((a, b) => a[key] - b[key]);
        const first = sorted[0][key];
        const last = sorted[sorted.length - 1][key];
        const step = (last - first) / (sorted.length - 1);
        sorted.forEach((e, idx) => {
          const target = first + step * idx;
          const d = Math.round(target - e[key]);
          deltas.set(e.id, mode === 'distributeX' ? [d, 0, 0] : [0, 0, d]);
        });
      } else {
        const gMinX = Math.min(...entries.map((e) => e.minX));
        const gMaxX = Math.max(...entries.map((e) => e.maxX));
        const gMinY = Math.min(...entries.map((e) => e.minY));
        const gMaxY = Math.max(...entries.map((e) => e.maxY));
        const gMinZ = Math.min(...entries.map((e) => e.minZ));
        const gMaxZ = Math.max(...entries.map((e) => e.maxZ));

        for (const e of entries) {
          let dx = 0;
          let dy = 0;
          let dz = 0;
          if (mode === 'left') dx = gMinX - e.minX;
          else if (mode === 'centerX') dx = (gMinX + gMaxX) / 2 - e.cx;
          else if (mode === 'right') dx = gMaxX - e.maxX;
          else if (mode === 'bottom') dy = gMinY - e.minY;
          else if (mode === 'centerY') dy = (gMinY + gMaxY) / 2 - e.cy;
          else if (mode === 'top') dy = gMaxY - e.maxY;
          else if (mode === 'back') dz = gMinZ - e.minZ;
          else if (mode === 'centerZ') dz = (gMinZ + gMaxZ) / 2 - e.cz;
          else if (mode === 'front') dz = gMaxZ - e.maxZ;
          deltas.set(e.id, [Math.round(dx), Math.round(dy), Math.round(dz)]);
        }
      }

      commitShapes((prev) =>
        prev.map((s) => {
          const d = deltas.get(s.id);
          if (!d) return s;
          return {
            ...s,
            position: [s.position[0] + d[0], s.position[1] + d[1], s.position[2] + d[2]],
          };
        })
      );
      showToast(`Aligned ${selected.length} shapes (${mode})`);
    },
    [model.shapes, selectedShapeIds, commitShapes, showToast]
  );

  // Live transform preview (strictly integer position, zero rotation, 1:1 scale)
  const handleTransformPreview = useCallback((id: string, pos: Vec3, _rot: Vec3, _scale: Vec3) => {
    const snappedPos: Vec3 = [Math.round(pos[0]), Math.round(pos[1]), Math.round(pos[2])];
    setModel((curr) => ({
      ...curr,
      shapes: curr.shapes.map((s) =>
        s.id === id ? { ...s, position: snappedPos, rotation: [0, 0, 0], scale: [1, 1, 1] } : s
      ),
    }));
  }, []);

  const handleTransformCommit = useCallback(
    (id: string, pos: Vec3, _rot: Vec3, _scale: Vec3) => {
      const snappedPos: Vec3 = [Math.round(pos[0]), Math.round(pos[1]), Math.round(pos[2])];
      commitShapes((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, position: snappedPos, rotation: [0, 0, 0], scale: [1, 1, 1] } : s
        )
      );
    },
    [commitShapes]
  );

  const handleTransformShapesPreview = useCallback((updates: Array<{ id: string; pos: Vec3 }>) => {
    if (updates.length === 0) return;
    const byId = new Map<string, Vec3>(
      updates.map((u) => [u.id, [Math.round(u.pos[0]), Math.round(u.pos[1]), Math.round(u.pos[2])]])
    );
    setModel((curr) => ({
      ...curr,
      shapes: curr.shapes.map((s) => {
        const nextPos = byId.get(s.id);
        return nextPos ? { ...s, position: nextPos, rotation: [0, 0, 0], scale: [1, 1, 1] } : s;
      }),
    }));
  }, []);

  const handleTransformShapesCommit = useCallback(
    (updates: Array<{ id: string; pos: Vec3 }>) => {
      if (updates.length === 0) return;
      const byId = new Map<string, Vec3>(
        updates.map((u) => [u.id, [Math.round(u.pos[0]), Math.round(u.pos[1]), Math.round(u.pos[2])]])
      );
      commitShapes((prev) =>
        prev.map((s) => {
          const nextPos = byId.get(s.id);
          return nextPos ? { ...s, position: nextPos, rotation: [0, 0, 0], scale: [1, 1, 1] } : s;
        })
      );
    },
    [commitShapes]
  );

  const handleScaleSelectedUniform = useCallback(
    (factor: number) => {
      if (selectedShapeIds.length === 0) return;
      const selSet = new Set(selectedShapeIds);
      commitShapes((prev) =>
        prev.map((s) =>
          selSet.has(s.id) && !s.locked ? scaleShapeVoxelsSmart(s, factor, scaleMode) : s
        )
      );
      showToast(factor < 1 ? 'Scaled shape ÷2' : `Scaled shape ×${factor}`);
    },
    [selectedShapeIds, scaleMode, commitShapes, showToast]
  );

  const handleUpdateShapeVoxels = useCallback(
    (
      id: string,
      nextVoxels: Record<string, string>,
      commitUndo = true,
      meta?: {
        generator?: ShapeGeneratorParams | null;
        generatorPainted?: boolean;
        nextVoxelMaterials?: Record<string, string>;
        delta?: VoxelStrokeDelta;
      }
    ) => {
      const applyList = (list: VoxelShape[]): VoxelShape[] => {
        const target = list.find((s) => s.id === id);
        if (!target) return list;
        const familyId = target.instanceOfId || target.id;
        return list.map((s) => {
          const isSame = s.id === id;
          const isSibling = s.id === familyId || s.instanceOfId === familyId;
          if (!isSame && !isSibling) return s;
          const nextGen =
            isSame && meta && 'generator' in meta
              ? meta.generator === null
                ? undefined
                : meta.generator
              : s.generator;
          const nextPainted =
            isSame && meta && typeof meta.generatorPainted === 'boolean'
              ? meta.generatorPainted
              : s.generatorPainted;
          const nextMats =
            meta && 'nextVoxelMaterials' in meta ? meta.nextVoxelMaterials : s.voxelMaterials;
          return {
            ...s,
            voxels: nextVoxels,
            voxelMaterials: nextMats,
            generator: nextGen,
            generatorPainted: nextGen ? nextPainted : false,
          };
        });
      };

      if (commitUndo && meta?.delta) {
        // Lightweight O(stroke) delta undo entry (saves 50–100MB per stroke on 600k-voxel shapes!)
        const deltaEntry: HistoryEntry = { kind: 'delta', deltas: [meta.delta] };
        setModel((curr) => {
          const nextShapes = applyList(curr.shapes);
          const total = nextShapes.reduce((acc, s) => acc + getVoxelCount(s.voxels), 0);
          setHistory((h) => ({
            past: [...h.past.slice(-49), deltaEntry],
            future: [],
          }));
          setHistoryMetas((hm) => [
            ...hm.slice(-49),
            {
              label: 'Voxel Edit',
              timestamp: Date.now(),
              shapeCount: nextShapes.length,
              voxelCount: total,
            },
          ]);
          return { ...curr, shapes: nextShapes, updatedAt: Date.now() };
        });
      } else if (commitUndo) {
        commitShapes((prev) => applyList(prev), 'Voxel Edit');
      } else {
        setModel((curr) => ({
          ...curr,
          shapes: applyList(curr.shapes),
        }));
      }
    },
    [commitShapes]
  );

  const handleBatchUpdateShapeVoxels = useCallback(
    (
      updates: Array<{
        id: string;
        nextVoxels: Record<string, string>;
        meta?: {
          position?: Vec3;
          generator?: ShapeGeneratorParams | null;
          generatorPainted?: boolean;
          nextVoxelMaterials?: Record<string, string>;
          delta?: VoxelStrokeDelta;
        };
      }>
    ) => {
      if (updates.length === 0) return;
      const byId = new Map(updates.map((u) => [u.id, u]));
      const deltas = updates
        .map((u) => u.meta?.delta)
        .filter((d): d is VoxelStrokeDelta => Boolean(d));
      const applyList = (prev: VoxelShape[]) =>
        prev.map((s) => {
          const u = byId.get(s.id);
          if (!u) return s;
          const nextGen =
            u.meta && 'generator' in u.meta
              ? u.meta.generator === null
                ? undefined
                : u.meta.generator
              : s.generator;
          const nextPainted =
            u.meta && typeof u.meta.generatorPainted === 'boolean'
              ? u.meta.generatorPainted
              : s.generatorPainted;
          const nextMats =
            u.meta && 'nextVoxelMaterials' in u.meta ? u.meta.nextVoxelMaterials : s.voxelMaterials;
          const nextPos: Vec3 = u.meta?.position
            ? [
                Math.round(u.meta.position[0]),
                Math.round(u.meta.position[1]),
                Math.round(u.meta.position[2]),
              ]
            : s.position;
          return {
            ...s,
            position: nextPos,
            voxels: u.nextVoxels,
            voxelMaterials: nextMats,
            generator: nextGen,
            generatorPainted: nextGen ? nextPainted : false,
          };
        });

      if (deltas.length === updates.length) {
        const deltaEntry: HistoryEntry = { kind: 'delta', deltas };
        setModel((curr) => {
          const nextShapes = applyList(curr.shapes);
          const total = nextShapes.reduce((acc, s) => acc + getVoxelCount(s.voxels), 0);
          setHistory((h) => ({
            past: [...h.past.slice(-49), deltaEntry],
            future: [],
          }));
          setHistoryMetas((hm) => [
            ...hm.slice(-49),
            {
              label: 'Voxel Edit',
              timestamp: Date.now(),
              shapeCount: nextShapes.length,
              voxelCount: total,
            },
          ]);
          return { ...curr, shapes: nextShapes, updatedAt: Date.now() };
        });
      } else {
        commitShapes(applyList);
      }
    },
    [commitShapes]
  );

  // Per-voxel PBR Material Library handlers
  const handleCreateMaterial = useCallback(
    (base?: Partial<VoxelMaterial>): VoxelMaterial => {
      const mat = createCustomVoxelMaterial(base?.name || 'Custom Finish', base);
      setModel((curr) => ({
        ...curr,
        materials: [...(curr.materials || []), mat],
        updatedAt: Date.now(),
      }));
      showToast(`Created material "${mat.name}"`);
      return mat;
    },
    [showToast]
  );

  const handleUpdateMaterial = useCallback((id: string, patch: Partial<VoxelMaterial>) => {
    setModel((curr) => ({
      ...curr,
      materials: (curr.materials || []).map((m) => (m.id === id ? { ...m, ...patch } : m)),
      updatedAt: Date.now(),
    }));
  }, []);

  const handleDeleteMaterial = useCallback(
    (id: string) => {
      setModel((curr) => ({
        ...curr,
        materials: (curr.materials || []).filter((m) => m.id !== id),
        shapes: curr.shapes.map((s) => {
          if (!s.voxelMaterials) return s;
          let changed = false;
          const next: Record<string, string> = {};
          for (const k in s.voxelMaterials) {
            if (s.voxelMaterials[k] === id) changed = true;
            else next[k] = s.voxelMaterials[k];
          }
          if (!changed) return s;
          return { ...s, voxelMaterials: Object.keys(next).length > 0 ? next : undefined };
        }),
        updatedAt: Date.now(),
      }));
      setBrush((prev) =>
        prev.activeMaterialId === id ? { ...prev, activeMaterialId: null } : prev
      );
      showToast('Deleted custom material');
    },
    [showToast]
  );

  const handleApplyMaterialToSelected = useCallback(
    (materialId: string | null) => {
      if (selectedShapeIds.length === 0) return;
      const selSet = new Set(selectedShapeIds);
      commitShapes(
        (prev) =>
          prev.map((s) => {
            if (!selSet.has(s.id) || s.locked) return s;
            if (!materialId) {
              return s.voxelMaterials ? { ...s, voxelMaterials: undefined } : s;
            }
            const nextMats: Record<string, string> = {};
            for (const k in s.voxels) nextMats[k] = materialId;
            return { ...s, voxelMaterials: nextMats };
          }),
        materialId ? 'Apply Material' : 'Clear Materials'
      );
      showToast(materialId ? 'Applied material to selected shape(s)' : 'Cleared per-voxel materials');
    },
    [selectedShapeIds, commitShapes, showToast]
  );

  const handleCreateShape = useCallback(
    (params: ShapeGeneratorParams, placement: 'origin' | 'beside' | 'above', name: string) => {
      let pos: Vec3 = [0, 0, 0];
      const primary = model.shapes.find((s) => s.id === selectedShapeIds[0]);
      if (primary && placement !== 'origin') {
        const pb = getShapeBounds(primary.voxels);
        if (placement === 'beside') {
          pos = [
            Math.round(primary.position[0] + pb.size[0] / 2 + params.width / 2 + 2),
            0,
            Math.round(primary.position[2]),
          ];
        } else if (placement === 'above') {
          pos = [
            Math.round(primary.position[0]),
            Math.round(primary.position[1] + pb.size[1]),
            Math.round(primary.position[2]),
          ];
        }
      }

      const commitCreated = (created: VoxelShape) => {
        commitShapes((prev) => [...prev, created]);
        setSelectedShapeIds([created.id]);
        setActiveTool('select');
        setTransformMode('translate');
        showToast(`Added "${created.name}"`);
      };

      const estVolume =
        Math.max(1, Math.round(params.width)) *
        Math.max(1, Math.round(params.height)) *
        Math.max(1, Math.round(params.depth));

      const tsOnlyProcedural =
        params.type === 'empty' ||
        params.type === 'tree' ||
        params.type === 'terrain' ||
        params.type === 'building' ||
        params.type === 'spiral_stairs' ||
        params.type === 'bridge' ||
        params.type === 'nature' ||
        params.type === 'conduit' ||
        params.type === 'text' ||
        params.type === 'fence' ||
        params.type === 'water' ||
        params.type === 'prop';

      if (isTauriDesktop() && !tsOnlyProcedural && estVolume >= 64_000) {
        void generateShapeInRust(params).then((rustVoxels) => {
          if (rustVoxels) {
            const bounds = getShapeBounds(rustVoxels);
            const meta = SHAPE_PRIMITIVES.find((p) => p.type === params.type);
            const label = name || meta?.label.split(' / ')[0] || 'Shape';
            const created: VoxelShape = {
              id: generateId('shape'),
              name: label,
              visible: true,
              locked: false,
              position: [Math.round(pos[0]), Math.round(pos[1]), Math.round(pos[2])],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
              pivot: integerPivotForBounds(bounds, 'bottom'),
              finish: 'matte',
              voxels: rustVoxels,
              generator: {
                ...params,
                width: Math.max(1, Math.round(params.width)),
                height: Math.max(1, Math.round(params.height)),
                depth: Math.max(1, Math.round(params.depth)),
                thickness: Math.max(1, Math.round(params.thickness)),
              },
              generatorPainted: false,
            };
            commitCreated(created);
          } else {
            commitCreated(createVoxelShapeFromParams(params, pos, name));
          }
        });
        return;
      }

      const created = createVoxelShapeFromParams(params, pos, name);
      commitCreated(created);
    },
    [model.shapes, selectedShapeIds, commitShapes, showToast]
  );

  const handleQuickAddCube = useCallback(() => {
    const existingCubes = model.shapes.filter((s) => /^Cube(\s+\d+)?$/i.test(s.name)).length;
    const name = existingCubes === 0 ? 'Cube' : `Cube ${existingCubes + 1}`;
    handleCreateShape(
      {
        type: 'box',
        width: 1,
        height: 1,
        depth: 1,
        hollow: false,
        thickness: 1,
        color: activeColor,
        useGradient: false,
        seed: 1,
      },
      'beside',
      name
    );
  }, [model.shapes, activeColor, handleCreateShape]);

  // ============================================================
  // Model-to-Model Importing, Library & File I/O
  // ============================================================
  const handleInsertModelIntoCurrent = useCallback(
    (incoming: VoxelModel, mergePalette: boolean) => {
      if (incoming.shapes.length === 0) return;

      // Offset incoming model gracefully beside existing shapes so it never collides invisibly
      let offsetX = 0;
      if (model.shapes.length > 0) {
        const currentBounds = getModelWorldBounds(model.shapes);
        const incomingBounds = getModelWorldBounds(incoming.shapes);
        const curMaxX = currentBounds.max.x;
        const incMinX = incomingBounds.min.x;
        offsetX = Math.round(curMaxX - incMinX + 4);
      }

      const groupIdMap = new Map<string, string>();
      const insertedGroups = (incoming.groups || []).map((g) => {
        const nextId = generateId('grp');
        groupIdMap.set(g.id, nextId);
        return { ...g, id: nextId };
      }).map((g) => ({
        ...g,
        parentId: g.parentId ? groupIdMap.get(g.parentId) : undefined,
        pivot: g.pivot ? ([...g.pivot] as Vec3) : undefined,
        tags: g.tags ? [...g.tags] : undefined,
        props: g.props ? { ...g.props } : undefined,
      }));

      const shapeIdMap = new Map<string, string>();
      const insertedShapes = incoming.shapes.map((s) => {
        const cloned = cloneShape(s, [offsetX, 0, 0], `${incoming.name} · ${s.name}`);
        shapeIdMap.set(s.id, cloned.id);
        return {
          ...cloned,
          groupId: s.groupId ? groupIdMap.get(s.groupId) : undefined,
          instanceOfId: s.instanceOfId,
        };
      }).map((s) => ({
        ...s,
        instanceOfId: s.instanceOfId ? shapeIdMap.get(s.instanceOfId) : undefined,
      }));

      setModel((curr) => {
        setHistory((h) => ({
          past: [...h.past.slice(-49), curr.shapes],
          future: [],
        }));

        let nextPalette = curr.palette;
        if (mergePalette && incoming.palette.length > 0) {
          const existingHexes = new Set(curr.palette.map((p) => p.hex.toLowerCase()));
          const additions: PaletteSwatch[] = [];
          for (const sw of incoming.palette) {
            if (!existingHexes.has(sw.hex.toLowerCase()) && curr.palette.length + additions.length < 256) {
              existingHexes.add(sw.hex.toLowerCase());
              additions.push({ id: generateId('sw'), hex: sw.hex, locked: false });
            }
          }
          nextPalette = [...curr.palette, ...additions];
        }

        return {
          ...curr,
          groups: [...(curr.groups || []), ...insertedGroups],
          shapes: [...curr.shapes, ...insertedShapes],
          palette: nextPalette,
          updatedAt: Date.now(),
        };
      });

      setSelectedShapeIds(insertedShapes.map((s) => s.id));
      setActiveTool('select');
      setTransformMode('translate');
      showToast(`Inserted "${incoming.name}" (${insertedShapes.length} shapes)`);
      window.setTimeout(() => viewportRef.current?.frameBounds(false), 60);
    },
    [model.shapes, showToast]
  );

  const handleOpenModelReplace = useCallback(
    (incoming: VoxelModel) => {
      const groupIdMap = new Map<string, string>();
      const nextGroups = (incoming.groups || []).map((g) => {
        const nextId = generateId('grp');
        groupIdMap.set(g.id, nextId);
        return { ...g, id: nextId };
      }).map((g) => ({
        ...g,
        parentId: g.parentId ? groupIdMap.get(g.parentId) : undefined,
        pivot: g.pivot ? ([...g.pivot] as Vec3) : undefined,
        tags: g.tags ? [...g.tags] : undefined,
        props: g.props ? { ...g.props } : undefined,
      }));

      const shapeIdMap = new Map<string, string>();
      const nextShapes = incoming.shapes.map((s) => {
        const cloned = cloneShape(s, [0, 0, 0], s.name);
        shapeIdMap.set(s.id, cloned.id);
        return {
          ...cloned,
          groupId: s.groupId ? groupIdMap.get(s.groupId) : undefined,
          instanceOfId: s.instanceOfId,
        };
      }).map((s) => ({
        ...s,
        instanceOfId: s.instanceOfId ? shapeIdMap.get(s.instanceOfId) : undefined,
      }));

      const fresh: VoxelModel = {
        ...incoming,
        id: generateId('model'),
        groups: nextGroups,
        shapes: nextShapes,
        palette:
          incoming.palette.length > 0
            ? incoming.palette.map((p) => ({ ...p, id: generateId('sw') }))
            : extractPaletteFromShapes(incoming.shapes),
        updatedAt: Date.now(),
      };
      setModel(fresh);
      setHistory({ past: [], future: [] });
      setSelectedGroupId(null);
      setSelectedShapeIds(fresh.shapes[0] ? [fresh.shapes[0].id] : []);
      if (fresh.palette[0]) setActiveColor(fresh.palette[0].hex);
      showToast(`Opened "${fresh.name}"`);
      window.setTimeout(() => viewportRef.current?.frameBounds(false), 60);
    },
    [showToast]
  );

  const handleSaveCurrentToLibrary = useCallback(
    (name: string) => {
      const thumb = viewportRef.current?.captureScreenshot() || undefined;
      const voxelCount = model.shapes.reduce((acc, s) => acc + getVoxelCount(s.voxels), 0);
      const snapshot: VoxelModel = {
        ...model,
        id: generateId('model'),
        name,
        shapes: model.shapes.map((s) => cloneShape(s, [0, 0, 0], s.name)),
        updatedAt: Date.now(),
      };

      const item: LibraryModelItem = {
        id: snapshot.id,
        name,
        category: 'Saved',
        description: `Saved model with ${snapshot.shapes.length} shapes.`,
        voxelCount,
        shapeCount: snapshot.shapes.length,
        accentHex: activeColor,
        thumbnail: thumb,
        model: snapshot,
      };

      setModel((curr) => ({ ...curr, name }));
      setSavedModels((prev) => {
        const next = [item, ...prev.filter((p) => p.name !== name)].slice(0, 24);
        try {
          localStorage.setItem(SAVED_LIBRARY_KEY, JSON.stringify(next));
        } catch {
          // Strip thumbnails if localStorage is tight
          const slim = next.map((x) => ({ ...x, thumbnail: undefined }));
          localStorage.setItem(SAVED_LIBRARY_KEY, JSON.stringify(slim));
        }
        return next;
      });
    },
    [model, activeColor]
  );

  const handleDeleteSavedModel = useCallback((id: string) => {
    setSavedModels((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        localStorage.setItem(SAVED_LIBRARY_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleImportFile = useCallback(
    async (file: File, mode: 'insert' | 'replace', mergePalette: boolean) => {
      const lower = file.name.toLowerCase();
      let parsed: VoxelModel;
      if (lower.endsWith('.vox')) {
        const buf = await file.arrayBuffer();
        parsed = parseMagicaVoxelBuffer(buf, file.name);
      } else if (lower.endsWith('.vxls')) {
        const buf = await file.arrayBuffer();
        parsed = await parseVxlsBufferAsync(buf);
      } else if (
        lower.endsWith('.litematic') ||
        lower.endsWith('.schem') ||
        lower.endsWith('.schematic')
      ) {
        const buf = await file.arrayBuffer();
        parsed = await parseMinecraftSchematicBuffer(buf, file.name);
      } else {
        const text = await file.text();
        parsed = parseModelFromJson(text);
      }

      if (mode === 'insert') {
        handleInsertModelIntoCurrent(parsed, mergePalette);
      } else {
        handleOpenModelReplace(parsed);
      }
    },
    [handleInsertModelIntoCurrent, handleOpenModelReplace]
  );

  const handleViewportFileDrop = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      try {
        if (lower.endsWith('.hdr') && workspaceMode === 'render') {
          const ok = await pathTracerRef.current?.loadHdriFile(file);
          if (ok) {
            setPtSettings((prev) => ({ ...prev, hdriName: file.name }));
            showToast(`Loaded HDRI sky: ${file.name}`);
          } else {
            showToast('Failed to load HDRI sky map');
          }
          return;
        }
        if (
          lower.endsWith('.vox') ||
          lower.endsWith('.vxls') ||
          lower.endsWith('.json') ||
          lower.endsWith('.litematic') ||
          lower.endsWith('.schem') ||
          lower.endsWith('.schematic')
        ) {
          await handleImportFile(file, 'insert', true);
          showToast(`Imported ${file.name}`);
          return;
        }
        if (
          lower.endsWith('.glb') ||
          lower.endsWith('.gltf') ||
          lower.endsWith('.obj') ||
          lower.endsWith('.stl')
        ) {
          showToast(`Voxelizing ${file.name}…`);
          const voxels = await voxelizeMeshFile(file, {
            resolution: 40,
            solidFill: false,
            defaultColor: activeColor,
          });
          const count = Object.keys(voxels).length;
          if (count === 0) {
            showToast('Mesh contained no voxels');
            return;
          }
          const bounds = getShapeBounds(voxels);
          const pivot = integerPivotForBounds(bounds, 'bottom');
          const shapeName = file.name.replace(/\.[^.]+$/, '') || 'Imported Mesh';
          const newShape: VoxelShape = {
            id: generateId('shape'),
            name: shapeName,
            visible: true,
            locked: false,
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            pivot,
            finish: 'matte',
            voxels,
          };
          commitShapes((prev) => [...prev, newShape]);
          setSelectedShapeIds([newShape.id]);
          showToast(`Imported ${shapeName} (${count.toLocaleString()} voxels)`);
          return;
        }
        if (
          lower.endsWith('.png') ||
          lower.endsWith('.jpg') ||
          lower.endsWith('.jpeg') ||
          lower.endsWith('.webp')
        ) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('read failed'));
            reader.readAsDataURL(file);
          });
          const bp: ReferenceBlueprint = {
            id: generateId('bp'),
            name: file.name,
            axis: 'front',
            dataUrl,
            opacity: 0.45,
            scale: 48,
            offsetX: 0,
            offsetY: 0,
            offsetZ: 0,
            visible: true,
          };
          setBlueprints((prev) => [...prev, bp]);
          showToast(`Added reference blueprint: ${file.name}`);
          return;
        }
        showToast('Unsupported drop format (.vox, .vxls, .litematic, .schem, .schematic, .glb, .obj, .stl, .png, .hdr)');
      } catch {
        showToast(`Could not import ${file.name}`);
      }
    },
    [activeColor, commitShapes, handleImportFile, showToast, workspaceMode]
  );

  const handleNewBlankModel = useCallback(() => {
    const seedShape = createVoxelShapeFromParams(
      {
        type: 'box',
        width: 8,
        height: 4,
        depth: 8,
        hollow: false,
        thickness: 1,
        color: activeColor,
        useGradient: false,
        seed: 1,
      },
      [0, 0, 0],
      'Base Block'
    );
    const blank: VoxelModel = {
      version: 1,
      id: generateId('model'),
      name: 'Untitled Model',
      shapes: [seedShape],
      palette: model.palette,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setModel(blank);
    setHistory({ past: [], future: [] });
    setSelectedShapeIds([seedShape.id]);
    showToast('Started a fresh model');
    window.setTimeout(() => viewportRef.current?.frameBounds(false), 60);
  }, [activeColor, model.palette, showToast]);

  // ============================================================
  // Palette Actions
  // ============================================================
  const handleGeneratePalette = useCallback(
    (overrideConfig?: PaletteGeneratorConfig) => {
      const cfg = overrideConfig || paletteConfig;
      setModel((curr) => {
        const nextPal = generateGoodPalette(cfg, curr.palette);
        return { ...curr, palette: nextPal, updatedAt: Date.now() };
      });
    },
    [paletteConfig]
  );

  const handleRecolorSelected = useCallback(() => {
    if (selectedShapeIds.length === 0) return;
    const selSet = new Set(selectedShapeIds);
    commitShapes((prev) =>
      prev.map((s) =>
        selSet.has(s.id)
          ? {
              ...s,
              voxels: remapVoxelsToPalette(s.voxels, model.palette),
              generatorPainted: s.generator ? true : false,
            }
          : s
      )
    );
  }, [selectedShapeIds, model.palette, commitShapes]);

  const handleRecolorModel = useCallback(() => {
    commitShapes((prev) =>
      prev.map((s) => ({
        ...s,
        voxels: remapVoxelsToPalette(s.voxels, model.palette),
        generatorPainted: s.generator ? true : false,
      }))
    );
  }, [model.palette, commitShapes]);

  // ============================================================
  // Brush Color Mix & Whole-Shape Painting Actions
  // ============================================================
  const handleToggleBrushColor = useCallback((hex: string) => {
    const norm = hex.toLowerCase();
    setBrush((prev) => {
      const exists = prev.brushColors.some((c) => c.toLowerCase() === norm);
      const nextColors = exists
        ? prev.brushColors.filter((c) => c.toLowerCase() !== norm)
        : [...prev.brushColors, hex].slice(0, 12);
      return {
        ...prev,
        brushColors: nextColors,
        colorMode: nextColors.length > 0 ? 'custom' : 'auto',
      };
    });
  }, []);

  const handleSetBrushColors = useCallback((colors: string[]) => {
    const deduped: string[] = [];
    const seen = new Set<string>();
    for (const c of colors) {
      const n = c.toLowerCase();
      if (!seen.has(n)) {
        seen.add(n);
        deduped.push(c);
      }
      if (deduped.length >= 12) break;
    }
    setBrush((prev) => ({
      ...prev,
      brushColors: deduped,
      colorMode: deduped.length > 0 ? 'custom' : 'auto',
    }));
  }, []);

  const handlePaintEntireShape = useCallback(
    (config: WholeShapePaintConfig) => {
      if (selectedShapeIds.length === 0) {
        showToast('Select a shape first to paint it');
        return;
      }
      const selSet = new Set(selectedShapeIds);
      const palHexes = model.palette.map((p) => p.hex);
      const modeNames: Record<WholeShapePaintMode, string> = {
        solid: 'Solid',
        noise: 'Noise',
        spray: 'Spray',
        shade: brush.shadeMode === 'lighten' ? 'Lighten' : 'Darken',
        gradient: 'Gradient',
        sunlit_ao: 'Sunlit + AO',
        palette_scatter: 'Palette Scatter',
      };

      commitShapes((prev) =>
        prev.map((s) => {
          if (!selSet.has(s.id) || s.locked) return s;
          const nextVoxels = paintEntireShapeVoxels(
            s.voxels,
            activeColor,
            brush,
            palHexes,
            config
          );
          return {
            ...s,
            voxels: nextVoxels,
            generatorPainted: s.generator ? true : false,
          };
        })
      );

      const primary = model.shapes.find((s) => s.id === selectedShapeIds[0]);
      const targetLabel =
        selectedShapeIds.length === 1 && primary
          ? `"${primary.name}"`
          : `${selectedShapeIds.length} shapes`;
      showToast(`Painted ${targetLabel} (${modeNames[config.mode]})`);
    },
    [selectedShapeIds, model.palette, model.shapes, activeColor, brush, commitShapes, showToast]
  );

  const handleQuickFillShapeWithBrush = useCallback(() => {
    if (selectedShapeIds.length === 0) {
      showToast('Select a shape first');
      return;
    }
    const modeMap: Partial<Record<ToolMode, WholeShapePaintMode>> = {
      paint: 'solid',
      noise_paint: 'noise',
      spray: 'spray',
      shade: 'shade',
    };
    const mode = modeMap[activeTool];
    if (!mode) return;
    const primary = model.shapes.find((s) => s.id === selectedShapeIds[0]);
    const primaryCount = primary ? getVoxelCount(primary.voxels) : 0;
    handlePaintEntireShape({
      mode,
      surfaceOnly: primaryCount > 5000,
      noiseKeepExisting: false,
      gradientAxis: 'y',
      gradientEndColor: '#1e293b',
      scatterScale: 4,
      seed: Math.floor(Math.random() * 99999) + 1,
    });
  }, [activeTool, selectedShapeIds, model.shapes, handlePaintEntireShape, showToast]);

  const handleExportSeparateVoxZip = useCallback(() => {
    const { buffer, count } = exportEachShapeToSeparateVoxZip(model);
    if (count === 0) {
      showToast('No non-empty shapes to export');
      return;
    }
    const base = sanitizeVoxFilename(model.name, 'voxlshape_model');
    downloadBlob(new Blob([buffer], { type: 'application/zip' }), `${base}_shapes_vox.zip`);
    showToast(`Exported ${count} separate .vox file${count === 1 ? '' : 's'} (.zip)`);
  }, [model, showToast]);

  const handleExportSelectedShapeVox = useCallback(() => {
    const primary = model.shapes.find((s) => s.id === selectedShapeIds[0]);
    if (!primary) return;
    const buf = exportShapeToMagicaVoxel(primary);
    const base = sanitizeVoxFilename(primary.name, 'shape');
    downloadBlob(new Blob([buf], { type: 'application/octet-stream' }), `${base}.vox`);
    showToast(`Exported "${primary.name}" as ${base}.vox`);
  }, [model.shapes, selectedShapeIds, showToast]);

  const handleExportGlb = useCallback(async () => {
    const blob = await exportModelToGLTF(model, true);
    const base = sanitizeVoxFilename(model.name, 'voxlshape_model');
    downloadBlob(blob, `${base}.glb`);
    showToast(`Exported ${base}.glb`);
  }, [model, showToast]);

  const handleExportGltf = useCallback(async () => {
    const blob = await exportModelToGLTF(model, false);
    const base = sanitizeVoxFilename(model.name, 'voxlshape_model');
    downloadBlob(blob, `${base}.gltf`);
    showToast(`Exported ${base}.gltf`);
  }, [model, showToast]);

  const handleExportStl = useCallback(() => {
    const buf = exportModelToSTL(model, 2);
    const base = sanitizeVoxFilename(model.name, 'voxlshape_model');
    downloadBlob(new Blob([buf], { type: 'application/octet-stream' }), `${base}.stl`);
    showToast(`Exported ${base}.stl (3D print ready)`);
  }, [model, showToast]);

  const handleExportPng = useCallback(
    (transparent = false) => {
      const dataUrl = viewportRef.current?.captureScreenshot(transparent);
      if (!dataUrl) return;
      const base = sanitizeVoxFilename(model.name, 'voxlshape_model');
      const pngFilename = transparent ? `${base}_transparent.png` : `${base}_render.png`;
      if (isTauriDesktop()) {
        void fetch(dataUrl)
          .then((res) => res.blob())
          .then((blob) => downloadBlob(blob, pngFilename));
        return;
      }
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = pngFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(transparent ? 'Saved transparent PNG' : 'Saved PNG render');
    },
    [model.name, showToast]
  );

  const handleExportTurntable = useCallback(async () => {
    const blob = await viewportRef.current?.recordTurntableVideo(4000);
    if (!blob) {
      showToast('Turntable video recording is not supported in this browser');
      return;
    }
    const base = sanitizeVoxFilename(model.name, 'voxlshape_model');
    downloadBlob(blob, `${base}_turntable.webm`);
    showToast(`Exported ${base}_turntable.webm`);
  }, [model.name, showToast]);

  // ============================================================
  // Global Keyboard Shortcuts
  // ============================================================
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      // Command palette always available via Ctrl/Cmd+K
      if (mod && key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
        return;
      }

      if (key === 'escape') {
        if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
          return;
        }
        if (sliceBlueprintsOpen) {
          setSliceBlueprintsOpen(false);
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((mod && key === 'z' && e.shiftKey) || (mod && key === 'y')) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && key === 'a') {
        e.preventDefault();
        handleSelectAllShapes();
        return;
      }
      if (mod && key === 'c') {
        e.preventDefault();
        handleCopyShapes();
        return;
      }
      if (mod && key === 'v') {
        e.preventDefault();
        handlePasteShapes();
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        handleDuplicateShapes();
        return;
      }
      if (key === 'delete' || key === 'backspace') {
        e.preventDefault();
        handleDeleteShapes();
        return;
      }

      if (mod) return;

      // Custom user keybinds
      const kb = (action: KeybindActionId) => (keybinds[action] || '').toLowerCase();
      if (key === kb('tool_select')) {
        setActiveTool('select');
        return;
      }
      if (key === kb('tool_add')) {
        setActiveTool('add');
        return;
      }
      if (key === kb('tool_erase')) {
        setActiveTool('erase');
        return;
      }
      if (key === kb('tool_paint')) {
        setActiveTool('paint');
        return;
      }
      if (key === kb('tool_noise')) {
        setActiveTool('noise_paint');
        return;
      }
      if (key === kb('tool_spray')) {
        setActiveTool('spray');
        return;
      }
      if (key === kb('tool_shade')) {
        setActiveTool('shade');
        return;
      }
      if (key === kb('tool_bucket')) {
        setActiveTool('bucket');
        return;
      }
      if (key === kb('tool_extrude')) {
        setActiveTool('extrude');
        return;
      }
      if (key === kb('tool_box_drag')) {
        setActiveTool('box_drag');
        return;
      }
      if (key === kb('tool_eyedropper')) {
        setActiveTool('eyedropper');
        return;
      }
      if (key === kb('frame_view')) {
        viewportRef.current?.frameBounds(selectedShapeIds.length > 0);
        return;
      }
      if (key === kb('drop_floor')) {
        handleDropToFloor();
        return;
      }
      if (key === kb('open_modifiers')) {
        if (selectedShapeIds.length > 0) setModifiersModalOpen(true);
        return;
      }
      if (key === kb('open_slice')) {
        setSliceBlueprintsOpen((o) => !o);
        return;
      }

      switch (key) {
        case 'w':
        case 'g':
          setActiveTool('select');
          setTransformMode('translate');
          break;
        case 'r':
          if (e.shiftKey) {
            if (selectedShapeIds.length > 0) {
              e.preventDefault();
              const selSet = new Set(selectedShapeIds);
              commitShapes((prev) =>
                prev.map((s) => (selSet.has(s.id) && !s.locked ? rotateShapeVoxels90(s, 'y', 1) : s))
              );
              showToast('Rotated +90° (Y)');
            }
          } else {
            setActiveTool('select');
            setTransformMode('rotate');
          }
          break;
        case 's':
          setActiveTool('select');
          setTransformMode('scale');
          break;
        case 'h':
          setZenMode((z) => !z);
          break;
        case 'i':
          if (e.shiftKey) {
            e.preventDefault();
            if (soloActive && soloVisibilityBackupRef.current) {
              const bak = soloVisibilityBackupRef.current;
              setModel((curr) => ({
                ...curr,
                shapes: curr.shapes.map((s) => ({ ...s, visible: bak.get(s.id) ?? s.visible })),
              }));
              soloVisibilityBackupRef.current = null;
              setSoloActive(false);
              showToast('Exited Solo mode');
            } else if (selectedShapeIds.length > 0) {
              const selSet = new Set(selectedShapeIds);
              const bak = new Map<string, boolean>();
              for (const s of model.shapes) bak.set(s.id, s.visible);
              soloVisibilityBackupRef.current = bak;
              setModel((curr) => ({
                ...curr,
                shapes: curr.shapes.map((s) => ({ ...s, visible: selSet.has(s.id) })),
              }));
              setSoloActive(true);
              showToast('Soloed selected shape(s) — Shift+I to restore');
            }
          }
          break;
        case '[':
          setBrush((b) => ({ ...b, size: Math.max(1, b.size - 1) }));
          break;
        case ']':
          setBrush((b) => ({ ...b, size: b.size + 1 }));
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleCopyShapes,
    handleSelectAllShapes,
    handlePasteShapes,
    handleDuplicateShapes,
    handleDeleteShapes,
    handleDropToFloor,
    keybinds,
    commandPaletteOpen,
    sliceBlueprintsOpen,
    selectedShapeIds,
    commitShapes,
    showToast,
  ]);

  const totalVoxels = useMemo(
    () => model.shapes.reduce((acc, s) => acc + getVoxelCount(s.voxels), 0),
    [model.shapes]
  );

  const visibleNonEmptyShapeCount = useMemo(
    () => model.shapes.filter((s) => s.visible && getVoxelCount(s.voxels) > 0).length,
    [model.shapes]
  );

  const primarySelectedShape = useMemo(
    () => model.shapes.find((s) => s.id === selectedShapeIds[0]) || null,
    [model.shapes, selectedShapeIds]
  );

  const paletteHexes = useMemo(() => model.palette.map((p) => p.hex), [model.palette]);
  const allLibraryModels = useMemo(
    () => [...savedModels, ...starterModels],
    [savedModels, starterModels]
  );

  const isBrushTool = activeTool !== 'select' && activeTool !== 'eyedropper';
  const activeBrushPreviewSwatches = useMemo(() => {
    if (activeTool === 'noise_paint' || activeTool === 'spray') {
      return resolveBrushColorPool(activeColor, brush, paletteHexes).slice(0, 6);
    }
    return [activeColor];
  }, [activeTool, activeColor, brush, paletteHexes]);

  const activeToolMeta = useMemo(
    () => TOOL_ITEMS.find((t) => t.id === activeTool) || TOOL_ITEMS[0],
    [activeTool]
  );
  const ActiveToolIcon = activeToolMeta.icon;

  const openPaletteInspector = useCallback(() => {
    if (mobileMode) {
      setMobileSheet('palette');
    } else {
      setRightTab('palette');
      setRightOpen(true);
    }
  }, [mobileMode]);

  const commandItems = useMemo<CommandItem[]>(() => {
    const k = (action: KeybindActionId) => (keybinds[action] || '').toUpperCase();
    return [
      // Tools
      {
        id: 'tool-select',
        label: 'Select & Transform Tool',
        category: 'Tools',
        shortcut: k('tool_select'),
        keywords: 'move rotate scale gizmo pointer',
        run: () => setActiveTool('select'),
      },
      {
        id: 'tool-add',
        label: 'Add Voxel Brush',
        category: 'Tools',
        shortcut: k('tool_add'),
        keywords: 'build place draw voxel',
        run: () => setActiveTool('add'),
      },
      {
        id: 'tool-erase',
        label: 'Erase Voxel Brush',
        category: 'Tools',
        shortcut: k('tool_erase'),
        keywords: 'delete remove carve',
        run: () => setActiveTool('erase'),
      },
      {
        id: 'tool-paint',
        label: 'Solid Paint Brush',
        category: 'Tools',
        shortcut: k('tool_paint'),
        keywords: 'color brush',
        run: () => setActiveTool('paint'),
      },
      {
        id: 'tool-noise',
        label: 'Noise Texture Brush',
        category: 'Tools',
        shortcut: k('tool_noise'),
        keywords: 'variation speckle texture',
        run: () => setActiveTool('noise_paint'),
      },
      {
        id: 'tool-spray',
        label: 'Spray Brush',
        category: 'Tools',
        shortcut: k('tool_spray'),
        keywords: 'scatter airbrush',
        run: () => setActiveTool('spray'),
      },
      {
        id: 'tool-shade',
        label: 'Shade Brush (Lighten / Darken)',
        category: 'Tools',
        shortcut: k('tool_shade'),
        keywords: 'dodge burn highlight shadow',
        run: () => setActiveTool('shade'),
      },
      {
        id: 'tool-bucket',
        label: 'Flood Fill Bucket',
        category: 'Tools',
        shortcut: k('tool_bucket'),
        keywords: 'fill replace connected',
        run: () => setActiveTool('bucket'),
      },
      {
        id: 'tool-extrude',
        label: 'Face Extrude Tool',
        category: 'Tools',
        shortcut: k('tool_extrude'),
        keywords: 'pull layer push',
        run: () => setActiveTool('extrude'),
      },
      {
        id: 'tool-box-drag',
        label: 'Box Drag Fill',
        category: 'Tools',
        shortcut: k('tool_box_drag'),
        keywords: 'rectangle cube drag volume',
        run: () => setActiveTool('box_drag'),
      },
      {
        id: 'tool-eyedropper',
        label: 'Eyedropper Color Picker',
        category: 'Tools',
        shortcut: k('tool_eyedropper'),
        keywords: 'sample pick hex',
        run: () => setActiveTool('eyedropper'),
      },
      {
        id: 'tool-line-drag',
        label: 'Line Drag Tool',
        category: 'Tools',
        keywords: 'straight line drag voxels 3d',
        run: () => setActiveTool('line_drag'),
      },
      {
        id: 'tool-cylinder-drag',
        label: 'Cylinder Drag Tool',
        category: 'Tools',
        keywords: 'tube pillar drag voxels 3d',
        run: () => setActiveTool('cylinder_drag'),
      },
      {
        id: 'tool-sphere-drag',
        label: 'Sphere Drag Tool',
        category: 'Tools',
        keywords: 'ball orb drag voxels 3d',
        run: () => setActiveTool('sphere_drag'),
      },
      {
        id: 'tool-stamp',
        label: 'Stamp Brush Tool',
        category: 'Tools',
        keywords: 'decal prefab place surface brush',
        run: () => setActiveTool('stamp'),
      },
      {
        id: 'tool-magic-wand',
        label: 'Magic Wand Sub-Select Tool',
        category: 'Tools',
        keywords: 'select color connected pop out recolor',
        run: () => setActiveTool('magic_wand'),
      },
      {
        id: 'tool-box-select',
        label: 'Box Marquee Select Tool',
        category: 'Tools',
        keywords: 'marquee rectangle drag multi select',
        run: () => setActiveTool('box_select'),
      },
      {
        id: 'tool-measure',
        label: 'Ruler / Measure Tool',
        category: 'Tools',
        keywords: 'distance dimension size ruler',
        run: () => setActiveTool('measure'),
      },
      // Create & Modifiers
      {
        id: 'create-shape',
        label: 'Add Voxel Shape (Generators)',
        category: 'Create',
        keywords: 'tree text image fence water prop building terrain stairs bridge',
        run: () => setShapeModalOpen(true),
      },
      {
        id: 'create-cube',
        label: 'Quick Add 1×1×1 Cube',
        category: 'Create',
        keywords: 'block voxel',
        run: () => handleQuickAddCube(),
      },
      {
        id: 'create-folder',
        label: 'New Outliner Folder (Group Selected)',
        category: 'Outliner',
        keywords: 'group layer organize',
        run: () => handleCreateGroup(),
      },
      {
        id: 'select-all',
        label: 'Select All Shapes',
        category: 'Outliner',
        shortcut: 'Ctrl+A',
        keywords: 'all everything select combine group',
        run: () => handleSelectAllShapes(),
      },
      {
        id: 'open-modifiers',
        label: 'Open Procedural Modifiers',
        category: 'Modify',
        shortcut: k('open_modifiers'),
        keywords: 'boolean csg hollow slice bricks snow moss facade array bevel',
        run: () => {
          if (selectedShapeIds.length > 0) setModifiersModalOpen(true);
          else showToast('Select a shape first');
        },
      },
      {
        id: 'drop-floor',
        label: 'Drop Selected Shape(s) to Floor',
        category: 'Transform',
        shortcut: k('drop_floor'),
        keywords: 'ground snap gravity rest',
        run: () => handleDropToFloor(),
      },
      {
        id: 'align-center-x',
        label: 'Align Selected: Center X',
        category: 'Transform',
        keywords: 'align middle horizontal',
        run: () => handleAlignShapes('centerX'),
      },
      {
        id: 'align-bottom',
        label: 'Align Selected: Bottom (Min Y)',
        category: 'Transform',
        keywords: 'align floor vertical',
        run: () => handleAlignShapes('bottom'),
      },
      {
        id: 'align-center-z',
        label: 'Align Selected: Center Z',
        category: 'Transform',
        keywords: 'align depth middle',
        run: () => handleAlignShapes('centerZ'),
      },
      {
        id: 'distribute-x',
        label: 'Distribute Selected Evenly (X)',
        category: 'Transform',
        keywords: 'space even horizontal',
        run: () => handleAlignShapes('distributeX'),
      },
      {
        id: 'distribute-z',
        label: 'Distribute Selected Evenly (Z)',
        category: 'Transform',
        keywords: 'space even depth',
        run: () => handleAlignShapes('distributeZ'),
      },
      // Edit
      {
        id: 'edit-undo',
        label: 'Undo',
        category: 'Edit',
        shortcut: 'Ctrl+Z',
        run: () => handleUndo(),
      },
      {
        id: 'edit-redo',
        label: 'Redo',
        category: 'Edit',
        shortcut: 'Ctrl+Shift+Z',
        run: () => handleRedo(),
      },
      {
        id: 'edit-duplicate',
        label: 'Duplicate Selected Shapes',
        category: 'Edit',
        shortcut: 'Ctrl+D',
        run: () => handleDuplicateShapes(),
      },
      {
        id: 'edit-merge',
        label: 'Merge Selected Shapes',
        category: 'Edit',
        keywords: 'combine join cluster',
        run: () => handleMergeSelected(),
      },
      {
        id: 'edit-split',
        label: 'Split Shape by Islands',
        category: 'Edit',
        keywords: 'separate clusters',
        run: () => handleSplitSelected(),
      },
      // View & Camera
      {
        id: 'open-slice',
        label: 'Toggle Slice Mode & Reference Blueprints',
        category: 'View',
        shortcut: k('open_slice'),
        keywords: 'cross section clip cut blueprint image overlay',
        run: () => setSliceBlueprintsOpen((o) => !o),
      },
      {
        id: 'open-theme',
        label: 'Open Theme Studio',
        category: 'View',
        keywords: 'color font ui customize dark light',
        run: () => setThemeModalOpen(true),
      },
      {
        id: 'toggle-zen',
        label: 'Toggle Zen Mode',
        category: 'View',
        shortcut: 'H',
        keywords: 'fullscreen hide ui clean',
        run: () => setZenMode((z) => !z),
      },
      {
        id: 'cam-frame',
        label: 'Frame Camera on Selection / Model',
        category: 'Camera',
        shortcut: k('frame_view'),
        keywords: 'zoom focus fit',
        run: () => viewportRef.current?.frameBounds(selectedShapeIds.length > 0),
      },
      {
        id: 'cam-iso',
        label: 'Camera Preset: Isometric',
        category: 'Camera',
        run: () => viewportRef.current?.setCameraPreset('iso'),
      },
      {
        id: 'cam-diorama',
        label: 'Camera Preset: Diorama',
        category: 'Camera',
        run: () => viewportRef.current?.setCameraPreset('diorama'),
      },
      {
        id: 'cam-front',
        label: 'Camera Preset: Front',
        category: 'Camera',
        run: () => viewportRef.current?.setCameraPreset('front'),
      },
      {
        id: 'cam-side',
        label: 'Camera Preset: Side (Right)',
        category: 'Camera',
        run: () => viewportRef.current?.setCameraPreset('right'),
      },
      {
        id: 'cam-top',
        label: 'Camera Preset: Top',
        category: 'Camera',
        run: () => viewportRef.current?.setCameraPreset('top'),
      },
      // Export
      {
        id: 'export-dialog',
        label: 'Open Import, Library & Export',
        category: 'Export',
        keywords: 'save load open library',
        run: () => {
          setLibraryInitialTab('export');
          setLibraryModalOpen(true);
        },
      },
      {
        id: 'export-glb',
        label: 'Export GLB (Binary GLTF 2.0)',
        category: 'Export',
        keywords: 'blender godot unity unreal 3d mesh',
        run: () => {
          void handleExportGlb();
        },
      },
      {
        id: 'export-gltf',
        label: 'Export GLTF (JSON Scene)',
        category: 'Export',
        keywords: 'blender godot unity unreal',
        run: () => {
          void handleExportGltf();
        },
      },
      {
        id: 'export-stl',
        label: 'Export STL (3D Printing)',
        category: 'Export',
        keywords: 'slicer cura prusa bambu print',
        run: () => handleExportStl(),
      },
      {
        id: 'export-png',
        label: 'Export PNG Render',
        category: 'Export',
        keywords: 'screenshot image',
        run: () => handleExportPng(false),
      },
      {
        id: 'export-png-alpha',
        label: 'Export Transparent PNG',
        category: 'Export',
        keywords: 'screenshot alpha cutout sticker',
        run: () => handleExportPng(true),
      },
      {
        id: 'export-turntable',
        label: 'Record 360° Turntable Video (.webm)',
        category: 'Export',
        keywords: 'spin video showcase',
        run: () => {
          void handleExportTurntable();
        },
      },
      // Studios & Settings
      {
        id: 'open-settings',
        label: 'Open Settings (Theme, Simple Mode, Preferences)',
        category: 'Camera',
        keywords: 'settings preferences theme simple mode customize autosave',
        run: () => {
          setSettingsInitialTab('general');
          setSettingsModalOpen(true);
        },
      },
      {
        id: 'open-simple-settings',
        label: 'Customize Simple Mode Features',
        category: 'Camera',
        keywords: 'simple advanced customize hide show tools',
        run: () => {
          setSettingsInitialTab('simple');
          setSettingsModalOpen(true);
        },
      },
      {
        id: 'open-slice-painter',
        label: 'Open 2D Slice / Layer Painter',
        category: 'Modify',
        keywords: '2d pixel layer cross section paint',
        run: () => setSlicePainterOpen(true),
      },
      {
        id: 'open-voxelize-studio',
        label: 'Open Voxelize & Advanced Export Studio',
        category: 'Export',
        keywords: 'obj stl glb gltf heightmap greedy sprite sheet blueprint zip',
        run: () => {
          setImportExportInitialTab('voxelize');
          setImportExportOpen(true);
        },
      },
      {
        id: 'open-vxls-format',
        label: '.vxls Format & Godot 4 Loader',
        category: 'Export',
        keywords: 'vxls binary godot gdscript loader spec export import tags props pivot animate',
        run: () => {
          setImportExportInitialTab('vxls');
          setImportExportOpen(true);
        },
      },
      {
        id: 'open-palette-audit',
        label: 'Open Palette Audit & Color Replace',
        category: 'Modify',
        keywords: 'unused duplicates merge snap tolerance replace color',
        run: () => setPaletteAuditOpen(true),
      },
      {
        id: 'open-render-studio',
        label: 'Open Render Studio (Sun, Sky, Bloom)',
        category: 'Camera',
        keywords: 'lighting glow bloom sky exposure high res png',
        run: () => {
          setStudioToolsTab('render');
          setStudioToolsOpen(true);
        },
      },
      {
        id: 'open-bookmarks',
        label: 'Open Camera Bookmarks',
        category: 'Camera',
        keywords: 'saved view preset camera',
        run: () => {
          setStudioToolsTab('bookmarks');
          setStudioToolsOpen(true);
        },
      },
      {
        id: 'open-history',
        label: 'Open Undo History Timeline & Auto-Save',
        category: 'Modify',
        keywords: 'undo timeline autosave recovery',
        run: () => {
          setStudioToolsTab('history');
          setStudioToolsOpen(true);
        },
      },
      {
        id: 'open-stamps',
        label: 'Open Stamp Brush Library',
        category: 'Create',
        keywords: 'stamp prefab brush saved',
        run: () => {
          setStudioToolsTab('stamps');
          setStudioToolsOpen(true);
        },
      },
      {
        id: 'open-stack',
        label: 'Open Modifier Stack & Linked Instances',
        category: 'Modify',
        keywords: 'non-destructive stack instance linked flatten',
        run: () => {
          setStudioToolsTab('stack');
          setStudioToolsOpen(true);
        },
      },
      {
        id: 'open-shader-console',
        label: 'Open Voxel Shader / Script Console (.xs)',
        category: 'Modify',
        keywords: 'script shader xs code procedural custom generator',
        run: () => setShaderConsoleOpen(true),
      },
      {
        id: 'toggle-timeline',
        label: timelineOpen ? 'Hide Animation Timeline' : 'Show Animation Timeline',
        category: 'Animate',
        keywords: 'animation keyframe timeline flipbook play godot',
        run: () => setTimelineOpen((v) => !v),
      },
      {
        id: 'toggle-solo',
        label: soloActive ? 'Exit Solo / Restore All Visibility' : 'Solo / Isolate Selected Shape(s)',
        shortcut: 'Shift+I',
        category: 'View',
        keywords: 'solo isolate hide unselected focus',
        run: () => {
          if (soloActive && soloVisibilityBackupRef.current) {
            const bak = soloVisibilityBackupRef.current;
            setModel((curr) => ({
              ...curr,
              shapes: curr.shapes.map((s) => ({ ...s, visible: bak.get(s.id) ?? s.visible })),
            }));
            soloVisibilityBackupRef.current = null;
            setSoloActive(false);
            showToast('Exited Solo mode');
          } else if (selectedShapeIds.length > 0) {
            const selSet = new Set(selectedShapeIds);
            const bak = new Map<string, boolean>();
            for (const s of model.shapes) bak.set(s.id, s.visible);
            soloVisibilityBackupRef.current = bak;
            setModel((curr) => ({
              ...curr,
              shapes: curr.shapes.map((s) => ({ ...s, visible: selSet.has(s.id) })),
            }));
            setSoloActive(true);
            showToast('Soloed selected shape(s)');
          }
        },
      },
      {
        id: 'preset-magicavoxel-keys',
        label: 'Switch to MagicaVoxel Shortcut Preset',
        category: 'Settings',
        keywords: 'keybind shortcut magicavoxel preset mv',
        run: () => {
          setKeybinds({
            ...DEFAULT_KEYBINDS,
            tool_select: 'v',
            tool_add: 't',
            tool_erase: 'x',
            tool_paint: 'p',
            tool_bucket: 'g',
            tool_extrude: 'f',
            tool_box_drag: 'b',
            tool_eyedropper: 'i',
            frame_view: 'z',
          });
          showToast('Applied MagicaVoxel shortcut preset');
        },
      },
    ];
  }, [
    keybinds,
    selectedShapeIds.length,
    handleQuickAddCube,
    handleSelectAllShapes,
    handleCreateGroup,
    handleDropToFloor,
    handleAlignShapes,
    handleUndo,
    handleRedo,
    handleDuplicateShapes,
    handleMergeSelected,
    handleSplitSelected,
    handleExportGlb,
    handleExportGltf,
    handleExportStl,
    handleExportPng,
    handleExportTurntable,
    showToast,
  ]);

  const shapesPanelNode = (
    <ShapesPanel
      shapes={model.shapes}
      groups={model.groups || []}
      selectedShapeIds={selectedShapeIds}
      selectedGroupId={selectedGroupId}
      clipboardCount={clipboardShapes.length}
      onSelectShape={handleSelectShape}
      onSelectGroup={handleSelectGroup}
      onOpenShapeCreator={() => {
        setMobileSheet(null);
        setShapeModalOpen(true);
      }}
      onCopyShapes={handleCopyShapes}
      onPasteShapes={handlePasteShapes}
      onDuplicateShapes={handleDuplicateShapes}
      onDeleteShapes={handleDeleteShapes}
      onMergeSelected={handleMergeSelected}
      onSplitSelected={handleSplitSelected}
      onBooleanSelected={handleBooleanSelected}
      onRenameShape={(id, name) =>
        commitShapes((prev) => prev.map((s) => (s.id === id ? { ...s, name } : s)))
      }
      onToggleVisible={(id) =>
        setModel((curr) => ({
          ...curr,
          shapes: curr.shapes.map((s) => (s.id === id ? { ...s, visible: !s.visible } : s)),
        }))
      }
      onToggleLocked={(id) =>
        setModel((curr) => ({
          ...curr,
          shapes: curr.shapes.map((s) => (s.id === id ? { ...s, locked: !s.locked } : s)),
        }))
      }
      onCreateGroup={handleCreateGroup}
      onRenameGroup={handleRenameGroup}
      onToggleGroupCollapsed={handleToggleGroupCollapsed}
      onToggleGroupVisible={handleToggleGroupVisible}
      onToggleGroupLocked={handleToggleGroupLocked}
      onDeleteGroup={handleDeleteGroup}
      onAssignShapeGroup={handleAssignShapeGroup}
      onMoveGroupParent={handleMoveGroupParent}
      onUpdateGroupMeta={handleUpdateGroupMeta}
      onUpdateShapeMeta={handleUpdateShapeMeta}
      showBulkActions={canShow('showShapesBulkActions')}
      showModifiersButton={canShow('showModifiersButton')}
      showAdvancedTransform={canShow('showAdvancedTransform')}
      showPaintEntireShape={canShow('showPaintEntireShape')}
      onDropToFloor={handleDropToFloor}
      onAlignShapes={handleAlignShapes}
      onUpdateTransform={handleTransformCommit}
      onRotateShape90={(id, axis, dir) => {
        commitShapes((prev) =>
          prev.map((s) => (s.id === id && !s.locked ? rotateShapeVoxels90(s, axis, dir) : s))
        );
        showToast(
          `Rotated ${dir === 2 ? '180°' : dir === 1 ? '+90°' : '-90°'} (${axis.toUpperCase()})`
        );
      }}
      onRotateShapeEuler={(id, degX, degY, degZ) => {
        commitShapes((prev) =>
          prev.map((s) =>
            s.id === id && !s.locked ? rotateShapeVoxelsEuler(s, degX, degY, degZ) : s
          )
        );
        showToast(`Rotated voxels (${degX}°, ${degY}°, ${degZ}°)`);
      }}
      scaleMode={scaleMode}
      onChangeScaleMode={setScaleMode}
      onScaleShapeUniform={(id, factor) => {
        commitShapes((prev) =>
          prev.map((s) =>
            s.id === id && !s.locked ? scaleShapeVoxelsSmart(s, factor, scaleMode) : s
          )
        );
        showToast(factor < 1 ? 'Scaled shape ÷2' : `Scaled shape ×${factor}`);
      }}
      onResizeShapeVoxels={(id, w, h, d) => {
        commitShapes((prev) =>
          prev.map((s) =>
            s.id === id && !s.locked ? resizeShapeVoxelsSmart(s, w, h, d, scaleMode) : s
          )
        );
        showToast(`Resized shape to ${w}×${h}×${d}`);
      }}
      onUpdatePivot={(id, pivot) => {
        const snappedPivot: Vec3 = [
          Math.round(pivot[0]),
          Math.round(pivot[1]),
          Math.round(pivot[2]),
        ];
        commitShapes((prev) => prev.map((s) => (s.id === id ? { ...s, pivot: snappedPivot } : s)));
      }}
      onUpdateFinish={(id, finish: MaterialFinish) =>
        commitShapes((prev) => prev.map((s) => (s.id === id ? { ...s, finish } : s)))
      }
      onUpdateMaterialOverrides={(id, overrides: VoxelMaterialOverrides | undefined) =>
        setModel((curr) => ({
          ...curr,
          shapes: curr.shapes.map((s) => (s.id === id ? { ...s, materialOverrides: overrides } : s)),
          updatedAt: Date.now(),
        }))
      }
      onFlipShape={(id, axis) =>
        commitShapes((prev) => prev.map((s) => (s.id === id ? flipShapeVoxels(s, axis) : s)))
      }
      activeColor={activeColor}
      brush={brush}
      onUpdateBrush={setBrush}
      onPaintEntireShape={handlePaintEntireShape}
      onOpenPaletteTab={openPaletteInspector}
      onOpenModifiers={() => setModifiersModalOpen(true)}
    />
  );

  const palettePanelNode = (
    <PalettePanel
      palette={model.palette}
      activeColor={activeColor}
      brushColorMode={brush.colorMode}
      brushColors={brush.brushColors}
      config={paletteConfig}
      hasSelectedShape={selectedShapeIds.length > 0}
      showAdvancedPalette={canShow('showPaletteGenerator')}
      onSelectColor={setActiveColor}
      onChangeBrushColorMode={(mode: BrushColorMode) =>
        setBrush((prev) => ({ ...prev, colorMode: mode }))
      }
      onToggleBrushColor={handleToggleBrushColor}
      onSetBrushColors={handleSetBrushColors}
      onConfigChange={setPaletteConfig}
      onGeneratePalette={handleGeneratePalette}
      onToggleLock={(id) =>
        setModel((curr) => ({
          ...curr,
          palette: curr.palette.map((sw) => (sw.id === id ? { ...sw, locked: !sw.locked } : sw)),
        }))
      }
      onAddSwatch={(hex) =>
        setModel((curr) => ({
          ...curr,
          palette: [...curr.palette, { id: generateId('sw'), hex, locked: true }],
        }))
      }
      onApplyPreset={(colors) =>
        setModel((curr) => ({
          ...curr,
          palette: colors.map((hex) => ({ id: generateId('sw'), hex, locked: false })),
        }))
      }
      onExtractFromModel={() => {
        const extracted = extractPaletteFromShapes(model.shapes);
        if (extracted.length > 0) {
          setModel((curr) => ({ ...curr, palette: extracted }));
        }
      }}
      onRecolorSelected={handleRecolorSelected}
      onRecolorModel={handleRecolorModel}
      modelMaterials={model.materials}
      paintTarget={brush.paintTarget ?? 'color'}
      activeMaterialId={brush.activeMaterialId ?? null}
      onChangePaintTarget={(paintTarget: BrushPaintTarget) =>
        setBrush((prev) => ({ ...prev, paintTarget }))
      }
      onSelectMaterial={(activeMaterialId) =>
        setBrush((prev) => ({ ...prev, activeMaterialId }))
      }
      onCreateMaterial={handleCreateMaterial}
      onUpdateMaterial={handleUpdateMaterial}
      onDeleteMaterial={handleDeleteMaterial}
      onApplyMaterialToSelected={handleApplyMaterialToSelected}
      paletteLinked={paletteLinked}
      onTogglePaletteLinked={() => {
        setPaletteLinked((v) => !v);
        showToast(paletteLinked ? 'Unlinked palette edits' : 'Linked palette edits to voxels');
      }}
      onUpdateLinkedSwatch={(swatchId, oldHex, newHex) => {
        const oldLow = oldHex.toLowerCase();
        const newLow = newHex.toLowerCase();
        if (oldLow === newLow) return;
        setActiveColor(newLow);
        setModel((curr) => ({
          ...curr,
          palette: curr.palette.map((sw) => (sw.id === swatchId ? { ...sw, hex: newLow } : sw)),
          shapes: curr.shapes.map((s) => {
            let changed = false;
            const next: Record<string, string> = {};
            for (const k in s.voxels) {
              const v = s.voxels[k];
              if (v.toLowerCase() === oldLow) {
                next[k] = newLow;
                changed = true;
              } else {
                next[k] = v;
              }
            }
            return changed ? { ...s, voxels: next } : s;
          }),
          updatedAt: Date.now(),
        }));
      }}
      onReorderPalette={(fromIdx, toIdx) => {
        setModel((curr) => {
          const next = [...curr.palette];
          const [moved] = next.splice(fromIdx, 1);
          if (!moved) return curr;
          next.splice(toIdx, 0, moved);
          return { ...curr, palette: next, updatedAt: Date.now() };
        });
      }}
      onGradientBetweenSwatches={(fromIdx, toIdx) => {
        const lo = Math.min(fromIdx, toIdx);
        const hi = Math.max(fromIdx, toIdx);
        if (hi - lo < 2) return;
        const parse = (h: string) => {
          const c = h.startsWith('#') ? h.slice(1) : h;
          return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
        };
        const toHex = (r: number, g: number, b: number) =>
          `#${Math.round(r).toString(16).padStart(2, '0')}${Math.round(g).toString(16).padStart(2, '0')}${Math.round(b).toString(16).padStart(2, '0')}`;
        const aHex = model.palette[lo].hex;
        const bHex = model.palette[hi].hex;
        const [ar, ag, ab] = parse(aHex);
        const [br, bg, bb] = parse(bHex);
        const remap = new Map<string, string>();
        const nextPalette = model.palette.map((sw, idx) => {
          if (idx <= lo || idx >= hi) return sw;
          const t = (idx - lo) / (hi - lo);
          const nh = toHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
          remap.set(sw.hex.toLowerCase(), nh);
          return { ...sw, hex: nh };
        });
        setModel((curr) => ({
          ...curr,
          palette: nextPalette,
          shapes: paletteLinked
            ? curr.shapes.map((s) => {
                let changed = false;
                const next: Record<string, string> = {};
                for (const k in s.voxels) {
                  const v = s.voxels[k];
                  const m = remap.get(v.toLowerCase());
                  if (m) {
                    next[k] = m;
                    changed = true;
                  } else {
                    next[k] = v;
                  }
                }
                return changed ? { ...s, voxels: next } : s;
              })
            : curr.shapes,
          updatedAt: Date.now(),
        }));
      }}
    />
  );

  const isCanvas = uiStyle === 'canvas' && !mobileMode;

  const visibleToolItems = simpleMode
    ? TOOL_ITEMS.filter((t) => simpleToolSet.has(t.id))
    : TOOL_ITEMS;

  const workspaceMenusNode = (
    <>
      <MenuDropdown label="File" align="left">
        {(close) => (
          <>
            <MenuItem
              icon={FilePlus2}
              label="New Blank Model"
              onClick={() => {
                handleNewBlankModel();
                close();
              }}
            />
            <MenuItem
              icon={FolderOpen}
              label={simpleMode ? 'Model Library…' : 'Open & Library…'}
              onClick={() => {
                setLibraryInitialTab('library');
                setLibraryModalOpen(true);
                close();
              }}
            />
            <MenuItem
              icon={Upload}
              label=".vxls Format & Godot 4…"
              onClick={() => {
                setImportExportInitialTab('vxls');
                setImportExportOpen(true);
                close();
              }}
            />
            <MenuItem
              icon={Box}
              label="Export Model…"
              onClick={() => {
                setLibraryInitialTab('export');
                setLibraryModalOpen(true);
                close();
              }}
            />
            <MenuDivider />
            <MenuSectionLabel>Interface Mode</MenuSectionLabel>
            <MenuItem
              label="Simple Mode"
              checked={simpleMode}
              onClick={() => {
                handleToggleUiMode('simple');
                close();
              }}
            />
            <MenuItem
              label="Advanced Mode"
              checked={!simpleMode}
              onClick={() => {
                handleToggleUiMode('advanced');
                close();
              }}
            />
            <MenuDivider />
            <MenuSectionLabel>UI Layout</MenuSectionLabel>
            <MenuItem
              label="Classic Studio"
              checked={uiStyle === 'studio'}
              onClick={() => {
                handleChangeUiStyle('studio');
                close();
              }}
            />
            <MenuItem
              label="Canvas (Floating Glass)"
              checked={uiStyle === 'canvas'}
              onClick={() => {
                handleChangeUiStyle('canvas');
                close();
              }}
            />
            <MenuDivider />
            <MenuItem
              icon={Smartphone}
              label="Switch to Mobile Layout"
              onClick={() => {
                handleToggleMobileMode();
                close();
              }}
            />
            <MenuItem
              icon={Settings}
              label="Settings & Theme…"
              onClick={() => {
                setSettingsInitialTab('general');
                setSettingsModalOpen(true);
                close();
              }}
            />
          </>
        )}
      </MenuDropdown>

      <MenuDropdown label="Create" align="center">
        {(close) => (
          <>
            <MenuItem
              icon={Plus}
              label="Add Shape…"
              onClick={() => {
                setShapeModalOpen(true);
                close();
              }}
            />
            {canShow('showCubeButton') && (
              <MenuItem
                icon={Box}
                label="Quick 1×1×1 Cube"
                onClick={() => {
                  handleQuickAddCube();
                  close();
                }}
              />
            )}
            {canShow('showModifiersButton') && (
              <>
                <MenuDivider />
                <MenuItem
                  icon={Wand2}
                  label="Procedural Modifiers…"
                  disabled={!primarySelectedShape || primarySelectedShape.locked}
                  onClick={() => {
                    setModifiersModalOpen(true);
                    close();
                  }}
                />
              </>
            )}
          </>
        )}
      </MenuDropdown>

      <MenuDropdown
        label="Tools"
        align="center"
        active={sliceBlueprintsOpen || slice.enabled || blueprints.some((b) => b.visible)}
      >
        {(close) => (
          <>
            {canShow('showSlicePainterButton') && (
              <MenuItem
                icon={Layers}
                label="2D Slice Painter…"
                disabled={!primarySelectedShape}
                onClick={() => {
                  setSlicePainterOpen(true);
                  close();
                }}
              />
            )}
            {canShow('showVoxelizeButton') && (
              <MenuItem
                icon={Upload}
                label="Mesh Voxelizer…"
                onClick={() => {
                  setImportExportInitialTab('voxelize');
                  setImportExportOpen(true);
                  close();
                }}
              />
            )}
            <MenuItem
              icon={Sparkles}
              label=".vxls Converter & Godot…"
              onClick={() => {
                setImportExportInitialTab('vxls');
                setImportExportOpen(true);
                close();
              }}
            />
            {canShow('showAuditButton') && (
              <MenuItem
                icon={Palette}
                label="Palette Audit & Replace…"
                onClick={() => {
                  setPaletteAuditOpen(true);
                  close();
                }}
              />
            )}
            {canShow('showStudioButton') && (
              <>
                <MenuDivider />
                <MenuItem
                  icon={SlidersHorizontal}
                  label="Render Studio & Cameras…"
                  onClick={() => {
                    setStudioToolsTab('render');
                    setStudioToolsOpen(true);
                    close();
                  }}
                />
              </>
            )}
            {canShow('showSliceButton') && (
              <MenuItem
                icon={Scissors}
                label="Slice & Blueprints"
                checked={sliceBlueprintsOpen || slice.enabled || blueprints.some((b) => b.visible)}
                onClick={() => {
                  setSliceBlueprintsOpen((o) => !o);
                  close();
                }}
              />
            )}
            <MenuDivider />
            <MenuItem
              icon={Sparkles}
              label="Voxel Shader Console (.xs)…"
              onClick={() => {
                setShaderConsoleOpen(true);
                close();
              }}
            />
            <MenuItem
              icon={Layers}
              label="Animation Timeline"
              checked={timelineOpen}
              onClick={() => {
                setTimelineOpen((v) => !v);
                close();
              }}
            />
            <MenuItem
              icon={Eye}
              label={soloActive ? 'Exit Solo Mode' : 'Solo Selected (Shift+I)'}
              checked={soloActive}
              onClick={() => {
                if (soloActive && soloVisibilityBackupRef.current) {
                  const bak = soloVisibilityBackupRef.current;
                  setModel((curr) => ({
                    ...curr,
                    shapes: curr.shapes.map((s) => ({
                      ...s,
                      visible: bak.get(s.id) ?? s.visible,
                    })),
                  }));
                  soloVisibilityBackupRef.current = null;
                  setSoloActive(false);
                } else if (selectedShapeIds.length > 0) {
                  const selSet = new Set(selectedShapeIds);
                  const bak = new Map<string, boolean>();
                  for (const s of model.shapes) bak.set(s.id, s.visible);
                  soloVisibilityBackupRef.current = bak;
                  setModel((curr) => ({
                    ...curr,
                    shapes: curr.shapes.map((s) => ({ ...s, visible: selSet.has(s.id) })),
                  }));
                  setSoloActive(true);
                }
                close();
              }}
            />
          </>
        )}
      </MenuDropdown>

      <MenuDropdown label="View" align="center">
        {(close) => (
          <>
            <MenuSectionLabel>Camera Presets</MenuSectionLabel>
            {(
              [
                { id: 'iso', label: 'Isometric' },
                { id: 'diorama', label: 'Diorama' },
                { id: 'front', label: 'Front' },
                { id: 'right', label: 'Side' },
                { id: 'top', label: 'Top' },
              ] as Array<{ id: CameraPreset; label: string }>
            ).map((cam) => (
              <MenuItem
                key={cam.id}
                label={cam.label}
                onClick={() => {
                  viewportRef.current?.setCameraPreset(cam.id);
                  close();
                }}
              />
            ))}
            <MenuItem
              icon={Focus}
              label="Frame Model"
              hint="F"
              onClick={() => {
                viewportRef.current?.frameBounds(false);
                close();
              }}
            />
            <MenuDivider />
            <MenuItem
              label="Orthographic Camera"
              checked={viewportSettings.orthoCamera}
              onClick={() => {
                setViewportSettings((s) => ({ ...s, orthoCamera: !s.orthoCamera }));
                close();
              }}
            />
            <MenuItem
              label="Ground Grid"
              checked={viewportSettings.showGrid}
              onClick={() => {
                setViewportSettings((s) => ({ ...s, showGrid: !s.showGrid }));
                close();
              }}
            />
            {canShow('showLightingAndDisplay') && (
              <>
                <MenuItem
                  label="Voxel Edges"
                  checked={viewportSettings.showVoxelEdges}
                  onClick={() => {
                    setViewportSettings((s) => ({
                      ...s,
                      showVoxelEdges: !s.showVoxelEdges,
                    }));
                    close();
                  }}
                />
                <MenuItem
                  label="Ambient Occlusion"
                  checked={viewportSettings.ambientOcclusion}
                  onClick={() => {
                    setViewportSettings((s) => ({
                      ...s,
                      ambientOcclusion: !s.ambientOcclusion,
                    }));
                    close();
                  }}
                />
              </>
            )}
            <MenuDivider />
            <MenuItem
              icon={Eye}
              label="Zen Mode (Hide UI)"
              hint="H"
              onClick={() => {
                setZenMode(true);
                close();
              }}
            />
          </>
        )}
      </MenuDropdown>
    </>
  );

  const renderInspectorPanelNode = (
    <RenderInspectorPanel
      settings={ptSettings}
      samples={ptSamples}
      paused={ptPaused}
      volumeInfo={ptVolumeInfo}
      turntableProgress={ptTurntableProgress}
      onChange={(patch) => setPtSettings((prev) => ({ ...prev, ...patch }))}
      onTogglePause={() => setPtPaused((p) => !p)}
      onResetSamples={() => {
        pathTracerRef.current?.resetSamples();
        setPtSamples(0);
      }}
      onSavePng={() => {
        const url = pathTracerRef.current?.savePng();
        if (!url) {
          showToast('Render frame unavailable');
          return;
        }
        const a = document.createElement('a');
        a.href = url;
        a.download = `${sanitizeVoxFilename(model.name, 'model')}_pathtraced_${ptSamples}spp.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showToast(`Saved path-traced PNG (${ptSamples} SPP)`);
      }}
      onUploadHdri={async (file) => {
        const ok = await pathTracerRef.current?.loadHdriFile(file);
        if (ok) {
          setPtSettings((prev) => ({ ...prev, hdriName: file.name }));
          showToast(`Loaded HDRI sky: ${file.name}`);
        } else {
          showToast('Could not load HDRI file');
        }
      }}
      onClearHdri={() => {
        pathTracerRef.current?.clearHdri();
        setPtSettings((prev) => ({ ...prev, hdriName: undefined }));
        showToast('Cleared HDRI sky map');
      }}
      onExportTurntable={async (frames, sppPerFrame) => {
        setPtTurntableProgress({ frame: 0, total: frames });
        const url = await pathTracerRef.current?.exportTurntable(frames, sppPerFrame, (frame, total) => {
          setPtTurntableProgress({ frame, total });
        });
        setPtTurntableProgress(null);
        if (!url) {
          showToast('Turntable export failed');
          return;
        }
        const a = document.createElement('a');
        a.href = url;
        a.download = `${sanitizeVoxFilename(model.name, 'model')}_pathtraced_turntable_${frames}f.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showToast(`Saved ${frames}-frame path-traced turntable sheet`);
      }}
    />
  );

  return (
    <div
      className={`flex flex-col w-screen h-[100dvh] bg-[var(--vxl-bg-base)] text-[var(--vxl-text-primary)] overflow-hidden select-none ${
        mobileMode ? 'mobile-ui' : ''
      } ${isCanvas ? 'ui-canvas' : ''}`}
    >
      {/* ============================================================
          Top Bar (Classic Studio Desktop / Mobile Header — Hidden in Canvas)
          ============================================================ */}
      {!zenMode &&
        !isCanvas &&
        (mobileMode ? (
          <header className="h-11 px-2.5 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)] flex items-center justify-between gap-2 shrink-0 z-20">
            {/* Left: Brand + Undo/Redo */}
            <div className="flex items-center gap-0.5 min-w-0">
              <span className="text-[14px] font-bold tracking-tight text-[var(--vxl-text-primary)] pl-1 pr-1.5 whitespace-nowrap">
                voxlshape
              </span>
              <button
                type="button"
                onClick={handleUndo}
                disabled={history.past.length === 0}
                title="Undo"
                className="w-8 h-8 rounded-md hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-30 text-[var(--vxl-text-secondary)] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={history.future.length === 0}
                title="Redo"
                className="w-8 h-8 rounded-md hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-30 text-[var(--vxl-text-secondary)] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>

            {/* Right: Render toggle + Shape + Menu */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (workspaceMode === 'editor') {
                    const cam = viewportRef.current?.getCameraState();
                    if (cam) setPtInitialCam({ position: cam.position, target: cam.target });
                    setPtSamples(0);
                    setPtPaused(false);
                    setWorkspaceMode('render');
                  } else {
                    const cam = pathTracerRef.current?.getCameraState();
                    setWorkspaceMode('editor');
                    if (cam) {
                      window.setTimeout(() => viewportRef.current?.setCameraState(cam.position, cam.target), 40);
                    }
                  }
                }}
                className={`h-8 px-2.5 rounded-md text-xs font-semibold border cursor-pointer ${
                  workspaceMode === 'render'
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-[var(--vxl-bg-control)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-primary)]'
                }`}
              >
                {workspaceMode === 'render' ? 'Editor' : 'Render'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileSheet(null);
                  setShapeModalOpen(true);
                }}
                title="Add Shape"
                className="h-8 px-2.5 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Shape</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileSheet((s) => (s === 'menu' ? null : 'menu'))}
                title="Project, Mode & Settings"
                className={`w-8 h-8 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                  mobileSheet === 'menu'
                    ? 'bg-[var(--vxl-bg-active)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
                    : 'bg-[var(--vxl-bg-control)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)]'
                }`}
              >
                <Menu className="w-4 h-4" />
              </button>
            </div>
          </header>
        ) : (
          <header className="h-11 px-3.5 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)] flex items-center justify-between gap-4 shrink-0 z-20">
            {/* Zone 1: Wordmark + Editable Model Title */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[14px] font-bold tracking-tight text-[var(--vxl-text-primary)] whitespace-nowrap shrink-0">
                voxlshape
              </span>
              <span className="text-[var(--vxl-border-strong)] select-none" aria-hidden="true">
                /
              </span>
              <input
                type="text"
                value={model.name}
                onChange={(e) => setModel((m) => ({ ...m, name: e.target.value }))}
                aria-label="Model name"
                className="w-32 sm:w-44 lg:w-52 bg-transparent text-xs font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] focus:text-[var(--vxl-text-primary)] focus:bg-[var(--vxl-bg-control)] px-1.5 py-1 rounded border border-transparent focus:border-[var(--vxl-accent)] focus:outline-none truncate transition-colors"
              />
            </div>

            {/* Zone 2: Clean Grouped Menus */}
            <nav className="hidden md:flex items-center gap-1" aria-label="Workspace menus">
              {workspaceMenusNode}
            </nav>

            {/* Zone 3: Quiet Utilities + Single Primary Export Action */}
            <div className="flex items-center gap-1 shrink-0">
              {/* MagicaVoxel-style Editor | Render Segmented Switcher */}
              <div className="flex items-center p-0.5 mr-1.5 rounded-md bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                <button
                  type="button"
                  onClick={() => {
                    if (workspaceMode === 'editor') return;
                    const cam = pathTracerRef.current?.getCameraState();
                    setWorkspaceMode('editor');
                    if (cam) {
                      window.setTimeout(() => viewportRef.current?.setCameraState(cam.position, cam.target), 40);
                    }
                  }}
                  className={`h-6 px-2.5 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    workspaceMode === 'editor'
                      ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] shadow-sm'
                      : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                  }`}
                >
                  Editor
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (workspaceMode === 'render') return;
                    const cam = viewportRef.current?.getCameraState();
                    if (cam) setPtInitialCam({ position: cam.position, target: cam.target });
                    setPtSamples(0);
                    setPtPaused(false);
                    setWorkspaceMode('render');
                  }}
                  className={`h-6 px-2.5 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    workspaceMode === 'render'
                      ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)] shadow-sm'
                      : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                  }`}
                  title="Switch to live progressive GPU path-traced Render view"
                >
                  Render
                </button>
              </div>

              {simpleMode && (
                <button
                  type="button"
                  onClick={() => handleToggleUiMode('advanced')}
                  title="Currently in Simple mode — click to switch to Advanced mode"
                  className="h-7 px-2 mr-1 rounded-md border border-[var(--vxl-border-subtle)] text-[11px] font-medium text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Simple
                </button>
              )}

              <button
                type="button"
                onClick={handleUndo}
                disabled={history.past.length === 0}
                title="Undo (Ctrl+Z)"
                className="w-7 h-7 rounded-md hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-30 text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={history.future.length === 0}
                title="Redo (Ctrl+Shift+Z)"
                className="w-7 h-7 rounded-md hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-30 text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>

              <div className="w-px h-4 bg-[var(--vxl-border-subtle)] mx-1" aria-hidden="true" />

              {canShow('showCommandPaletteButton') && (
                <button
                  type="button"
                  onClick={() => setCommandPaletteOpen(true)}
                  title="Command Palette (Ctrl+K)"
                  className="w-7 h-7 rounded-md hover:bg-[var(--vxl-hover-overlay)] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Command className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSettingsInitialTab('general');
                  setSettingsModalOpen(true);
                }}
                title="Settings, Theme & Simple Mode"
                className="w-7 h-7 rounded-md hover:bg-[var(--vxl-hover-overlay)] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setLibraryInitialTab('export');
                  setLibraryModalOpen(true);
                }}
                className="h-7 px-3 ml-1.5 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Export
              </button>
            </div>
          </header>
        ))}

      {/* ============================================================
          Main Workstation Flex Body (Unobstructed Center Canvas!)
          ============================================================ */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Labeled Tool Panel (Classic Studio Desktop Only, Collapsible) */}
        {!zenMode && !mobileMode && !isCanvas && (
          <aside
            className={`${
              toolsExpanded ? 'w-[184px]' : 'w-12'
            } bg-[var(--vxl-bg-surface)] border-r border-[var(--vxl-border-subtle)] flex flex-col shrink-0 z-10 overflow-hidden transition-[width] duration-150`}
          >
            {/* Panel Header + Collapse Toggle */}
            <div
              className={`h-9 border-b border-[var(--vxl-border-subtle)] flex items-center shrink-0 ${
                toolsExpanded ? 'justify-between px-3' : 'justify-center'
              }`}
            >
              {toolsExpanded && (
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)] whitespace-nowrap">
                  Tools
                </span>
              )}
              <button
                type="button"
                onClick={() => setToolsExpanded((v) => !v)}
                title={toolsExpanded ? 'Collapse tool labels' : 'Expand tool labels'}
                className="p-1 rounded text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] transition-colors cursor-pointer"
              >
                {toolsExpanded ? (
                  <PanelLeftClose className="w-3.5 h-3.5" />
                ) : (
                  <PanelLeftOpen className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {/* Tool List */}
            <div
              className={`flex-1 overflow-y-auto py-2 flex flex-col gap-0.5 ${
                toolsExpanded ? 'px-2' : 'items-center px-1'
              }`}
            >
              {(simpleMode ? TOOL_ITEMS.filter((t) => simpleToolSet.has(t.id)) : TOOL_ITEMS).map((tool, idx, visibleTools) => {
                const Icon = tool.icon;
                const isActive = activeTool === tool.id;
                const isNewGroup = idx === 0 || visibleTools[idx - 1].group !== tool.group;
                return (
                  <React.Fragment key={tool.id}>
                    {isNewGroup &&
                      (toolsExpanded ? (
                        <div
                          className={`text-[10px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)] px-2 ${
                            idx === 0 ? 'pt-0.5 pb-1' : 'pt-2.5 pb-1 mt-1 border-t border-[var(--vxl-border-subtle)]'
                          }`}
                        >
                          {TOOL_GROUP_LABELS[tool.group]}
                        </div>
                      ) : idx > 0 ? (
                        <div className="w-6 h-px bg-[var(--vxl-hover-overlay-strong)] my-1.5" />
                      ) : null)}
                    <button
                      type="button"
                      onClick={() => setActiveTool(tool.id)}
                      title={`${tool.label} (${tool.shortcut})`}
                      className={
                        toolsExpanded
                          ? `w-full h-8 px-2 rounded-md flex items-center gap-2 text-left transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)] font-medium'
                                : 'text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)]'
                            }`
                          : `w-9 h-9 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                                : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)]'
                            }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {toolsExpanded && (
                        <>
                          <span className="text-xs truncate flex-1">{tool.label}</span>
                          <span
                            className={`text-[10px] font-mono shrink-0 ${
                              isActive ? 'text-[var(--vxl-text-on-accent)]/80' : 'text-[var(--vxl-text-muted)]'
                            }`}
                          >
                            {tool.shortcut}
                          </span>
                        </>
                      )}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>

            {/* Active Color Swatch Indicator at Bottom of Tool Panel */}
            <div
              className={`border-t border-[var(--vxl-border-subtle)] p-2 shrink-0 ${
                toolsExpanded ? '' : 'flex justify-center'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setRightTab('palette');
                  setRightOpen(true);
                }}
                title={`Active Color: ${activeColor.toUpperCase()}`}
                className={
                  toolsExpanded
                    ? 'w-full h-9 px-2 rounded-md bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] flex items-center gap-2.5 transition-colors cursor-pointer'
                    : 'w-7 h-7 rounded-md border-2 border-white/30 hover:border-white transition-colors cursor-pointer'
                }
                style={toolsExpanded ? undefined : { backgroundColor: activeColor }}
              >
                {toolsExpanded && (
                  <>
                    <span
                      className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] shrink-0"
                      style={{ backgroundColor: activeColor }}
                    />
                    <div className="flex flex-col items-start min-w-0 leading-tight">
                      <span className="text-[10px] text-[var(--vxl-text-muted)]">Active Color</span>
                      <span className="text-[11px] font-mono text-[var(--vxl-text-primary)]">
                        {activeColor.toUpperCase()}
                      </span>
                    </div>
                  </>
                )}
              </button>
            </div>
          </aside>
        )}

        {/* Center 3D Viewport Area (supports drag-and-drop asset & blueprint import) */}
        <main
          className="flex-1 relative min-w-0 h-full overflow-hidden"
          onDragOver={(e) => {
            if (e.dataTransfer?.types.includes('Files')) {
              e.preventDefault();
              if (!viewportDragOver) setViewportDragOver(true);
            }
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setViewportDragOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setViewportDragOver(false);
            const file = e.dataTransfer?.files?.[0];
            if (file) void handleViewportFileDrop(file);
          }}
        >
          {viewportDragOver && (
            <div className="absolute inset-0 z-50 pointer-events-none flex items-center justify-center bg-[var(--vxl-accent)]/15 border-2 border-dashed border-[var(--vxl-accent)] backdrop-blur-[2px]">
              <div className="px-5 py-3 rounded-xl bg-[var(--vxl-bg-elevated)]/95 border border-[var(--vxl-border)] shadow-xl text-sm font-semibold text-[var(--vxl-text-primary)]">
                Drop .vox, .vxls, .litematic, .schem, .glb, .obj, .stl, blueprint, or .hdr sky
              </div>
            </div>
          )}
          {workspaceMode === 'render' ? (
            <PathTracedRenderViewport
              ref={pathTracerRef}
              shapes={model.shapes}
              modelMaterials={model.materials}
              settings={ptSettings}
              paused={ptPaused}
              initialCamera={ptInitialCam}
              onSamplesChange={setPtSamples}
              onVolumeInfo={setPtVolumeInfo}
              onFocusDistancePick={(dist) => {
                setPtSettings((prev) => ({ ...prev, focusDistance: dist }));
                showToast(`Focused lens at ${dist} u`);
              }}
            />
          ) : (
          <VoxelViewport
            ref={viewportRef}
            shapes={model.shapes}
            selectedShapeIds={selectedShapeIds}
            activeTool={activeTool}
            transformMode={transformMode}
            scaleMode={scaleMode}
            activeColor={activeColor}
            paletteHexes={paletteHexes}
            modelMaterials={model.materials}
            brush={brush}
            viewportSettings={viewportSettings}
            slice={slice}
            blueprints={blueprints}
            renderStudio={renderStudio}
            activeStamp={stamps.find((st) => st.id === activeStampId) || null}
            subSelection={subSelection}
            magicWandMode={magicWandMode}
            magicWandTolerance={magicWandTolerance}
            measurePoints={measurePoints}
            themeViewport={{
              override: theme.overrideViewport,
              bg: theme.viewportBg,
              gridMajor: theme.gridMajor,
              gridMinor: theme.gridMinor,
            }}
            mobileMode={mobileMode}
            touchOrbitLock={mobileMode && touchOrbitLock}
            onSelectShape={handleSelectShape}
            onBoxSelectShapes={(ids) => {
              setSelectedShapeIds(ids);
              showToast(ids.length > 0 ? `Selected ${ids.length} shape${ids.length > 1 ? 's' : ''}` : 'Cleared selection');
            }}
            onSubSelect={(sel) => {
              setSubSelection(sel);
              if (sel && sel.keys.length > 0) {
                showToast(`Selected ${sel.keys.length.toLocaleString()} voxels`);
              }
            }}
            onMeasurePoint={(coord, shapeName) => {
              setMeasurePoints((prev) => {
                if (!prev.start || (prev.start && prev.end)) {
                  return { start: coord, end: null, shapeNameStart: shapeName };
                }
                return { ...prev, end: coord, shapeNameEnd: shapeName };
              });
            }}
            onTransformPreview={handleTransformPreview}
            onTransformCommit={handleTransformCommit}
            onTransformShapesPreview={handleTransformShapesPreview}
            onTransformShapesCommit={handleTransformShapesCommit}
            onUpdateShapeVoxels={handleUpdateShapeVoxels}
            onBatchUpdateShapeVoxels={handleBatchUpdateShapeVoxels}
            onPickColor={(hex) => {
              setActiveColor(hex);
              showToast(`Sampled ${hex.toUpperCase()}`);
            }}
            onPickMaterial={(matId) => {
              setBrush((prev) => ({ ...prev, activeMaterialId: matId }));
            }}
            onHoverCoordChange={handleHoverCoordChange}
          />
          )}

          {/* Floating Voxel Sub-Selection Action Bar (Magic Wand) */}
          {workspaceMode === 'editor' && subSelection && subSelection.keys.length > 0 && (
            <div
              className={`absolute left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center gap-1.5 px-3 py-1.5 text-xs ${
                isCanvas
                  ? 'top-[68px] vxl-glass rounded-full'
                  : 'top-14 rounded-lg bg-[var(--vxl-bg-surface)]/95 border border-[var(--vxl-accent-border)] shadow-xl'
              }`}
            >
              <span className="font-mono text-[var(--vxl-accent-soft)] mr-1">
                {subSelection.keys.length.toLocaleString()} vox
              </span>
              <button
                type="button"
                onClick={() => setMagicWandMode((m) => (m === 'connected' ? 'all_matching' : 'connected'))}
                className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] text-[11px] cursor-pointer"
              >
                {magicWandMode === 'connected' ? 'Connected' : 'All Color'}
              </button>
              <label className="flex items-center gap-1 text-[10px] text-[var(--vxl-text-muted)] px-1" title="Color match tolerance">
                <span>Tol</span>
                <input
                  type="range"
                  min={0}
                  max={0.4}
                  step={0.02}
                  value={magicWandTolerance}
                  onChange={(e) => setMagicWandTolerance(Number(e.target.value))}
                  className="w-12 accent-[var(--vxl-accent)]"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const target = model.shapes.find((s) => s.id === subSelection.shapeId);
                  if (!target) return;
                  const next = { ...target.voxels };
                  for (const k of subSelection.keys) next[k] = activeColor;
                  handleUpdateShapeVoxels(target.id, next, true);
                  showToast('Recolored selected voxels');
                }}
                className="h-6 px-2 rounded bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)] text-[11px] font-medium cursor-pointer"
              >
                Recolor
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = model.shapes.find((s) => s.id === subSelection.shapeId);
                  if (!target) return;
                  const { remaining, extracted } = extractVoxelsByKeys(target.voxels, subSelection.keys);
                  if (Object.keys(extracted).length === 0) return;
                  const eb = getShapeBounds(extracted);
                  const newShape: VoxelShape = {
                    ...target,
                    id: generateId('shape'),
                    name: `${target.name} Selection`,
                    voxels: extracted,
                    pivot: integerPivotForBounds(eb, 'bottom'),
                    generator: undefined,
                    instanceOfId: undefined,
                  };
                  commitShapes((prev) => [
                    ...prev.map((s) => (s.id === target.id ? { ...s, voxels: remaining } : s)),
                    newShape,
                  ]);
                  setSelectedShapeIds([newShape.id]);
                  setSubSelection(null);
                  showToast('Extracted selection to new shape');
                }}
                className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] text-[11px] cursor-pointer"
              >
                Pop Out
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = model.shapes.find((s) => s.id === subSelection.shapeId);
                  if (!target) return;
                  const next = { ...target.voxels };
                  const selSet = new Set(subSelection.keys);
                  const moved: string[] = [];
                  for (const k of subSelection.keys) {
                    if (!target.voxels[k]) continue;
                    delete next[k];
                  }
                  for (const k of subSelection.keys) {
                    const col = target.voxels[k];
                    if (!col) continue;
                    const [x, y, z] = parseVoxelKey(k);
                    const nk = voxelKey(x, y + 1, z);
                    next[nk] = col;
                    moved.push(nk);
                  }
                  if (selSet.size === 0) return;
                  handleUpdateShapeVoxels(target.id, next, true);
                  setSubSelection({ shapeId: target.id, keys: moved });
                  showToast('Moved selection +1 Y');
                }}
                className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] text-[11px] cursor-pointer"
                title="Nudge selected voxels up by +1"
              >
                +Y
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = model.shapes.find((s) => s.id === subSelection.shapeId);
                  if (!target) return;
                  const next = { ...target.voxels };
                  const dupKeys: string[] = [];
                  for (const k of subSelection.keys) {
                    const col = target.voxels[k];
                    if (!col) continue;
                    const [x, y, z] = parseVoxelKey(k);
                    const nk = voxelKey(x, y + 1, z);
                    next[nk] = col;
                    dupKeys.push(nk);
                  }
                  handleUpdateShapeVoxels(target.id, next, true);
                  setSubSelection({ shapeId: target.id, keys: dupKeys });
                  showToast('Duplicated selection +1 Y');
                }}
                className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] text-[11px] cursor-pointer"
                title="Duplicate selected voxels +1 Y"
              >
                Dup
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = model.shapes.find((s) => s.id === subSelection.shapeId);
                  if (!target) return;
                  const next = { ...target.voxels };
                  for (const k of subSelection.keys) delete next[k];
                  handleUpdateShapeVoxels(target.id, next, true);
                  setSubSelection(null);
                  showToast('Deleted selected voxels');
                }}
                className="h-6 px-2 rounded bg-red-500/20 hover:bg-red-500/35 text-red-300 text-[11px] cursor-pointer"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setSubSelection(null)}
                className="h-6 px-1.5 rounded hover:bg-[var(--vxl-hover-overlay)] text-[var(--vxl-text-muted)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Floating Measure / Ruler Readout */}
          {(measurePoints.start || activeTool === 'measure') && (
            <div
              className={`absolute z-20 flex items-center gap-2 px-3 py-1.5 text-xs font-mono ${
                isCanvas
                  ? 'top-[68px] left-3.5 vxl-glass rounded-full'
                  : 'top-14 right-3 rounded-lg bg-[var(--vxl-bg-surface)]/95 border border-yellow-400/50 shadow-lg'
              }`}
            >
              {measurePoints.start && measurePoints.end ? (
                <>
                  {(() => {
                    const dx = Math.abs(measurePoints.end[0] - measurePoints.start[0]);
                    const dy = Math.abs(measurePoints.end[1] - measurePoints.start[1]);
                    const dz = Math.abs(measurePoints.end[2] - measurePoints.start[2]);
                    const dist = Math.hypot(dx, dy, dz).toFixed(2);
                    return (
                      <span className="text-yellow-300">
                        {dist} vox (Δ {dx}, {dy}, {dz})
                      </span>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => setMeasurePoints({ start: null, end: null })}
                    className="text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] cursor-pointer"
                  >
                    Clear
                  </button>
                </>
              ) : (
                <span className="text-yellow-200/90">
                  {measurePoints.start ? 'Click 2nd voxel to measure' : 'Click 1st voxel to measure'}
                </span>
              )}
            </div>
          )}

          {/* Quiet Viewport Readout / Zen Exit */}
          <div
            className={`absolute z-10 flex items-center gap-2.5 pointer-events-none ${
              mobileMode ? 'bottom-2.5 left-2.5' : isCanvas ? 'bottom-4 left-4' : 'top-3 left-3'
            }`}
          >
            {zenMode && (
              <button
                type="button"
                onClick={() => setZenMode(false)}
                className={`pointer-events-auto h-7 px-3 text-xs font-medium text-[var(--vxl-text-primary)] transition-colors cursor-pointer ${
                  isCanvas
                    ? 'vxl-glass rounded-full hover:opacity-90'
                    : 'rounded-md bg-[var(--vxl-bg-elevated)]/95 border border-[var(--vxl-border)] hover:bg-[var(--vxl-bg-hover)]'
                }`}
              >
                Exit Zen Mode (H)
              </button>
            )}
            {isCanvas ? (
              <div className="text-[11px] font-mono text-[var(--vxl-text-muted)] tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
                <span>{model.shapes.length} shapes</span>
                <span className="mx-1.5 opacity-45">·</span>
                <span>{totalVoxels.toLocaleString()} vox</span>
                <span ref={hoverSepRef} className="mx-1.5 opacity-45" style={{ display: 'none' }}>·</span>
                <span ref={hoverTextRef} className="text-[var(--vxl-text-secondary)]" style={{ display: 'none' }} />
              </div>
            ) : (
              <div className="text-[11px] font-mono text-[var(--vxl-text-secondary)] bg-[var(--vxl-bg-surface)]/90 border border-[var(--vxl-border-subtle)] px-2.5 py-1 rounded-md">
                <span>{model.shapes.length} shapes</span>
                <span className="mx-1.5 opacity-40">·</span>
                <span>{totalVoxels.toLocaleString()} vox</span>
                {!mobileMode && (
                  <>
                    <span ref={hoverSepRef} className="mx-1.5 opacity-40" style={{ display: 'none' }}>·</span>
                    <span ref={hoverTextRef} className="text-[var(--vxl-text-primary)]" style={{ display: 'none' }} />
                  </>
                )}
              </div>
            )}
          </div>

          {/* ============================================================
              Canvas UI Mode — Apple-Inspired Floating Frosted Glass Islands
              ============================================================ */}
          {!zenMode && isCanvas && (
            <>
              {/* Top Floating Island Bar (Left Brand+Menus / Center Segmented Mode / Right Actions) */}
              <div className="absolute inset-x-3.5 top-3.5 z-30 flex items-center justify-between gap-3 pointer-events-none">
                {/* Top-Left Capsule: Wordmark, Title & Menus */}
                <div className="pointer-events-auto vxl-glass rounded-full h-11 pl-4 pr-2 flex items-center gap-2 min-w-0">
                  <span className="text-[13px] font-bold tracking-tight text-[var(--vxl-text-primary)] whitespace-nowrap shrink-0">
                    voxlshape
                  </span>
                  <span className="text-[var(--vxl-border-strong)] select-none" aria-hidden="true">
                    ·
                  </span>
                  <input
                    type="text"
                    value={model.name}
                    onChange={(e) => setModel((m) => ({ ...m, name: e.target.value }))}
                    aria-label="Model name"
                    className="w-24 xl:w-36 bg-transparent text-xs font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] focus:text-[var(--vxl-text-primary)] focus:bg-[var(--vxl-glass-control)] px-2 py-1 rounded-full focus:outline-none truncate transition-colors"
                  />
                  <div className="w-px h-4 bg-[var(--vxl-border)] mx-0.5 hidden lg:block" aria-hidden="true" />
                  <nav className="hidden lg:flex items-center gap-0.5" aria-label="Workspace menus">
                    {workspaceMenusNode}
                  </nav>
                </div>

                {/* Top-Center Capsule: Apple-style Editor | Render Segmented Switcher */}
                <div className="pointer-events-auto vxl-glass rounded-full p-1 flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSwitchWorkspaceMode('editor')}
                    className={`h-8 px-4 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap ${
                      workspaceMode === 'editor'
                        ? 'vxl-seg-thumb text-[var(--vxl-text-primary)]'
                        : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                    }`}
                  >
                    Editor
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchWorkspaceMode('render')}
                    title="Switch to live progressive GPU path-traced Render view"
                    className={`h-8 px-4 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap ${
                      workspaceMode === 'render'
                        ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)] shadow-sm'
                        : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                    }`}
                  >
                    Render
                  </button>
                </div>

                {/* Top-Right Capsule: Undo/Redo, View, Inspector Toggle, Settings, Export */}
                <div className="pointer-events-auto vxl-glass rounded-full h-11 px-1.5 flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={history.past.length === 0}
                    title="Undo (Ctrl+Z)"
                    className="w-8 h-8 rounded-full hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-30 text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={history.future.length === 0}
                    title="Redo (Ctrl+Shift+Z)"
                    className="w-8 h-8 rounded-full hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-30 text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                  </button>

                  <div className="w-px h-4 bg-[var(--vxl-border)] mx-0.5" aria-hidden="true" />

                  <ViewSettingsPopover
                    viewportSettings={viewportSettings}
                    showLightingAndDisplay={canShow('showLightingAndDisplay')}
                    onUpdateSettings={setViewportSettings}
                    onSelectCameraPreset={(preset) => viewportRef.current?.setCameraPreset(preset)}
                    onFrameAll={() => viewportRef.current?.frameBounds(false)}
                  />

                  <button
                    type="button"
                    onClick={() => setRightOpen((o) => !o)}
                    title={rightOpen ? 'Hide Inspector' : 'Show Inspector'}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      rightOpen
                        ? 'bg-[var(--vxl-glass-control)] text-[var(--vxl-text-primary)]'
                        : 'text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)]'
                    }`}
                  >
                    {rightOpen ? (
                      <PanelRightClose className="w-3.5 h-3.5" />
                    ) : (
                      <PanelRightOpen className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSettingsInitialTab('general');
                      setSettingsModalOpen(true);
                    }}
                    title="Settings, UI Style & Theme"
                    className="w-8 h-8 rounded-full hover:bg-[var(--vxl-hover-overlay)] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLibraryInitialTab('export');
                      setLibraryModalOpen(true);
                    }}
                    className="h-8 px-4 ml-1 rounded-full bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Export
                  </button>
                </div>
              </div>

              {/* Floating Right Frosted Inspector Card */}
              {rightOpen && (
                <aside className="vxl-glass vxl-canvas-inspector absolute top-[68px] right-3.5 bottom-3.5 w-[302px] xl:w-[322px] rounded-[22px] flex flex-col overflow-hidden z-20 transition-all duration-150">
                  {workspaceMode === 'render' ? (
                    renderInspectorPanelNode
                  ) : (
                    <>
                      <div className="p-2.5 pb-1.5 shrink-0">
                        <div className="vxl-seg-track grid grid-cols-2 p-1 rounded-[13px] gap-1">
                          <button
                            type="button"
                            onClick={() => setRightTab('shapes')}
                            className={`h-8 rounded-[9px] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                              rightTab === 'shapes'
                                ? 'vxl-seg-thumb text-[var(--vxl-text-primary)]'
                                : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                            }`}
                          >
                            <Layers className="w-3.5 h-3.5" />
                            Shapes ({model.shapes.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setRightTab('palette')}
                            className={`h-8 rounded-[9px] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                              rightTab === 'palette'
                                ? 'vxl-seg-thumb text-[var(--vxl-text-primary)]'
                                : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                            }`}
                          >
                            <Palette className="w-3.5 h-3.5" />
                            Palette
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 min-h-0 overflow-hidden">
                        {rightTab === 'shapes' ? shapesPanelNode : palettePanelNode}
                      </div>
                    </>
                  )}
                </aside>
              )}

              {/* Floating Bottom Tool Dock (Editor mode only) */}
              {workspaceMode === 'editor' && (
                <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex justify-center w-full pointer-events-none px-4">
                  <CanvasDock
                    tools={visibleToolItems}
                    activeTool={activeTool}
                    transformMode={transformMode}
                    isBrushTool={isBrushTool}
                    brush={brush}
                    activeColor={activeColor}
                    activeBrushPreviewSwatches={activeBrushPreviewSwatches}
                    hasSelection={selectedShapeIds.length > 0}
                    showBrushTipAndMirror={canShow('showBrushTipAndMirror')}
                    optionsOpen={bottomDockOpen}
                    colorSourceDesc={describeToolColorSource(activeTool, brush)}
                    onSelectTool={(t) => setActiveTool(t)}
                    onSetTransformMode={(m) => setTransformMode(m)}
                    onRotateSelected90={(dir) => {
                      const selSet = new Set(selectedShapeIds);
                      commitShapes((prev) =>
                        prev.map((s) =>
                          selSet.has(s.id) && !s.locked ? rotateShapeVoxels90(s, 'y', dir) : s
                        )
                      );
                      showToast(
                        dir === 2
                          ? 'Rotated 180° (Y)'
                          : dir === 1
                          ? 'Rotated +90° (Y)'
                          : 'Rotated -90° (Y)'
                      );
                    }}
                    onScaleSelectedUniform={handleScaleSelectedUniform}
                    onUpdateBrush={setBrush}
                    onToggleBrushColor={handleToggleBrushColor}
                    onQuickFillShapeWithBrush={handleQuickFillShapeWithBrush}
                    onOpenPalette={() => {
                      setRightTab('palette');
                      setRightOpen(true);
                    }}
                    onToggleOptionsOpen={() => setBottomDockOpen((v) => !v)}
                  />
                </div>
              )}
            </>
          )}

          {/* Mobile Floating Draw / Orbit Switch when a Brush Tool is active */}
          {!zenMode && mobileMode && isBrushTool && (
            <div className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-0.5 p-1 rounded-lg bg-[var(--vxl-bg-surface)]/95 border border-[var(--vxl-border)] shadow-lg">
              <button
                type="button"
                onClick={() => setTouchOrbitLock(false)}
                className={`h-8 px-2.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  !touchOrbitLock
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                }`}
              >
                <ActiveToolIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Draw</span>
              </button>
              <button
                type="button"
                onClick={() => setTouchOrbitLock(true)}
                className={`h-8 px-2.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  touchOrbitLock
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                }`}
              >
                <Hand className="w-3.5 h-3.5 shrink-0" />
                <span>Orbit</span>
              </button>
            </div>
          )}

          {/* Top-Right Compact View Popover + Inspector Collapse Toggle (Classic Studio Desktop Only) */}
          {!zenMode && !mobileMode && !isCanvas && (
            <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
              <ViewSettingsPopover
                viewportSettings={viewportSettings}
                showLightingAndDisplay={canShow('showLightingAndDisplay')}
                onUpdateSettings={setViewportSettings}
                onSelectCameraPreset={(preset) => viewportRef.current?.setCameraPreset(preset)}
                onFrameAll={() => viewportRef.current?.frameBounds(false)}
              />
              <button
                type="button"
                onClick={() => setRightOpen((o) => !o)}
                title={rightOpen ? 'Collapse Inspector Panel' : 'Expand Inspector Panel'}
                className="h-8 w-8 rounded-md bg-[var(--vxl-bg-surface)]/95 hover:bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-subtle)] flex items-center justify-center text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] transition-colors cursor-pointer"
              >
                {rightOpen ? (
                  <PanelRightClose className="w-4 h-4" />
                ) : (
                  <PanelRightOpen className="w-4 h-4" />
                )}
              </button>
            </div>
          )}

          {/* Top-Center Gizmo Mode Selector (Move / Rotate / Scale) when Select & Move is active */}
          {!zenMode && !isCanvas && activeTool === 'select' && (
            <div
              className={`absolute ${
                mobileMode ? 'top-2.5' : 'top-3'
              } left-1/2 -translate-x-1/2 z-10 flex items-center gap-0.5 p-1 rounded-lg bg-[var(--vxl-bg-surface)] border border-[var(--vxl-border)] shadow-lg`}
            >
              {(
                [
                  { id: 'translate', label: 'Move', shortcut: 'G', icon: Move },
                  { id: 'rotate', label: 'Rotate', shortcut: 'R', icon: RotateCw },
                  { id: 'scale', label: 'Scale', shortcut: 'S', icon: Maximize2 },
                ] as const
              ).map((m) => {
                const MIcon = m.icon;
                const active = transformMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTransformMode(m.id)}
                    title={`${m.label} Gizmo (${m.shortcut})`}
                    className={`${
                      mobileMode ? 'h-9 px-3' : 'h-7 px-2.5'
                    } rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                        : 'text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-on-accent)] hover:bg-[var(--vxl-hover-overlay)]'
                    }`}
                  >
                    <MIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{m.label}</span>
                    {!mobileMode && (
                      <span
                        className={`text-[10px] font-mono ${
                          active ? 'text-[var(--vxl-text-on-accent)]/80' : 'text-[var(--vxl-text-muted)]'
                        }`}
                      >
                        {m.shortcut}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Subtle Transient Toast Feedback (Bottom-safe so it never covers top gizmo or Wand bar) */}
          {toastMsg && (
            <div
              className={`absolute left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 text-xs font-medium text-[var(--vxl-text-primary)] pointer-events-none whitespace-nowrap ${
                isCanvas
                  ? 'bottom-28 vxl-glass-elevated rounded-full'
                  : 'bottom-16 rounded-md bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-strong)] shadow-lg'
              }`}
            >
              {toastMsg}
            </div>
          )}

          {/* ============================================================
              Slim Contextual Bottom Tool Options Bar (Desktop Only)
              Camera/Display/Lighting now live in the top-right View popover
              ============================================================ */}
          {!zenMode && !mobileMode && !isCanvas && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[92%]">
              {bottomDockOpen ? (
                <div className="bg-[var(--vxl-bg-elevated)]/95 border border-[var(--vxl-border-subtle)] rounded-lg pl-3 pr-1.5 py-1.5 shadow-xl flex items-center gap-2">
                  {/* Contextual Tool Controls */}
                  {activeTool === 'select' ? (
                    <div className="flex items-center gap-2">
                      {/* 90° Grid Rotate Quick Buttons */}
                      <div className="flex items-center gap-0.5">
                        <span className="pr-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--vxl-text-muted)] whitespace-nowrap">
                          Rot Y
                        </span>
                        <button
                          type="button"
                          disabled={selectedShapeIds.length === 0}
                          onClick={() => {
                            const selSet = new Set(selectedShapeIds);
                            commitShapes((prev) =>
                              prev.map((s) =>
                                selSet.has(s.id) && !s.locked ? rotateShapeVoxels90(s, 'y', -1) : s
                              )
                            );
                            showToast('Rotated -90° (Y)');
                          }}
                          title="Grid Rotate -90° around Y"
                          className="h-7 px-2 rounded-md text-[11px] font-mono text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-35 flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          -90°
                        </button>
                        <button
                          type="button"
                          disabled={selectedShapeIds.length === 0}
                          onClick={() => {
                            const selSet = new Set(selectedShapeIds);
                            commitShapes((prev) =>
                              prev.map((s) =>
                                selSet.has(s.id) && !s.locked ? rotateShapeVoxels90(s, 'y', 1) : s
                              )
                            );
                            showToast('Rotated +90° (Y)');
                          }}
                          title="Grid Rotate +90° around Y (Shift+R)"
                          className="h-7 px-2 rounded-md text-[11px] font-mono text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-35 flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <RotateCw className="w-3 h-3" />
                          +90°
                        </button>
                        <button
                          type="button"
                          disabled={selectedShapeIds.length === 0}
                          onClick={() => {
                            const selSet = new Set(selectedShapeIds);
                            commitShapes((prev) =>
                              prev.map((s) =>
                                selSet.has(s.id) && !s.locked ? rotateShapeVoxels90(s, 'y', 2) : s
                              )
                            );
                            showToast('Rotated 180° (Y)');
                          }}
                          title="Grid Rotate 180° around Y"
                          className="h-7 px-2 rounded-md text-[11px] font-mono text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-35 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          180°
                        </button>
                      </div>

                      <div className="w-px h-4 bg-[var(--vxl-border-subtle)]" aria-hidden="true" />

                      {/* Voxel-Perfect Resampling Scale Quick Buttons */}
                      <div className="flex items-center gap-0.5">
                        <span className="pr-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--vxl-text-muted)] whitespace-nowrap">
                          Scale
                        </span>
                        <button
                          type="button"
                          disabled={selectedShapeIds.length === 0}
                          onClick={() => handleScaleSelectedUniform(0.5)}
                          title="Downsample shape to half voxel dimensions (÷2)"
                          className="h-7 px-2 rounded-md text-[11px] font-mono text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-35 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          ÷2
                        </button>
                        <button
                          type="button"
                          disabled={selectedShapeIds.length === 0}
                          onClick={() => handleScaleSelectedUniform(2)}
                          title="Subdivide every voxel into 2×2×2 real voxels (×2)"
                          className="h-7 px-2 rounded-md text-[11px] font-mono text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-35 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          ×2
                        </button>
                      </div>
                    </div>
                  ) : isBrushTool ? (
                    <div className="flex items-center gap-2 flex-wrap justify-center">
                      {/* Brush Size */}
                      {activeTool !== 'bucket' && activeTool !== 'extrude' && activeTool !== 'box_drag' && (
                        <>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-[var(--vxl-text-muted)] whitespace-nowrap">Size</span>
                            <input
                              type="range"
                              min={1}
                              max={Math.max(32, brush.size)}
                              step={1}
                              value={brush.size}
                              onChange={(e) => setBrush((b) => ({ ...b, size: Number(e.target.value) }))}
                              className="w-16"
                            />
                            <input
                              type="number"
                              min={1}
                              value={brush.size}
                              onChange={(e) =>
                                setBrush((b) => ({
                                  ...b,
                                  size: Math.max(1, parseInt(e.target.value, 10) || 1),
                                }))
                              }
                              aria-label="Brush size"
                              className="w-10 h-6 px-1 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[11px] font-mono text-[var(--vxl-text-primary)] text-right focus:outline-none focus:border-[var(--vxl-accent)]"
                            />
                          </div>

                          {/* Brush Tip */}
                          {canShow('showBrushTipAndMirror') && (
                            <select
                              value={brush.tip}
                              onChange={(e) => setBrush((b) => ({ ...b, tip: e.target.value as BrushTip }))}
                              aria-label="Brush tip shape"
                              className="h-7 px-1.5 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[11px] text-[var(--vxl-text-secondary)] focus:outline-none"
                            >
                              <option value="cube">Cube Tip</option>
                              <option value="sphere">Sphere Tip</option>
                              <option value="diamond">Diamond Tip</option>
                              <option value="disk">Flat Disk</option>
                            </select>
                          )}
                        </>
                      )}

                      {/* Shade Mode Toggle */}
                      {activeTool === 'shade' && (
                        <div className="flex items-center gap-0.5 p-0.5 bg-[var(--vxl-bg-base)] rounded border border-[var(--vxl-border-subtle)]">
                          <button
                            type="button"
                            onClick={() => setBrush((b) => ({ ...b, shadeMode: 'lighten' }))}
                            className={`h-6 px-2 rounded text-[11px] cursor-pointer ${
                              brush.shadeMode === 'lighten' ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]' : 'text-[var(--vxl-text-muted)]'
                            }`}
                          >
                            Lighten
                          </button>
                          <button
                            type="button"
                            onClick={() => setBrush((b) => ({ ...b, shadeMode: 'darken' }))}
                            className={`h-6 px-2 rounded text-[11px] cursor-pointer ${
                              brush.shadeMode === 'darken' ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]' : 'text-[var(--vxl-text-muted)]'
                            }`}
                          >
                            Darken
                          </button>
                        </div>
                      )}

                      {/* Spray Density */}
                      {activeTool === 'spray' && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[var(--vxl-text-muted)]">Density</span>
                          <input
                            type="range"
                            min={0.1}
                            max={0.95}
                            step={0.05}
                            value={brush.sprayDensity}
                            onChange={(e) =>
                              setBrush((b) => ({ ...b, sprayDensity: Number(e.target.value) }))
                            }
                            className="w-14"
                          />
                        </div>
                      )}

                      {/* Noise Variance */}
                      {activeTool === 'noise_paint' && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[var(--vxl-text-muted)]">Variance</span>
                          <input
                            type="range"
                            min={0.08}
                            max={0.5}
                            step={0.02}
                            value={brush.noiseVariance}
                            onChange={(e) =>
                              setBrush((b) => ({ ...b, noiseVariance: Number(e.target.value) }))
                            }
                            className="w-14"
                          />
                        </div>
                      )}

                      {/* Brush Color Source Indicator & Quick Mix Toggle */}
                      {(activeTool === 'noise_paint' || activeTool === 'spray') && (
                        <div className="flex items-center gap-1.5 pl-2 border-l border-[var(--vxl-border-subtle)]">
                          <div className="flex items-center gap-0.5 p-0.5 bg-[var(--vxl-bg-base)] rounded border border-[var(--vxl-border-subtle)]">
                            <button
                              type="button"
                              onClick={() => setBrush((b) => ({ ...b, colorMode: 'auto' }))}
                              title="Use Active Color + smooth tonal variations"
                              className={`h-6 px-1.5 rounded text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                                brush.colorMode === 'auto'
                                  ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                                  : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                              }`}
                            >
                              Auto
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setBrush((b) => ({
                                  ...b,
                                  colorMode: 'custom',
                                  brushColors:
                                    b.brushColors.length > 0 ? b.brushColors : [activeColor],
                                }));
                                setRightTab('palette');
                                setRightOpen(true);
                              }}
                              title="Pick exact colors in the Palette tab (Shift+Click swatches)"
                              className={`h-6 px-1.5 rounded text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                                brush.colorMode === 'custom'
                                  ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                                  : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                              }`}
                            >
                              Mix{brush.brushColors.length > 0 ? ` (${brush.brushColors.length})` : ''}
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setRightTab('palette');
                              setRightOpen(true);
                            }}
                            title={`${describeToolColorSource(activeTool, brush)} — click to edit colors in Palette`}
                            className="h-7 px-1.5 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] flex items-center gap-1 cursor-pointer"
                          >
                            {activeBrushPreviewSwatches.slice(0, 5).map((hex, i) => (
                              <span
                                key={`${hex}-${i}`}
                                className="w-3.5 h-3.5 rounded-sm border border-[var(--vxl-border-strong)] shrink-0"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleBrushColor(activeColor)}
                            title="Add or remove Active Color from Custom Brush Mix"
                            className="h-7 px-1.5 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] cursor-pointer whitespace-nowrap"
                          >
                            + Active
                          </button>
                        </div>
                      )}

                      {(activeTool === 'add' ||
                        activeTool === 'paint' ||
                        activeTool === 'bucket' ||
                        activeTool === 'box_drag') && (
                        <button
                          type="button"
                          onClick={() => {
                            setRightTab('palette');
                            setRightOpen(true);
                          }}
                          title="Click to change Active Color in Palette"
                          className="h-7 px-2 rounded-md bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] flex items-center gap-1.5 text-[11px] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] cursor-pointer whitespace-nowrap"
                        >
                          <span
                            className="w-3 h-3 rounded-sm border border-[var(--vxl-border-strong)] shrink-0"
                            style={{ backgroundColor: activeColor }}
                          />
                          <span className="font-mono">{activeColor.toUpperCase()}</span>
                        </button>
                      )}

                      {activeTool === 'shade' && (
                        <span className="text-[11px] text-[var(--vxl-text-muted)] whitespace-nowrap">
                          {describeToolColorSource(activeTool, brush)}
                        </span>
                      )}

                      {/* Symmetry Mirror Toggles */}
                      {canShow('showBrushTipAndMirror') && activeTool !== 'bucket' && activeTool !== 'extrude' && activeTool !== 'box_drag' && (
                        <div className="flex items-center gap-1 pl-2 border-l border-[var(--vxl-border-subtle)]">
                          <span className="text-[10px] uppercase tracking-wider text-[var(--vxl-text-muted)] whitespace-nowrap">
                            Mirror
                          </span>
                          {(['x', 'y', 'z'] as const).map((axis) => (
                            <button
                              key={axis}
                              type="button"
                              onClick={() =>
                                setBrush((b) => ({
                                  ...b,
                                  symmetry: { ...b.symmetry, [axis]: !b.symmetry[axis] },
                                }))
                              }
                              className={`w-6 h-6 rounded text-[10px] font-mono uppercase transition-colors cursor-pointer ${
                                brush.symmetry[axis]
                                  ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                                  : 'bg-[var(--vxl-bg-base)] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] border border-[var(--vxl-border-subtle)]'
                              }`}
                            >
                              {axis}
                            </button>
                          ))}
                          <select
                            title="Radial rotational symmetry folds around Y pivot"
                            value={brush.radialSymmetry ?? 1}
                            onChange={(e) =>
                              setBrush((b) => ({ ...b, radialSymmetry: Number(e.target.value) }))
                            }
                            className="h-6 px-1 rounded text-[10px] font-mono bg-[var(--vxl-bg-base)] text-[var(--vxl-text-secondary)] border border-[var(--vxl-border-subtle)] cursor-pointer"
                          >
                            <option value={1}>1×</option>
                            <option value={2}>2×</option>
                            <option value={3}>3×</option>
                            <option value={4}>4×</option>
                            <option value={6}>6×</option>
                            <option value={8}>8×</option>
                          </select>
                        </div>
                      )}

                      {/* 1-Click Paint Entire Selected Shape */}
                      {(activeTool === 'paint' ||
                        activeTool === 'noise_paint' ||
                        activeTool === 'spray' ||
                        activeTool === 'shade') && (
                        <button
                          type="button"
                          disabled={selectedShapeIds.length === 0}
                          onClick={handleQuickFillShapeWithBrush}
                          title="Apply this brush across the entire selected shape"
                          className="h-7 px-2.5 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] disabled:opacity-35 text-[11px] font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Paintbrush className="w-3 h-3" />
                          Fill Shape
                        </button>
                      )}

                      {(activeTool === 'bucket' || activeTool === 'extrude' || activeTool === 'box_drag') && (
                        <span className="text-[11px] text-[var(--vxl-text-muted)] whitespace-nowrap">
                          {activeTool === 'bucket' && 'Click a voxel to flood-fill connected color'}
                          {activeTool === 'extrude' && 'Click face to extrude 1 layer (copies color)'}
                          {activeTool === 'box_drag' && 'Click and drag to build a solid voxel box'}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] text-[var(--vxl-text-muted)] whitespace-nowrap pr-1">
                      Click any voxel to sample its color
                    </div>
                  )}

                  <div className="w-px h-4 bg-[var(--vxl-border-subtle)] ml-0.5" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => setBottomDockOpen(false)}
                    title="Collapse tool bar"
                    className="w-6 h-6 rounded hover:bg-[var(--vxl-hover-overlay)] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setBottomDockOpen(true)}
                  className="h-7 px-3 rounded-md bg-[var(--vxl-bg-elevated)]/95 border border-[var(--vxl-border-subtle)] text-[11px] font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center gap-1.5 shadow-lg transition-colors cursor-pointer"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                  Tool Options
                </button>
              )}
            </div>
          )}
        </main>

        {/* Right Docked Inspector Sidebar (Classic Studio Desktop Only) */}
        {!zenMode && !mobileMode && !isCanvas && rightOpen && (
          <aside className="w-[300px] xl:w-[320px] bg-[var(--vxl-bg-surface)] border-l border-[var(--vxl-border-subtle)] flex flex-col shrink-0 z-10 overflow-hidden">
            {workspaceMode === 'render' ? (
              renderInspectorPanelNode
            ) : (
              <>
                {/* Clean Underline Inspector Tabs */}
                <div className="grid grid-cols-2 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)] shrink-0">
                  <button
                    type="button"
                    onClick={() => setRightTab('shapes')}
                    className={`h-10 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                      rightTab === 'shapes'
                        ? 'border-[var(--vxl-accent)] text-[var(--vxl-text-primary)]'
                        : 'border-transparent text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Shapes ({model.shapes.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('palette')}
                    className={`h-10 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                      rightTab === 'palette'
                        ? 'border-[var(--vxl-accent)] text-[var(--vxl-text-primary)]'
                        : 'border-transparent text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                    }`}
                  >
                    <Palette className="w-3.5 h-3.5" />
                    Palette
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-hidden">
                  {rightTab === 'shapes' ? shapesPanelNode : palettePanelNode}
                </div>
              </>
            )}
          </aside>
        )}

        {/* ============================================================
            Mobile Slide-Up Drawer Sheets (Tools / Shapes / Palette / View / Menu)
            ============================================================ */}
        {!zenMode && mobileMode && mobileSheet && (
          <div
            className="absolute inset-0 z-30 flex flex-col justify-end bg-black/55"
            onClick={() => setMobileSheet(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[var(--vxl-bg-surface)] border-t border-[var(--vxl-border)] rounded-t-2xl shadow-2xl flex flex-col max-h-[68dvh] overflow-hidden"
            >
              {/* Sheet Header */}
              <div className="h-11 px-4 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)] flex items-center justify-between shrink-0">
                <span className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                  {mobileSheet === 'tools' && 'Tools'}
                  {mobileSheet === 'shapes' && `Shapes (${model.shapes.length})`}
                  {mobileSheet === 'palette' && 'Color Palette & Brush Mix'}
                  {mobileSheet === 'view' && 'Camera & Viewport'}
                  {mobileSheet === 'menu' && 'Project & Export'}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileSheet(null)}
                  className="w-9 h-9 -mr-1.5 rounded-md text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Sheet Body */}
              <div className="flex-1 min-h-0 overflow-y-auto">
                {mobileSheet === 'tools' && (
                  <div className="p-3.5 space-y-3">
                    {(['transform', 'sculpt', 'paint'] as const).map((group) => (
                      <div key={group} className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-[var(--vxl-text-muted)] px-0.5">
                          {TOOL_GROUP_LABELS[group]}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {TOOL_ITEMS.filter(
                            (t) => t.group === group && (!simpleMode || simpleToolSet.has(t.id))
                          ).map((tool) => {
                            const Icon = tool.icon;
                            const isActive = activeTool === tool.id;
                            return (
                              <button
                                key={tool.id}
                                type="button"
                                onClick={() => {
                                  setActiveTool(tool.id);
                                  setMobileSheet(null);
                                }}
                                className={`h-14 px-2 rounded-lg border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                                  isActive
                                    ? 'bg-[var(--vxl-accent)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-on-accent)] font-semibold'
                                    : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-secondary)] active:bg-[var(--vxl-bg-hover)]'
                                }`}
                              >
                                <Icon className="w-4 h-4 shrink-0" />
                                <span className="text-[11px] leading-tight text-center truncate w-full">
                                  {tool.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {mobileSheet === 'shapes' && (
                  <div className="h-[58dvh] flex flex-col">{shapesPanelNode}</div>
                )}

                {mobileSheet === 'palette' && (
                  <div className="h-[58dvh] flex flex-col">{palettePanelNode}</div>
                )}

                {mobileSheet === 'view' && (
                  <div className="p-4 space-y-4">
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-[var(--vxl-text-secondary)]">Camera Angle</div>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'iso', label: 'Isometric' },
                            { id: 'diorama', label: 'Diorama' },
                            { id: 'front', label: 'Front' },
                            { id: 'right', label: 'Side' },
                            { id: 'top', label: 'Top' },
                          ] as Array<{ id: CameraPreset; label: string }>
                        ).map((cam) => (
                          <button
                            key={cam.id}
                            type="button"
                            onClick={() => {
                              viewportRef.current?.setCameraPreset(cam.id);
                              setMobileSheet(null);
                            }}
                            className="h-10 rounded-lg bg-[var(--vxl-bg-base)] active:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] cursor-pointer"
                          >
                            {cam.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            viewportRef.current?.frameBounds(false);
                            setMobileSheet(null);
                          }}
                          className="h-10 rounded-lg bg-[var(--vxl-bg-base)] active:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Focus className="w-3.5 h-3.5" />
                          Frame All
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setViewportSettings((s) => ({ ...s, orthoCamera: !s.orthoCamera }))
                          }
                          className={`h-10 rounded-lg border text-xs font-medium cursor-pointer ${
                            viewportSettings.orthoCamera
                              ? 'bg-[var(--vxl-accent)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-on-accent)]'
                              : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border)] text-[var(--vxl-text-secondary)]'
                          }`}
                        >
                          {viewportSettings.orthoCamera ? 'Ortho' : 'Perspective'}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-[var(--vxl-text-secondary)]">Display</div>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setViewportSettings((s) => ({ ...s, showGrid: !s.showGrid }))
                          }
                          className={`h-10 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                            viewportSettings.showGrid
                              ? 'bg-[var(--vxl-bg-active)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
                              : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border)] text-[var(--vxl-text-muted)]'
                          }`}
                        >
                          <Grid3x3 className="w-3.5 h-3.5" />
                          Grid
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setViewportSettings((s) => ({
                              ...s,
                              showVoxelEdges: !s.showVoxelEdges,
                            }))
                          }
                          className={`h-10 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                            viewportSettings.showVoxelEdges
                              ? 'bg-[var(--vxl-bg-active)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
                              : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border)] text-[var(--vxl-text-muted)]'
                          }`}
                        >
                          <Box className="w-3.5 h-3.5" />
                          Edges
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setViewportSettings((s) => ({
                              ...s,
                              ambientOcclusion: !s.ambientOcclusion,
                            }))
                          }
                          className={`h-10 rounded-lg border text-xs font-medium cursor-pointer ${
                            viewportSettings.ambientOcclusion
                              ? 'bg-[var(--vxl-bg-active)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
                              : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border)] text-[var(--vxl-text-muted)]'
                          }`}
                        >
                          Shadows / AO
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-[var(--vxl-text-secondary)]">Lighting</div>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { id: 'studio', label: 'Studio Dark' },
                            { id: 'daylight', label: 'Daylight' },
                            { id: 'dusk', label: 'Warm Dusk' },
                            { id: 'blueprint', label: 'Blueprint' },
                          ] as Array<{ id: LightingPreset; label: string }>
                        ).map((l) => (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => setViewportSettings((s) => ({ ...s, lighting: l.id }))}
                            className={`h-10 rounded-lg border text-xs font-medium cursor-pointer ${
                              viewportSettings.lighting === l.id
                                ? 'bg-[var(--vxl-accent)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-on-accent)]'
                                : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border)] text-[var(--vxl-text-secondary)]'
                            }`}
                          >
                            {l.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {mobileSheet === 'menu' && (
                  <div className="p-4 space-y-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-[var(--vxl-text-muted)]">Model Name</label>
                      <input
                        type="text"
                        value={model.name}
                        onChange={(e) => setModel((m) => ({ ...m, name: e.target.value }))}
                        className="w-full h-10 px-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-sm text-[var(--vxl-text-primary)] focus:outline-none focus:border-[var(--vxl-accent)]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          handleQuickAddCube();
                          setMobileSheet(null);
                        }}
                        className="h-11 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        Add 1×1 Cube
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileSheet(null);
                          setShapeModalOpen(true);
                        }}
                        className="h-11 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Box className="w-4 h-4" />
                        Shape Library
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileSheet(null);
                          setLibraryInitialTab('library');
                          setLibraryModalOpen(true);
                        }}
                        className="h-11 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FolderOpen className="w-4 h-4" />
                        Import & Library
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileSheet(null);
                          handleNewBlankModel();
                        }}
                        className="h-11 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FilePlus2 className="w-4 h-4" />
                        New Model
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={!primarySelectedShape || primarySelectedShape.locked}
                      onClick={() => {
                        setMobileSheet(null);
                        setModifiersModalOpen(true);
                      }}
                      className="w-full h-11 rounded-lg bg-[var(--vxl-accent-tint)] border border-[var(--vxl-accent-border)] text-xs font-medium text-[var(--vxl-accent-soft)] disabled:opacity-35 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Wand2 className="w-4 h-4" />
                      Procedural Modifiers (Bricks, Snow, Moss…)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheet(null);
                        setSliceBlueprintsOpen(true);
                      }}
                      className="w-full h-11 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Scissors className="w-4 h-4" />
                      Slice Mode & Reference Blueprints
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheet(null);
                        setCommandPaletteOpen(true);
                      }}
                      className="w-full h-11 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Command className="w-4 h-4" />
                      Command Palette & Keybinds
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleUiMode(simpleMode ? 'advanced' : 'simple')}
                        className="h-11 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <SlidersHorizontal className="w-4 h-4" />
                        {simpleMode ? 'Simple Mode' : 'Advanced Mode'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileSheet(null);
                          setSettingsInitialTab('general');
                          setSettingsModalOpen(true);
                        }}
                        className="h-11 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Settings className="w-4 h-4" />
                        Settings & Theme
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheet(null);
                        setImportExportInitialTab('vxls');
                        setImportExportOpen(true);
                      }}
                      className="w-full h-11 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      .vxls Format & Godot 4 Loader
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheet(null);
                        handleToggleMobileMode();
                      }}
                      className="w-full h-11 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Monitor className="w-4 h-4" />
                      Switch to Desktop Layout
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheet(null);
                        setLibraryInitialTab('export');
                        setLibraryModalOpen(true);
                      }}
                      className="w-full h-11 rounded-lg bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] cursor-pointer"
                    >
                      Export Model (.vxls / .glb / .stl / .vox)
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Bottom Animation Timeline (Desktop) */}
      {!zenMode && !mobileMode && (
        <AnimationTimelinePanel
          isOpen={timelineOpen}
          clips={model.animations ?? []}
          activeClipId={activeClipId}
          currentTime={animTime}
          isPlaying={animPlaying}
          shapes={model.shapes}
          groups={model.groups ?? []}
          selectedShapeIds={selectedShapeIds}
          selectedGroupId={selectedGroupId}
          onToggleOpen={() => setTimelineOpen((v) => !v)}
          onSelectClip={(id) => {
            setActiveClipId(id);
            setAnimTime(0);
            setAnimPlaying(false);
            const clip = (model.animations ?? []).find((c) => c.id === id);
            if (clip) {
              viewportRef.current?.applyAnimationPose(
                evaluateAnimationClip(clip, 0, animPoseRef.current),
                model.shapes
              );
            }
          }}
          onCreateClip={(preset) => {
            const clip: VoxelAnimationClip =
              preset === 'empty'
                ? {
                    id: generateId('anim'),
                    name: `Clip ${(model.animations?.length ?? 0) + 1}`,
                    duration: 3,
                    fps: 24,
                    loop: true,
                    tracks: [],
                  }
                : createPresetAnimationClip(
                    preset,
                    model.shapes,
                    selectedShapeIds,
                    selectedGroupId,
                    model.groups
                  );
            setModel((curr) => ({
              ...curr,
              animations: [...(curr.animations ?? []), clip],
              updatedAt: Date.now(),
            }));
            setActiveClipId(clip.id);
            setAnimTime(0);
            if (preset !== 'empty') setAnimPlaying(true);
            showToast(`Created animation "${clip.name}"`);
          }}
          onDeleteClip={(clipId) => {
            setAnimPlaying(false);
            setModel((curr) => ({
              ...curr,
              animations: (curr.animations ?? []).filter((c) => c.id !== clipId),
              updatedAt: Date.now(),
            }));
            if (activeClipId === clipId) setActiveClipId(null);
            viewportRef.current?.applyAnimationPose(null, model.shapes);
          }}
          onUpdateClipMeta={(clipId, patch) => {
            setModel((curr) => ({
              ...curr,
              animations: (curr.animations ?? []).map((c) =>
                c.id === clipId ? { ...c, ...patch } : c
              ),
              updatedAt: Date.now(),
            }));
          }}
          onTogglePlay={() => {
            const clips = model.animations ?? [];
            if (clips.length === 0) return;
            if (!activeClipId) setActiveClipId(clips[0].id);
            if (animPlaying) {
              setAnimPlaying(false);
            } else {
              setAnimPlaying(true);
            }
          }}
          onSeek={(t) => {
            setAnimTime(t);
            const clips = model.animations ?? [];
            const active = clips.find((c) => c.id === activeClipId) ?? clips[0];
            if (active) {
              viewportRef.current?.applyAnimationPose(
                evaluateAnimationClip(active, t, animPoseRef.current),
                model.shapes
              );
            }
          }}
          onAddKeyframe={(interp: AnimationInterpolation = 'easeInOut') => {
            const clips = model.animations ?? [];
            let targetClip = clips.find((c) => c.id === activeClipId) ?? clips[0];
            if (!targetClip) return;
            let nextClip = targetClip;
            if (selectedGroupId) {
              nextClip = upsertKeyframe(nextClip, 'group', selectedGroupId, {
                time: animTime,
                position: [0, 0, 0],
                rotation: [0, 0, 0],
                scale: [1, 1, 1],
                visible: true,
                interp,
              });
            } else {
              for (const sid of selectedShapeIds) {
                const s = model.shapes.find((sh) => sh.id === sid);
                if (!s) continue;
                nextClip = upsertKeyframe(nextClip, 'shape', s.id, {
                  time: animTime,
                  position: [...s.position],
                  rotation: [...s.rotation],
                  scale: [...s.scale],
                  visible: s.visible,
                  interp,
                });
              }
            }
            setModel((curr) => ({
              ...curr,
              animations: (curr.animations ?? []).map((c) =>
                c.id === nextClip.id ? nextClip : c
              ),
              updatedAt: Date.now(),
            }));
            showToast(`Recorded keyframe at ${animTime.toFixed(2)}s`);
          }}
          onDeleteKeyframe={(trackId, time) => {
            const clips = model.animations ?? [];
            const active = clips.find((c) => c.id === activeClipId) ?? clips[0];
            if (!active) return;
            const nextClip = deleteAnimKeyframe(active, trackId, time);
            setModel((curr) => ({
              ...curr,
              animations: (curr.animations ?? []).map((c) =>
                c.id === nextClip.id ? nextClip : c
              ),
              updatedAt: Date.now(),
            }));
          }}
        />
      )}

      {/* ============================================================
          Mobile Docked Bottom Controls (Quick Strip + 4-Tab Nav Bar)
          ============================================================ */}
      {!zenMode && mobileMode && (
        <footer className="bg-[var(--vxl-bg-surface)] border-t border-[var(--vxl-border)] shrink-0 z-20 safe-pb">
          {/* Row 1: Scrollable Contextual Quick Strip */}
          <div className="h-11 px-2.5 border-b border-[var(--vxl-border-subtle)] flex items-center gap-2 overflow-x-auto no-scrollbar">
            {activeTool === 'select' ? (
              <>
                <button
                  type="button"
                  disabled={selectedShapeIds.length === 0}
                  onClick={() => {
                    const selSet = new Set(selectedShapeIds);
                    commitShapes((prev) =>
                      prev.map((s) =>
                        selSet.has(s.id) && !s.locked ? rotateShapeVoxels90(s, 'y', -1) : s
                      )
                    );
                    showToast('Rotated -90° (Y)');
                  }}
                  className="h-8 px-2.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] disabled:opacity-35 text-xs font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  -90°
                </button>
                <button
                  type="button"
                  disabled={selectedShapeIds.length === 0}
                  onClick={() => {
                    const selSet = new Set(selectedShapeIds);
                    commitShapes((prev) =>
                      prev.map((s) =>
                        selSet.has(s.id) && !s.locked ? rotateShapeVoxels90(s, 'y', 1) : s
                      )
                    );
                    showToast('Rotated +90° (Y)');
                  }}
                  className="h-8 px-2.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] disabled:opacity-35 text-xs font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  +90°
                </button>
                <button
                  type="button"
                  disabled={selectedShapeIds.length === 0}
                  onClick={() => handleScaleSelectedUniform(0.5)}
                  className="h-8 px-2.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] disabled:opacity-35 text-xs font-mono text-[var(--vxl-text-primary)] shrink-0 cursor-pointer"
                >
                  ÷2
                </button>
                <button
                  type="button"
                  disabled={selectedShapeIds.length === 0}
                  onClick={() => handleScaleSelectedUniform(2)}
                  className="h-8 px-2.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] disabled:opacity-35 text-xs font-mono text-[var(--vxl-text-primary)] shrink-0 cursor-pointer"
                >
                  ×2
                </button>
                <button
                  type="button"
                  onClick={handleQuickAddCube}
                  className="h-8 px-2.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-secondary)] flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Cube
                </button>
                <button
                  type="button"
                  onClick={() => viewportRef.current?.frameBounds(selectedShapeIds.length > 0)}
                  className="h-8 px-2.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-secondary)] flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Focus className="w-3.5 h-3.5" />
                  Frame
                </button>
              </>
            ) : isBrushTool ? (
              <>
                {/* Active Color Swatch Button */}
                <button
                  type="button"
                  onClick={() => setMobileSheet('palette')}
                  className="h-8 px-2 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span
                    className="w-4 h-4 rounded-sm border border-white/30 shrink-0"
                    style={{ backgroundColor: activeColor }}
                  />
                  <span className="text-[11px] text-[var(--vxl-text-primary)]">Color</span>
                </button>

                {/* Touch-Friendly Size Stepper */}
                {activeTool !== 'bucket' && activeTool !== 'extrude' && activeTool !== 'box_drag' && (
                  <div className="flex items-center gap-0.5 bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] rounded-md p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setBrush((b) => ({ ...b, size: Math.max(1, b.size - 1) }))}
                      className="w-7 h-7 rounded flex items-center justify-center text-[var(--vxl-text-secondary)] active:bg-[var(--vxl-hover-overlay-strong)] cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-1.5 text-[11px] font-mono text-[var(--vxl-text-primary)] whitespace-nowrap">
                      Sz {brush.size}
                    </span>
                    <button
                      type="button"
                      onClick={() => setBrush((b) => ({ ...b, size: b.size + 1 }))}
                      className="w-7 h-7 rounded flex items-center justify-center text-[var(--vxl-text-secondary)] active:bg-[var(--vxl-hover-overlay-strong)] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Noise / Spray Auto vs Custom Mix Toggle */}
                {(activeTool === 'noise_paint' || activeTool === 'spray') && (
                  <div className="flex items-center gap-0.5 p-0.5 bg-[var(--vxl-bg-control)] rounded-md border border-[var(--vxl-border)] shrink-0">
                    <button
                      type="button"
                      onClick={() => setBrush((b) => ({ ...b, colorMode: 'auto' }))}
                      className={`h-7 px-2 rounded text-[11px] font-medium cursor-pointer ${
                        brush.colorMode === 'auto' ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]' : 'text-[var(--vxl-text-muted)]'
                      }`}
                    >
                      Auto
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBrush((b) => ({
                          ...b,
                          colorMode: 'custom',
                          brushColors: b.brushColors.length > 0 ? b.brushColors : [activeColor],
                        }));
                        setMobileSheet('palette');
                      }}
                      className={`h-7 px-2 rounded text-[11px] font-medium cursor-pointer ${
                        brush.colorMode === 'custom' ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]' : 'text-[var(--vxl-text-muted)]'
                      }`}
                    >
                      Mix{brush.brushColors.length > 0 ? ` (${brush.brushColors.length})` : ''}
                    </button>
                  </div>
                )}

                {/* Shade Lighten / Darken */}
                {activeTool === 'shade' && (
                  <div className="flex items-center gap-0.5 p-0.5 bg-[var(--vxl-bg-control)] rounded-md border border-[var(--vxl-border)] shrink-0">
                    <button
                      type="button"
                      onClick={() => setBrush((b) => ({ ...b, shadeMode: 'lighten' }))}
                      className={`h-7 px-2 rounded text-[11px] cursor-pointer ${
                        brush.shadeMode === 'lighten' ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]' : 'text-[var(--vxl-text-muted)]'
                      }`}
                    >
                      Lighten
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrush((b) => ({ ...b, shadeMode: 'darken' }))}
                      className={`h-7 px-2 rounded text-[11px] cursor-pointer ${
                        brush.shadeMode === 'darken' ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]' : 'text-[var(--vxl-text-muted)]'
                      }`}
                    >
                      Darken
                    </button>
                  </div>
                )}

                {/* 1-Click Fill Shape */}
                {(activeTool === 'paint' ||
                  activeTool === 'noise_paint' ||
                  activeTool === 'spray' ||
                  activeTool === 'shade') && (
                  <button
                    type="button"
                    disabled={selectedShapeIds.length === 0}
                    onClick={handleQuickFillShapeWithBrush}
                    className="h-8 px-2.5 rounded-md bg-[var(--vxl-accent)] disabled:opacity-35 text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <Paintbrush className="w-3.5 h-3.5" />
                    Fill Shape
                  </button>
                )}

                {/* Mirror X/Y/Z */}
                {activeTool !== 'bucket' && activeTool !== 'extrude' && activeTool !== 'box_drag' && (
                  <div className="flex items-center gap-1 shrink-0">
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <button
                        key={axis}
                        type="button"
                        onClick={() =>
                          setBrush((b) => ({
                            ...b,
                            symmetry: { ...b.symmetry, [axis]: !b.symmetry[axis] },
                          }))
                        }
                        className={`w-7 h-7 rounded text-[11px] font-mono uppercase cursor-pointer ${
                          brush.symmetry[axis]
                            ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                            : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)] border border-[var(--vxl-border)]'
                        }`}
                      >
                        {axis}
                      </button>
                    ))}
                    <select
                      title="Radial rotational symmetry"
                      value={brush.radialSymmetry ?? 1}
                      onChange={(e) =>
                        setBrush((b) => ({ ...b, radialSymmetry: Number(e.target.value) }))
                      }
                      className="h-7 px-1 rounded text-[11px] font-mono bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] border border-[var(--vxl-border)] cursor-pointer"
                    >
                      <option value={1}>1×</option>
                      <option value={2}>2×</option>
                      <option value={3}>3×</option>
                      <option value={4}>4×</option>
                      <option value={6}>6×</option>
                      <option value={8}>8×</option>
                    </select>
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs text-[var(--vxl-text-muted)] whitespace-nowrap">
                <span
                  className="w-4 h-4 rounded-sm border border-[var(--vxl-border-strong)] shrink-0"
                  style={{ backgroundColor: activeColor }}
                />
                <span>Tap any voxel to sample its color</span>
              </div>
            )}
          </div>

          {/* Row 2: Primary 4-Tab Thumb Navigation */}
          <div className="grid grid-cols-4 h-14 px-1">
            <button
              type="button"
              onClick={() => setMobileSheet((s) => (s === 'tools' ? null : 'tools'))}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors cursor-pointer ${
                mobileSheet === 'tools' ? 'text-[var(--vxl-accent-soft)]' : 'text-[var(--vxl-text-secondary)]'
              }`}
            >
              <ActiveToolIcon className="w-5 h-5" />
              <span className="text-[11px] font-medium truncate max-w-[78px]">
                {activeToolMeta.label.split(' ')[0]}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileSheet((s) => (s === 'shapes' ? null : 'shapes'))}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors cursor-pointer ${
                mobileSheet === 'shapes' ? 'text-[var(--vxl-accent-soft)]' : 'text-[var(--vxl-text-secondary)]'
              }`}
            >
              <Layers className="w-5 h-5" />
              <span className="text-[11px] font-medium">Shapes ({model.shapes.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileSheet((s) => (s === 'palette' ? null : 'palette'))}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors cursor-pointer ${
                mobileSheet === 'palette' ? 'text-[var(--vxl-accent-soft)]' : 'text-[var(--vxl-text-secondary)]'
              }`}
            >
              <span className="relative flex items-center justify-center">
                <Palette className="w-5 h-5" />
                <span
                  className="w-2.5 h-2.5 rounded-sm border border-[var(--vxl-border-strong)] absolute -right-1.5 -bottom-0.5"
                  style={{ backgroundColor: activeColor }}
                />
              </span>
              <span className="text-[11px] font-medium">Palette</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileSheet((s) => (s === 'view' ? null : 'view'))}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors cursor-pointer ${
                mobileSheet === 'view' ? 'text-[var(--vxl-accent-soft)]' : 'text-[var(--vxl-text-secondary)]'
              }`}
            >
              <Eye className="w-5 h-5" />
              <span className="text-[11px] font-medium">View</span>
            </button>
          </div>
        </footer>
      )}

      {/* ============================================================
          Modals (Shape Generator & Model Library / Import / Export)
          ============================================================ */}
      <ShapeCreatorModal
        isOpen={shapeModalOpen}
        activeColor={activeColor}
        palette={model.palette}
        hasSelectedShape={selectedShapeIds.length > 0}
        previewTheme={{
          bg: theme.overrideViewport ? theme.viewportBg : theme.bgBase,
          gridMajor: theme.gridMajor,
          gridMinor: theme.gridMinor,
          isLight: theme.isLight,
        }}
        onClose={() => setShapeModalOpen(false)}
        onCreateShape={handleCreateShape}
      />

      {modifiersModalOpen && (
      <ProceduralModifiersModal
        isOpen={modifiersModalOpen}
        shape={primarySelectedShape || null}
        selectedShapes={model.shapes.filter((s) => selectedShapeIds.includes(s.id))}
        allShapes={model.shapes}
        previewTheme={{
          bg: theme.overrideViewport ? theme.viewportBg : theme.bgBase,
          gridMajor: theme.gridMajor,
          gridMinor: theme.gridMinor,
          isLight: theme.isLight,
        }}
        onClose={() => setModifiersModalOpen(false)}
        onApplyVoxels={(shapeId, newVoxels, mode, label) => {
          const bounds = getShapeBounds(newVoxels);
          if (mode === 'replace') {
            commitShapes((prev) =>
              prev.map((s) =>
                s.id === shapeId && !s.locked
                  ? {
                      ...s,
                      voxels: newVoxels,
                      pivot: integerPivotForBounds(bounds, 'bottom'),
                      generator: undefined,
                      generatorPainted: false,
                    }
                  : s
              )
            );
            showToast(`Applied ${label}`);
          } else {
            const orig = model.shapes.find((s) => s.id === shapeId);
            if (!orig) return;
            const copy: VoxelShape = {
              ...orig,
              id: generateId('shape'),
              name: `${orig.name} (${label})`,
              position: [
                orig.position[0] + Math.max(2, bounds.size[0] + 2),
                orig.position[1],
                orig.position[2],
              ],
              pivot: integerPivotForBounds(bounds, 'bottom'),
              voxels: newVoxels,
              generator: undefined,
              generatorPainted: false,
            };
            commitShapes((prev) => [...prev, copy]);
            setSelectedShapeIds([copy.id]);
            showToast(`Created modified copy "${copy.name}"`);
          }
        }}
        onApplyPerShapeVoxels={(updates, _mode, label) => {
          if (updates.length === 0) {
            showToast('All selected shapes are locked');
            return;
          }
          const byId = new Map(updates.map((u) => [u.shapeId, u.newVoxels]));
          commitShapes((prev) =>
            prev.map((s) => {
              const nextVox = byId.get(s.id);
              if (!nextVox || s.locked) return s;
              const bounds = getShapeBounds(nextVox);
              return {
                ...s,
                voxels: nextVox,
                pivot: integerPivotForBounds(bounds, 'bottom'),
                generator: undefined,
                generatorPainted: false,
              };
            })
          );
          showToast(`Applied ${label} to ${updates.length} shapes`);
        }}
        onApplyMultiVoxels={(sourceShapes, combinedBase, newVoxels, mode, mergeIntoOne, label) => {
          const worldOx = Math.round(combinedBase.position[0] - combinedBase.pivot[0]);
          const worldOy = Math.round(combinedBase.position[1] - combinedBase.pivot[1]);
          const worldOz = Math.round(combinedBase.position[2] - combinedBase.pivot[2]);
          const rawBounds = getShapeBounds(newVoxels);
          const minX = rawBounds.min[0];
          const minY = rawBounds.min[1];
          const minZ = rawBounds.min[2];

          const buildRecenteredCombined = (name: string, offsetX = 0): VoxelShape => {
            const recentered: Record<string, string> = {};
            const xyz: [number, number, number] = [0, 0, 0];
            for (const k in newVoxels) {
              parseVoxelKeyInto(k, xyz);
              recentered[`${xyz[0] - minX},${xyz[1] - minY},${xyz[2] - minZ}`] = newVoxels[k];
            }
            const nextBounds = getShapeBounds(recentered);
            const pivot = integerPivotForBounds(nextBounds, 'bottom');
            return {
              id: generateId('shape'),
              name,
              visible: true,
              locked: false,
              position: [
                worldOx + minX + pivot[0] + offsetX,
                worldOy + minY + pivot[1],
                worldOz + minZ + pivot[2],
              ],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
              pivot,
              finish: sourceShapes[0]?.finish ?? 'matte',
              voxels: recentered,
              generator: undefined,
              generatorPainted: false,
            };
          };

          if (mode === 'duplicate') {
            const copy = buildRecenteredCombined(
              `Combined (${label})`,
              Math.max(4, rawBounds.size[0] + 4)
            );
            commitShapes((prev) => [...prev, copy]);
            setSelectedShapeIds([copy.id]);
            showToast(`Created combined copy with ${label}`);
            return;
          }

          if (mergeIntoOne) {
            const unlockedIds = new Set(sourceShapes.filter((s) => !s.locked).map((s) => s.id));
            if (unlockedIds.size === 0) {
              showToast('All selected shapes are locked');
              return;
            }
            const merged = buildRecenteredCombined(
              sourceShapes.length === model.shapes.length
                ? `Model (${label})`
                : `${sourceShapes.length} Shapes (${label})`
            );
            commitShapes((prev) => [...prev.filter((s) => !unlockedIds.has(s.id)), merged]);
            setSelectedShapeIds([merged.id]);
            showToast(`Applied ${label} as 1 combined shape`);
            return;
          }

          // Split modified world-space voxels back to their owning source shapes
          const unlocked = sourceShapes.filter((s) => !s.locked);
          if (unlocked.length === 0) {
            showToast('All selected shapes are locked');
            return;
          }
          const origOwner = new Map<string, string>();
          const xyz: [number, number, number] = [0, 0, 0];
          const shapeMeta = unlocked.map((s) => {
            const ox = Math.round(s.position[0] - s.pivot[0]);
            const oy = Math.round(s.position[1] - s.pivot[1]);
            const oz = Math.round(s.position[2] - s.pivot[2]);
            const b = getShapeBounds(s.voxels);
            const vox = s.voxels;
            for (const k in vox) {
              parseVoxelKeyInto(k, xyz);
              origOwner.set(`${xyz[0] + ox},${xyz[1] + oy},${xyz[2] + oz}`, s.id);
            }
            return {
              id: s.id,
              ox,
              oy,
              oz,
              minX: b.min[0] + ox,
              maxX: b.max[0] + ox,
              minY: b.min[1] + oy,
              maxY: b.max[1] + oy,
              minZ: b.min[2] + oz,
              maxZ: b.max[2] + oz,
              cx: b.center[0] + ox,
              cy: b.center[1] + oy,
              cz: b.center[2] + oz,
              nextVoxels: {} as Record<string, string>,
            };
          });
          const metaById = new Map(shapeMeta.map((m) => [m.id, m]));

          for (const k in newVoxels) {
            parseVoxelKeyInto(k, xyz);
            const wx = xyz[0] + worldOx;
            const wy = xyz[1] + worldOy;
            const wz = xyz[2] + worldOz;
            const color = newVoxels[k];
            const exactId = origOwner.get(`${wx},${wy},${wz}`);
            let target = exactId ? metaById.get(exactId) : undefined;
            if (!target) {
              let bestDist = Infinity;
              let bestCenter = Infinity;
              for (const m of shapeMeta) {
                const dx = wx < m.minX ? m.minX - wx : wx > m.maxX ? wx - m.maxX : 0;
                const dy = wy < m.minY ? m.minY - wy : wy > m.maxY ? wy - m.maxY : 0;
                const dz = wz < m.minZ ? m.minZ - wz : wz > m.maxZ ? wz - m.maxZ : 0;
                const d2 = dx * dx + dy * dy + dz * dz;
                const cd2 =
                  (wx - m.cx) * (wx - m.cx) +
                  (wy - m.cy) * (wy - m.cy) +
                  (wz - m.cz) * (wz - m.cz);
                if (d2 < bestDist || (d2 === bestDist && cd2 < bestCenter)) {
                  bestDist = d2;
                  bestCenter = cd2;
                  target = m;
                }
              }
            }
            if (target) {
              target.nextVoxels[voxelKey(wx - target.ox, wy - target.oy, wz - target.oz)] = color;
            }
          }

          const unlockedIds = new Set(unlocked.map((s) => s.id));
          const commonGroupId = unlocked[0]?.groupId;
          const allInSameExistingGroup =
            Boolean(commonGroupId) &&
            unlocked.every((s) => s.groupId === commonGroupId) &&
            (model.groups || []).some((g) => g.id === commonGroupId);
          const groupIdToUse = allInSameExistingGroup ? commonGroupId! : generateId('grp');
          const createdGroup: ShapeGroup | null = allInSameExistingGroup
            ? null
            : {
                id: groupIdToUse,
                name: `${unlocked.length} Shapes (${label})`,
                parentId:
                  commonGroupId && unlocked.every((s) => s.groupId === commonGroupId)
                    ? commonGroupId
                    : undefined,
                visible: true,
                locked: false,
                collapsed: false,
                tags: ['modifier_group'],
              };

          setModel((curr) => {
            const nextShapes = curr.shapes.map((s) => {
              const m = metaById.get(s.id);
              if (!m) return s;
              return {
                ...s,
                groupId: unlockedIds.has(s.id) ? groupIdToUse : s.groupId,
                voxels: m.nextVoxels,
                generator: undefined,
                generatorPainted: false,
              };
            });
            setHistory((h) => ({
              past: [...h.past.slice(-14), curr.shapes],
              future: [],
            }));
            return {
              ...curr,
              groups: createdGroup ? [...(curr.groups || []), createdGroup] : curr.groups,
              shapes: nextShapes,
              updatedAt: Date.now(),
            };
          });
          setSelectedGroupId(groupIdToUse);
          setSelectedShapeIds(unlocked.map((s) => s.id));
          showToast(
            createdGroup
              ? `Applied ${label} — grouped ${unlocked.length} shapes into "${createdGroup.name}"`
              : `Applied ${label} to group (${unlocked.length} shapes)`
          );
        }}
        onApplyArrayShapes={(baseShapeId, clonedShapes, label, removeShapeIds) => {
          const removeSet = new Set(
            removeShapeIds && removeShapeIds.length > 0 ? removeShapeIds : [baseShapeId]
          );
          const baseShape = model.shapes.find((s) => s.id === baseShapeId);
          const arrayGroup: ShapeGroup = {
            id: generateId('grp'),
            name: label,
            parentId: baseShape?.groupId,
            visible: true,
            locked: false,
            collapsed: false,
            tags: ['array_group'],
          };
          const groupedClones = clonedShapes.map((s) => ({
            ...s,
            groupId: arrayGroup.id,
          }));
          setModel((curr) => {
            const others = curr.shapes.filter((s) => !removeSet.has(s.id));
            setHistory((h) => ({
              past: [...h.past.slice(-14), curr.shapes],
              future: [],
            }));
            return {
              ...curr,
              groups: [...(curr.groups || []), arrayGroup],
              shapes: [...others, ...groupedClones],
              updatedAt: Date.now(),
            };
          });
          setSelectedGroupId(arrayGroup.id);
          setSelectedShapeIds(groupedClones.map((s) => s.id));
          showToast(`Generated group "${arrayGroup.name}"`);
        }}
        onApplySplitShapes={(removeShapeIds, pieceShapes, groupName, mode, label) => {
          if (pieceShapes.length === 0) {
            showToast('No unlocked shapes or voxels to split');
            return;
          }
          const removeSet = new Set(removeShapeIds);
          const sourceShapes = model.shapes.filter((s) => removeSet.has(s.id));
          const commonGroupId = sourceShapes[0]?.groupId;
          const parentId =
            commonGroupId &&
            sourceShapes.every((s) => s.groupId === commonGroupId) &&
            (model.groups || []).some((g) => g.id === commonGroupId)
              ? commonGroupId
              : undefined;
          const splitGroup: ShapeGroup = {
            id: generateId('grp'),
            name: groupName,
            parentId,
            visible: true,
            locked: false,
            collapsed: false,
            tags: ['modifier_group'],
          };
          const groupedPieces = pieceShapes.map((s) => ({
            ...s,
            groupId: splitGroup.id,
          }));
          setModel((curr) => {
            const nextShapes =
              mode === 'replace'
                ? [
                    ...curr.shapes.filter((s) => !removeSet.has(s.id) || s.locked),
                    ...groupedPieces,
                  ]
                : [...curr.shapes, ...groupedPieces];
            setHistory((h) => ({
              past: [...h.past.slice(-14), curr.shapes],
              future: [],
            }));
            return {
              ...curr,
              groups: [...(curr.groups || []), splitGroup],
              shapes: nextShapes,
              updatedAt: Date.now(),
            };
          });
          setSelectedGroupId(splitGroup.id);
          setSelectedShapeIds(groupedPieces.map((s) => s.id));
          showToast(
            mode === 'duplicate'
              ? `Duplicated ${label} into ${groupedPieces.length} shapes in "${splitGroup.name}"`
              : `Split ${label} into ${groupedPieces.length} shapes in "${splitGroup.name}"`
          );
        }}
        onAddToStack={(shapeId, type, label, options) => {
          commitShapes((prev) =>
            prev.map((s) => {
              if (s.id !== shapeId || s.locked) return s;
              const baseVoxels = s.baseVoxels ?? { ...s.voxels };
              const nextStack = [
                ...(s.modifierStack ?? []),
                {
                  id: generateId('mod'),
                  type,
                  label,
                  enabled: true,
                  options,
                },
              ];
              return rebuildShapeFromStack({ ...s, baseVoxels }, nextStack);
            })
          , `Stack: ${label}`);
          showToast(`Added "${label}" to modifier stack`);
        }}
      />
      )}

      <ModelLibraryModal
        isOpen={libraryModalOpen}
        initialTab={libraryInitialTab}
        model={model}
        currentModelName={model.name}
        visibleShapeCount={visibleNonEmptyShapeCount}
        selectedShapeName={primarySelectedShape?.name || null}
        libraryModels={allLibraryModels}
        onClose={() => setLibraryModalOpen(false)}
        onSaveCurrentToLibrary={handleSaveCurrentToLibrary}
        onInsertModelIntoCurrent={handleInsertModelIntoCurrent}
        onOpenModelReplace={handleOpenModelReplace}
        onDeleteSavedModel={handleDeleteSavedModel}
        onImportFile={handleImportFile}
        onDownloadBlob={downloadBlob}
        onExportVxls={async (onProgress) => {
          const buf = await exportModelToVxlsAsync(model, { compress: true, onProgress });
          downloadBlob(
            new Blob([buf], { type: 'application/octet-stream' }),
            `${sanitizeVoxFilename(model.name, 'voxlshape_model')}.vxls`
          );
        }}
        onExportVox={() => {
          const buf = exportModelToMagicaVoxel(model);
          downloadBlob(
            new Blob([buf], { type: 'application/octet-stream' }),
            `${sanitizeVoxFilename(model.name, 'voxlshape_model')}.vox`
          );
        }}
        onExportSeparateVoxZip={handleExportSeparateVoxZip}
        onExportSelectedShapeVox={handleExportSelectedShapeVox}
        onExportObj={() => {
          const obj = exportModelToObj(model);
          downloadBlob(
            new Blob([obj], { type: 'text/plain' }),
            `${sanitizeVoxFilename(model.name, 'voxlshape_model')}.obj`
          );
        }}
        onExportGlb={handleExportGlb}
        onExportGltf={handleExportGltf}
        onExportStl={handleExportStl}
        onExportPng={handleExportPng}
        onExportTurntable={handleExportTurntable}
      />

      <ThemeStudioModal
        isOpen={themeModalOpen}
        theme={theme}
        onChangeTheme={setTheme}
        onExportThemeFile={(t) => {
          const slug = sanitizeVoxFilename(t.name, 'voxlshape_theme');
          downloadBlob(
            new Blob([JSON.stringify(t, null, 2)], { type: 'application/json' }),
            `${slug}.voxlshape-theme.json`
          );
          showToast(`Exported theme "${t.name}"`);
        }}
        onClose={() => setThemeModalOpen(false)}
      />

      <SettingsModal
        isOpen={settingsModalOpen}
        initialTab={settingsInitialTab}
        uiMode={uiMode}
        uiStyle={uiStyle}
        simpleConfig={simpleConfig}
        toolOptions={TOOL_ITEMS.map((t) => ({ id: t.id, label: t.label, group: t.group }))}
        theme={theme}
        mobileMode={mobileMode}
        toolsExpanded={toolsExpanded}
        autosaveEnabled={autosaveEnabled}
        autosaveTimestamp={autosaveTimestamp}
        viewportSettings={viewportSettings}
        renderStudio={renderStudio}
        onClose={() => setSettingsModalOpen(false)}
        onChangeUiMode={handleToggleUiMode}
        onChangeUiStyle={handleChangeUiStyle}
        onChangeSimpleConfig={(next) => {
          setSimpleConfig(next);
          if (simpleMode && !next.tools.includes(activeTool)) {
            setActiveTool('select');
          }
        }}
        onChangeTheme={setTheme}
        onOpenFullThemeStudio={() => setThemeModalOpen(true)}
        onOpenKeybinds={() => setCommandPaletteOpen(true)}
        onToggleMobileMode={handleToggleMobileMode}
        onChangeToolsExpanded={setToolsExpanded}
        onChangeAutosaveEnabled={setAutosaveEnabled}
        onClearAutosave={() => {
          localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
          void clearIndexedDbAutosave();
          setAutosaveTimestamp(null);
          showToast('Cleared binary & browser auto-save');
        }}
        onChangeViewportSettings={(patch) => setViewportSettings((prev) => ({ ...prev, ...patch }))}
        onChangeRenderStudio={(patch) => setRenderStudio((prev) => ({ ...prev, ...patch }))}
        onApplyShortcutPreset={(preset) => {
          if (preset === 'magicavoxel') {
            setKeybinds({
              ...DEFAULT_KEYBINDS,
              tool_select: 'v',
              tool_add: 't',
              tool_erase: 'x',
              tool_paint: 'p',
              tool_bucket: 'g',
              tool_extrude: 'f',
              tool_box_drag: 'b',
              tool_eyedropper: 'i',
              frame_view: 'z',
            });
            showToast('Applied MagicaVoxel shortcut preset');
          } else {
            setKeybinds({ ...DEFAULT_KEYBINDS });
            showToast('Reset to default shortcuts');
          }
        }}
      />

      <SliceBlueprintsModal
        isOpen={sliceBlueprintsOpen}
        slice={slice}
        blueprints={blueprints}
        onClose={() => setSliceBlueprintsOpen(false)}
        onChangeSlice={setSlice}
        onAddBlueprint={(bp) => {
          setBlueprints((prev) => [...prev, bp]);
          showToast(`Added blueprint "${bp.name}"`);
        }}
        onUpdateBlueprint={(id, patch) =>
          setBlueprints((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)))
        }
        onDeleteBlueprint={(id) => setBlueprints((prev) => prev.filter((b) => b.id !== id))}
      />

      <CommandPaletteModal
        isOpen={commandPaletteOpen}
        commands={commandItems}
        keybinds={keybinds}
        onChangeKeybind={(action, key) =>
          setKeybinds((prev) => ({ ...prev, [action]: key.toLowerCase() }))
        }
        onResetKeybinds={() => {
          setKeybinds({ ...DEFAULT_KEYBINDS });
          showToast('Reset keybinds to defaults');
        }}
        onClose={() => setCommandPaletteOpen(false)}
      />

      <SlicePainterModal
        isOpen={slicePainterOpen}
        shape={primarySelectedShape || null}
        activeColor={activeColor}
        initialAxis={slice.axis}
        initialLayer={Math.round(slice.position)}
        onPickColor={(hex) => {
          setActiveColor(hex);
          showToast(`Sampled ${hex.toUpperCase()}`);
        }}
        onClose={() => setSlicePainterOpen(false)}
        onApplyLayerVoxels={(shapeId, nextVoxels, label) => {
          handleUpdateShapeVoxels(shapeId, nextVoxels, true, { generator: null });
          showToast(`Applied ${label}`);
        }}
      />

      <ImportExportStudioModal
        isOpen={importExportOpen}
        initialTab={importExportInitialTab}
        model={model}
        activeColor={activeColor}
        onClose={() => setImportExportOpen(false)}
        onImportVxlsModel={(parsed, mode) => {
          if (mode === 'insert') {
            handleInsertModelIntoCurrent(parsed, true);
          } else {
            handleOpenModelReplace(parsed);
          }
        }}
        onInsertVoxelsAsShape={(name, voxels) => {
          const b = getShapeBounds(voxels);
          const pivot = integerPivotForBounds(b, 'bottom');
          const created: VoxelShape = {
            id: generateId('shape'),
            name,
            visible: true,
            locked: false,
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            pivot,
            finish: 'matte',
            voxels,
          };
          commitShapes((prev) => [...prev, created], `Import ${name}`);
          setSelectedShapeIds([created.id]);
        }}
        onExportSpriteSheet={async (dirs, ortho) => {
          const url = viewportRef.current?.captureSpriteSheet(dirs, ortho);
          if (!url) {
            showToast('Could not render sprite sheet');
            return;
          }
          const a = document.createElement('a');
          a.href = url;
          a.download = `${sanitizeVoxFilename(model.name, 'model')}_${dirs}dir_sheet.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          showToast(`Exported ${dirs}-direction sprite sheet`);
        }}
        onNotify={showToast}
      />

      <PaletteAuditModal
        isOpen={paletteAuditOpen}
        palette={model.palette}
        shapes={model.shapes}
        selectedShapeIds={selectedShapeIds}
        activeColor={activeColor}
        onClose={() => setPaletteAuditOpen(false)}
        onUpdatePalette={(next) => setModel((curr) => ({ ...curr, palette: next, updatedAt: Date.now() }))}
        onReplaceColor={(fromHex, toHex, tolerance, scope) => {
          const selSet = new Set(selectedShapeIds);
          let totalChanged = 0;
          commitShapes((prev) =>
            prev.map((s) => {
              if (scope === 'selected' && !selSet.has(s.id)) return s;
              const { next, changedCount } = replaceColorInVoxels(s.voxels, fromHex, toHex, tolerance);
              totalChanged += changedCount;
              return changedCount > 0 ? { ...s, voxels: next } : s;
            })
          , 'Replace Color');
          showToast(`Replaced ${totalChanged.toLocaleString()} voxel${totalChanged === 1 ? '' : 's'}`);
        }}
        onSnapToPalette={(scope) => {
          const selSet = new Set(selectedShapeIds);
          commitShapes((prev) =>
            prev.map((s) => {
              if (scope === 'selected' && !selSet.has(s.id)) return s;
              return { ...s, voxels: snapVoxelsToPalette(s.voxels, paletteHexes) };
            })
          , 'Snap to Palette');
          showToast('Snapped colors to active palette');
        }}
        onNotify={showToast}
      />

      <StudioSideToolsModal
        isOpen={studioToolsOpen}
        initialTab={studioToolsTab}
        renderSettings={renderStudio}
        bookmarks={bookmarks}
        historyMetas={historyMetas}
        historyIndex={Math.max(0, Math.min(historyMetas.length - 1, history.past.length))}
        stamps={stamps}
        activeStampId={activeStampId}
        selectedShape={primarySelectedShape || null}
        autosaveTimestamp={autosaveTimestamp}
        onClose={() => setStudioToolsOpen(false)}
        onChangeRenderSettings={(patch) => setRenderStudio((prev) => ({ ...prev, ...patch }))}
        onExportHighResPng={(scale) => {
          const url = viewportRef.current?.captureHighRes(scale);
          if (!url) {
            showToast('High-res render unavailable');
            return;
          }
          const a = document.createElement('a');
          a.href = url;
          a.download = `${sanitizeVoxFilename(model.name, 'model')}_${scale}x.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          showToast(`Exported ${scale}× PNG render`);
        }}
        onExportSoftGiPng={async (samples = 16) => {
          showToast(`Rendering ${samples}× soft-shadow GI photo…`);
          const url = await viewportRef.current?.captureSoftGiPhoto(samples);
          if (!url) {
            showToast('Soft-GI render unavailable');
            return;
          }
          const a = document.createElement('a');
          a.href = url;
          a.download = `${sanitizeVoxFilename(model.name, 'model')}_softgi.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          showToast(`Exported ${samples}× Soft-GI photo render`);
        }}
        onAddBookmark={(name) => {
          const cam = viewportRef.current?.getCameraState();
          if (!cam) return;
          const bm: CameraBookmark = { id: generateId('cam'), name, ...cam };
          setBookmarks((prev) => [...prev, bm]);
          showToast(`Saved camera "${name}"`);
        }}
        onJumpBookmark={(bm) => {
          setViewportSettings((vs) => ({ ...vs, orthoCamera: bm.ortho }));
          viewportRef.current?.setCameraState(bm.position, bm.target);
          showToast(`Jumped to "${bm.name}"`);
        }}
        onDeleteBookmark={(id) => setBookmarks((prev) => prev.filter((b) => b.id !== id))}
        onJumpHistory={(idx) => {
          const snapshot = history.past[idx];
          if (!snapshot || isDeltaEntry(snapshot)) {
            showToast('Use Undo/Redo to step through brush delta edits');
            return;
          }
          setModel((curr) => ({ ...curr, shapes: snapshot, updatedAt: Date.now() }));
          showToast(`Jumped to step ${idx + 1}`);
        }}
        onClearAutosave={() => {
          localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
          setAutosaveTimestamp(null);
          showToast('Cleared browser auto-save');
        }}
        onSaveSelectedAsStamp={(name) => {
          if (!primarySelectedShape) return;
          const b = getShapeBounds(primarySelectedShape.voxels);
          const stamp: StampAsset = {
            id: generateId('stamp'),
            name,
            voxels: { ...primarySelectedShape.voxels },
            size: b.size,
            voxelCount: b.count,
            createdAt: Date.now(),
          };
          setStamps((prev) => [...prev, stamp]);
          setActiveStampId(stamp.id);
          showToast(`Saved stamp "${name}"`);
        }}
        onSelectStamp={(id) => {
          setActiveStampId(id);
          setActiveTool('stamp');
          showToast('Stamp brush active — click a surface to place');
        }}
        onDeleteStamp={(id) => {
          setStamps((prev) => prev.filter((s) => s.id !== id));
          if (activeStampId === id) setActiveStampId(null);
        }}
        onToggleModifier={(entryId) => {
          if (!primarySelectedShape?.modifierStack) return;
          const nextStack = primarySelectedShape.modifierStack.map((m) =>
            m.id === entryId ? { ...m, enabled: !m.enabled } : m
          );
          commitShapes((prev) =>
            prev.map((s) => (s.id === primarySelectedShape.id ? rebuildShapeFromStack(s, nextStack) : s))
          , 'Toggle Modifier');
        }}
        onMoveModifier={(entryId, dir) => {
          if (!primarySelectedShape?.modifierStack) return;
          const arr = [...primarySelectedShape.modifierStack];
          const idx = arr.findIndex((m) => m.id === entryId);
          const targetIdx = idx + dir;
          if (idx < 0 || targetIdx < 0 || targetIdx >= arr.length) return;
          const [moved] = arr.splice(idx, 1);
          arr.splice(targetIdx, 0, moved);
          commitShapes((prev) =>
            prev.map((s) => (s.id === primarySelectedShape.id ? rebuildShapeFromStack(s, arr) : s))
          , 'Reorder Modifier');
        }}
        onRemoveModifier={(entryId) => {
          if (!primarySelectedShape?.modifierStack) return;
          const nextStack = primarySelectedShape.modifierStack.filter((m) => m.id !== entryId);
          commitShapes((prev) =>
            prev.map((s) => (s.id === primarySelectedShape.id ? rebuildShapeFromStack(s, nextStack) : s))
          , 'Remove Modifier');
        }}
        onFlattenModifiers={() => {
          if (!primarySelectedShape) return;
          commitShapes((prev) =>
            prev.map((s) =>
              s.id === primarySelectedShape.id
                ? { ...s, modifierStack: undefined, baseVoxels: undefined }
                : s
            )
          , 'Flatten Stack');
          showToast('Baked modifier stack');
        }}
        onMakeLinkedInstance={() => {
          if (!primarySelectedShape) return;
          const srcId = primarySelectedShape.instanceOfId || primarySelectedShape.id;
          const b = getShapeBounds(primarySelectedShape.voxels);
          const copy: VoxelShape = {
            ...primarySelectedShape,
            id: generateId('shape'),
            name: `${primarySelectedShape.name} (Instance)`,
            position: [
              primarySelectedShape.position[0] + Math.max(3, b.size[0] + 2),
              primarySelectedShape.position[1],
              primarySelectedShape.position[2],
            ],
            instanceOfId: srcId,
            voxels: { ...primarySelectedShape.voxels },
          };
          commitShapes((prev) => [...prev, copy], 'Linked Instance');
          setSelectedShapeIds([copy.id]);
          showToast('Created linked instance — edits stay synced');
        }}
        onUnlinkInstance={() => {
          if (!primarySelectedShape) return;
          commitShapes((prev) =>
            prev.map((s) =>
              s.id === primarySelectedShape.id ? { ...s, instanceOfId: undefined } : s
            )
          , 'Unlink Instance');
          showToast('Unlinked shape from instance family');
        }}
      />

      <ShaderConsoleModal
        isOpen={shaderConsoleOpen}
        selectedShape={primarySelectedShape || null}
        selectedCount={selectedShapeIds.length}
        subSelectionKeys={
          subSelection && primarySelectedShape && subSelection.shapeId === primarySelectedShape.id
            ? subSelection.keys
            : undefined
        }
        onClose={() => setShaderConsoleOpen(false)}
        onApplyResult={(shapeId, nextVoxels, nextVoxelMaterials, label) => {
          handleUpdateShapeVoxels(shapeId, nextVoxels, true, {
            generator: null,
            nextVoxelMaterials,
          });
          showToast(`Applied ${label}`);
        }}
      />
    </div>
  );
}
