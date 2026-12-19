import { ToolMode } from './voxel';

export interface SimpleModeConfig {
  /** Which ToolMode IDs remain visible in Simple mode */
  tools: ToolMode[];
  /** Top bar buttons */
  showCubeButton: boolean;
  showModifiersButton: boolean;
  showSlicePainterButton: boolean;
  showVoxelizeButton: boolean;
  showAuditButton: boolean;
  showStudioButton: boolean;
  showSliceButton: boolean;
  showCommandPaletteButton: boolean;
  /** Panel & dock sections */
  showShapesBulkActions: boolean;
  showAdvancedTransform: boolean;
  showPaintEntireShape: boolean;
  showPaletteGenerator: boolean;
  showBrushTipAndMirror: boolean;
  showLightingAndDisplay: boolean;
}

export const SIMPLE_MODE_STORAGE_KEY = 'voxlshape_simple_config_v1';

export const DEFAULT_SIMPLE_MODE_CONFIG: SimpleModeConfig = {
  tools: ['select', 'add', 'erase', 'paint', 'bucket', 'eyedropper'],
  showCubeButton: false,
  showModifiersButton: false,
  showSlicePainterButton: false,
  showVoxelizeButton: false,
  showAuditButton: false,
  showStudioButton: false,
  showSliceButton: false,
  showCommandPaletteButton: false,
  showShapesBulkActions: false,
  showAdvancedTransform: false,
  showPaintEntireShape: false,
  showPaletteGenerator: false,
  showBrushTipAndMirror: false,
  showLightingAndDisplay: false,
};

export function loadSimpleModeConfig(): SimpleModeConfig {
  try {
    const raw = localStorage.getItem(SIMPLE_MODE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SIMPLE_MODE_CONFIG, tools: [...DEFAULT_SIMPLE_MODE_CONFIG.tools] };
    const parsed = JSON.parse(raw) as Partial<SimpleModeConfig>;
    const validTools = Array.isArray(parsed.tools)
      ? (parsed.tools.filter((t): t is ToolMode => typeof t === 'string') as ToolMode[])
      : [...DEFAULT_SIMPLE_MODE_CONFIG.tools];
    return {
      ...DEFAULT_SIMPLE_MODE_CONFIG,
      ...parsed,
      // Always keep at least Select & Move available so users cannot lock themselves out
      tools: validTools.includes('select') ? validTools : ['select', ...validTools],
    };
  } catch {
    return { ...DEFAULT_SIMPLE_MODE_CONFIG, tools: [...DEFAULT_SIMPLE_MODE_CONFIG.tools] };
  }
}
