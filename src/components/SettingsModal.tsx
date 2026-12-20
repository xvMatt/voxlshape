import React, { useState } from 'react';
import { CustomColorInput } from './CustomColorInput';
import {
  X,
  Settings,
  Palette,
  Sliders,
  RotateCcw,
  Dices,
  Command,
  Smartphone,
  Monitor,
  Trash2,
  Check,
  ExternalLink,
} from 'lucide-react';
import { StudioTheme } from '../types/theme';
import { LightingPreset, RenderStudioSettings, ToolMode, ViewportSettings } from '../types/voxel';
import { DEFAULT_SIMPLE_MODE_CONFIG, SimpleModeConfig } from '../types/settings';
import { DEFAULT_THEME, generateRandomTheme, THEME_PRESETS } from '../engine/themeEngine';

export type SettingsTab = 'general' | 'appearance' | 'simple';

interface ToolOption {
  id: ToolMode;
  label: string;
  group: 'transform' | 'sculpt' | 'paint';
}

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: SettingsTab;
  uiMode: 'simple' | 'advanced';
  uiStyle: 'studio' | 'canvas';
  simpleConfig: SimpleModeConfig;
  toolOptions: ToolOption[];
  theme: StudioTheme;
  mobileMode: boolean;
  toolsExpanded: boolean;
  autosaveEnabled: boolean;
  autosaveTimestamp: number | null;
  viewportSettings: ViewportSettings;
  renderStudio: RenderStudioSettings;
  onClose: () => void;
  onChangeUiMode: (mode: 'simple' | 'advanced') => void;
  onChangeUiStyle: (style: 'studio' | 'canvas') => void;
  onChangeSimpleConfig: (next: SimpleModeConfig) => void;
  onChangeTheme: (next: StudioTheme) => void;
  onOpenFullThemeStudio: () => void;
  onOpenKeybinds: () => void;
  onToggleMobileMode: () => void;
  onChangeToolsExpanded: (expanded: boolean) => void;
  onChangeAutosaveEnabled: (enabled: boolean) => void;
  onClearAutosave: () => void;
  onChangeViewportSettings: (patch: Partial<ViewportSettings>) => void;
  onChangeRenderStudio: (patch: Partial<RenderStudioSettings>) => void;
  onApplyShortcutPreset?: (preset: 'default' | 'magicavoxel') => void;
}

const TOP_BAR_TOGGLES: Array<{ key: keyof SimpleModeConfig; label: string; desc: string }> = [
  { key: 'showCubeButton', label: 'Quick Cube Button', desc: '1-click 1×1×1 voxel cube in header' },
  { key: 'showModifiersButton', label: 'Modifiers', desc: 'Procedural bricks, moss, boolean & arrays' },
  { key: 'showSlicePainterButton', label: '2D Slice Painter', desc: 'Layer-by-layer 2D pixel grid editor' },
  { key: 'showVoxelizeButton', label: 'Voxelize & Export Studio', desc: 'Mesh/heightmap import & game exports' },
  { key: 'showAuditButton', label: 'Palette Audit', desc: 'Color replace & unused swatch cleanup' },
  { key: 'showStudioButton', label: 'Studio Tools', desc: 'Render, bookmarks, history, stamps & stack' },
  { key: 'showSliceButton', label: 'Slice & Blueprints', desc: 'Cross-section view & reference images' },
  { key: 'showCommandPaletteButton', label: 'Command Palette (Ctrl+K)', desc: 'Searchable command launcher button' },
];

const PANEL_TOGGLES: Array<{ key: keyof SimpleModeConfig; label: string; desc: string }> = [
  { key: 'showShapesBulkActions', label: 'Copy, Paste, Merge, Split & Align', desc: 'Bulk outliner toolbar actions' },
  { key: 'showAdvancedTransform', label: 'Advanced Transform', desc: 'Euler angles, Scale, Pivot, Mirror & Finish' },
  { key: 'showPaintEntireShape', label: 'Paint Entire Shape', desc: 'Noise, spray, gradient & sunlit fill modes' },
  { key: 'showPaletteGenerator', label: 'Brush Mix & Palette Generator', desc: 'Multi-color mix, harmonies & recolor model' },
  { key: 'showBrushTipAndMirror', label: 'Brush Tip & Mirror Symmetry', desc: 'Cube/sphere/disk tips & X/Y/Z symmetry' },
  { key: 'showLightingAndDisplay', label: 'Edges, AO & Lighting Menu', desc: 'Wireframe edges, AO toggle & lighting preset' },
];

const GROUP_LABELS: Record<'transform' | 'sculpt' | 'paint', string> = {
  transform: 'Transform & Selection',
  sculpt: 'Sculpt & Build',
  paint: 'Paint & Color',
};

const ToggleRow: React.FC<{
  label: string;
  desc?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, desc, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] hover:bg-[var(--vxl-hover-overlay)] cursor-pointer transition-colors">
    <div className="min-w-0">
      <div className="text-xs font-medium text-[var(--vxl-text-primary)]">{label}</div>
      {desc && <div className="text-[11px] text-[var(--vxl-text-muted)] truncate">{desc}</div>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={(e) => {
        e.preventDefault();
        onChange(!checked);
      }}
      className={`relative w-9 h-5 rounded-full transition-colors shrink-0 cursor-pointer ${
        checked ? 'bg-[var(--vxl-accent)]' : 'bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-strong)]'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  </label>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialTab = 'general',
  uiMode,
  uiStyle,
  simpleConfig,
  toolOptions,
  theme,
  mobileMode,
  toolsExpanded,
  autosaveEnabled,
  autosaveTimestamp,
  viewportSettings,
  renderStudio,
  onClose,
  onChangeUiMode,
  onChangeUiStyle,
  onChangeSimpleConfig,
  onChangeTheme,
  onOpenFullThemeStudio,
  onOpenKeybinds,
  onToggleMobileMode,
  onChangeToolsExpanded,
  onChangeAutosaveEnabled,
  onClearAutosave,
  onChangeViewportSettings,
  onChangeRenderStudio,
  onApplyShortcutPreset,
}) => {
  const [tab, setTab] = useState<SettingsTab>(initialTab);

  React.useEffect(() => {
    if (isOpen) setTab(initialTab);
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const isSimple = uiMode === 'simple';

  const toggleTool = (toolId: ToolMode) => {
    if (toolId === 'select') return; // Always keep Select & Move available
    const exists = simpleConfig.tools.includes(toolId);
    const nextTools = exists
      ? simpleConfig.tools.filter((id) => id !== toolId)
      : [...simpleConfig.tools, toolId];
    onChangeSimpleConfig({ ...simpleConfig, tools: nextTools });
  };

  const setBoolFlag = (key: keyof SimpleModeConfig, value: boolean) => {
    onChangeSimpleConfig({ ...simpleConfig, [key]: value });
  };

  const handleEnableAllSimpleFeatures = () => {
    onChangeSimpleConfig({
      tools: toolOptions.map((t) => t.id),
      showCubeButton: true,
      showModifiersButton: true,
      showSlicePainterButton: true,
      showVoxelizeButton: true,
      showAuditButton: true,
      showStudioButton: true,
      showSliceButton: true,
      showCommandPaletteButton: true,
      showShapesBulkActions: true,
      showAdvancedTransform: true,
      showPaintEntireShape: true,
      showPaletteGenerator: true,
      showBrushTipAndMirror: true,
      showLightingAndDisplay: true,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="vxl-settings-dialog w-full max-w-3xl bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-strong)] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)] shrink-0">
          <div className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 text-[var(--vxl-accent-soft)]" />
            <h2 className="text-sm font-semibold text-[var(--vxl-text-primary)]">Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Side Tabs + Content */}
        <div className="flex flex-col sm:flex-row flex-1 min-h-0 overflow-hidden">
          <nav className="sm:w-44 shrink-0 border-b sm:border-b-0 sm:border-r border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)]/70 p-2 flex sm:flex-col gap-1 overflow-x-auto">
            {(
              [
                { id: 'general', label: 'General', icon: Settings },
                { id: 'appearance', label: 'Appearance', icon: Palette },
                { id: 'simple', label: 'Simple Mode', icon: Sliders },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`h-9 px-3 rounded-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--vxl-accent-tint)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent-border)]'
                      : 'text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-hover-overlay)] border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 text-xs">
            {/* ==================== GENERAL ==================== */}
            {tab === 'general' && (
              <>
                <section className="space-y-2.5">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
                    Interface Style
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        {
                          id: 'studio' as const,
                          title: 'Studio',
                          desc: 'Classic docked panels with a left vertical tool rail',
                        },
                        {
                          id: 'canvas' as const,
                          title: 'Canvas',
                          desc: 'Full-bleed 3D with floating frosted glass islands & bottom dock',
                        },
                      ]
                    ).map((opt) => {
                      const active = uiStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeUiStyle(opt.id)}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-2.5 ${
                            active
                              ? 'border-[var(--vxl-accent)] bg-[var(--vxl-accent-tint)] shadow-sm'
                              : 'border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-hover-overlay)]'
                          }`}
                        >
                          {/* Crisp miniature wireframe preview */}
                          <div className="w-full h-16 rounded-lg bg-[var(--vxl-viewport-bg)] border border-[var(--vxl-border)] relative overflow-hidden">
                            {opt.id === 'studio' ? (
                              <>
                                <div className="absolute inset-x-0 top-0 h-2.5 bg-[var(--vxl-bg-surface)] border-b border-[var(--vxl-border-subtle)]" />
                                <div className="absolute left-0 top-2.5 bottom-0 w-4 bg-[var(--vxl-bg-surface)] border-r border-[var(--vxl-border-subtle)]" />
                                <div className="absolute right-0 top-2.5 bottom-0 w-8 bg-[var(--vxl-bg-surface)] border-l border-[var(--vxl-border-subtle)]" />
                                <div className="absolute left-1/2 -translate-x-1/2 bottom-1.5 w-12 h-2 rounded bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-subtle)]" />
                              </>
                            ) : (
                              <>
                                <div className="absolute left-2 top-1.5 w-12 h-2.5 rounded-full bg-[var(--vxl-bg-surface)]/80 border border-[var(--vxl-border)]" />
                                <div className="absolute left-1/2 -translate-x-1/2 top-1.5 w-8 h-2.5 rounded-full bg-[var(--vxl-accent)]/75" />
                                <div className="absolute right-1.5 top-1.5 bottom-1.5 w-7 rounded-md bg-[var(--vxl-bg-surface)]/80 border border-[var(--vxl-border)]" />
                                <div className="absolute left-1/2 -translate-x-1/2 bottom-1.5 w-16 h-3 rounded-full bg-[var(--vxl-bg-surface)]/85 border border-[var(--vxl-border)]" />
                              </>
                            )}
                          </div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                                {opt.title}
                              </div>
                              <div className="text-[11px] text-[var(--vxl-text-muted)] leading-snug">
                                {opt.desc}
                              </div>
                            </div>
                            {active && (
                              <span className="w-5 h-5 rounded-full bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)] flex items-center justify-center shrink-0">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {uiStyle === 'canvas' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                      <span className="text-[11px] text-[var(--vxl-text-muted)]">
                        Pair Canvas layout with a matching frosted theme:
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(['cupertino-light', 'space-graphite'] as const).map((presetId) => {
                          const preset = THEME_PRESETS.find((t) => t.id === presetId);
                          if (!preset) return null;
                          const isCur = theme.id === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => onChangeTheme(preset)}
                              className={`h-6 px-2.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                                isCur
                                  ? 'bg-[var(--vxl-accent)] border-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                                  : 'bg-[var(--vxl-bg-control)] border-[var(--vxl-border)] text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-bg-hover)]'
                              }`}
                            >
                              {preset.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                    <div>
                      <div className="font-medium text-[var(--vxl-text-primary)]">Interface Mode</div>
                      <div className="text-[11px] text-[var(--vxl-text-muted)]">
                        Customize which features stay in Simple mode in the Simple Mode tab
                      </div>
                    </div>
                    <div className="flex items-center p-0.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] shrink-0">
                      <button
                        type="button"
                        onClick={() => onChangeUiMode('simple')}
                        className={`h-7 px-2.5 rounded text-[11px] font-medium cursor-pointer ${
                          isSimple
                            ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                            : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                        }`}
                      >
                        Simple
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeUiMode('advanced')}
                        className={`h-7 px-2.5 rounded text-[11px] font-medium cursor-pointer ${
                          !isSimple
                            ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                            : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                        }`}
                      >
                        Advanced
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                    <div>
                      <div className="font-medium text-[var(--vxl-text-primary)]">Layout</div>
                      <div className="text-[11px] text-[var(--vxl-text-muted)]">
                        Switch between full workstation and touch-friendly mobile layout
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleMobileMode}
                      className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {mobileMode ? <Monitor className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
                      {mobileMode ? 'Switch to Desktop' : 'Switch to Mobile'}
                    </button>
                  </div>

                  <ToggleRow
                    label="Show Tool Labels in Left Sidebar"
                    desc="Display full tool names alongside icons"
                    checked={toolsExpanded}
                    onChange={onChangeToolsExpanded}
                  />
                </section>

                <section className="space-y-2.5">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
                    Viewport Preferences
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ToggleRow
                      label="Ground Grid"
                      checked={viewportSettings.showGrid}
                      onChange={(v) => onChangeViewportSettings({ showGrid: v })}
                    />
                    <ToggleRow
                      label="Voxel Edges"
                      checked={viewportSettings.showVoxelEdges}
                      onChange={(v) => onChangeViewportSettings({ showVoxelEdges: v })}
                    />
                    <ToggleRow
                      label="Ambient Occlusion (AO)"
                      checked={viewportSettings.ambientOcclusion}
                      onChange={(v) => onChangeViewportSettings({ ambientOcclusion: v })}
                    />
                    <ToggleRow
                      label="Orthographic Camera"
                      checked={viewportSettings.orthoCamera}
                      onChange={(v) => onChangeViewportSettings({ orthoCamera: v })}
                    />
                    <ToggleRow
                      label="Live W×H×D Dimensions"
                      checked={renderStudio.showDimensionOverlay}
                      onChange={(v) => onChangeRenderStudio({ showDimensionOverlay: v })}
                    />
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                      <span className="font-medium text-[var(--vxl-text-primary)]">Lighting</span>
                      <select
                        value={viewportSettings.lighting}
                        onChange={(e) =>
                          onChangeViewportSettings({ lighting: e.target.value as LightingPreset })
                        }
                        className="h-7 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px] text-[var(--vxl-text-primary)]"
                      >
                        <option value="studio">Studio Dark</option>
                        <option value="daylight">Daylight</option>
                        <option value="dusk">Warm Dusk</option>
                        <option value="blueprint">Blueprint</option>
                      </select>
                    </div>
                  </div>
                </section>

                <section className="space-y-2.5">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
                    Storage & Shortcuts
                  </h3>
                  <ToggleRow
                    label="Binary Auto-Save (IndexedDB)"
                    desc={
                      autosaveTimestamp
                        ? `Last compressed .vxls snapshot at ${new Date(autosaveTimestamp).toLocaleTimeString()}`
                        : 'Saves compressed binary .vxls snapshots (safe for huge scenes)'
                    }
                    checked={autosaveEnabled}
                    onChange={onChangeAutosaveEnabled}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenKeybinds();
                      }}
                      className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Command className="w-3.5 h-3.5" />
                      Edit Keybinds &amp; Commands
                    </button>
                    {onApplyShortcutPreset && (
                      <>
                        <button
                          type="button"
                          onClick={() => onApplyShortcutPreset('magicavoxel')}
                          className="h-8 px-3 rounded-md bg-[var(--vxl-accent-tint)] hover:bg-[var(--vxl-accent)] border border-[var(--vxl-accent-border)] text-[11px] font-medium text-[var(--vxl-accent-soft)] hover:text-[var(--vxl-text-on-accent)] cursor-pointer transition-colors"
                          title="Bind B=Box, F=Face/Extrude, G=Bucket, V=Select, A=Add, X=Erase, P=Paint"
                        >
                          Use MagicaVoxel Shortcuts
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplyShortcutPreset('default')}
                          className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] font-medium text-[var(--vxl-text-secondary)] cursor-pointer"
                        >
                          Reset Default Shortcuts
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={onClearAutosave}
                      className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-danger-bg)] border border-[var(--vxl-border)] text-[11px] font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-danger)] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear Auto-Save
                    </button>
                  </div>
                </section>
                <VersionUpdateCard />
              </>
            )}

            {/* ==================== APPEARANCE ==================== */}
            {tab === 'appearance' && (
              <>
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
                      Theme Presets
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onChangeTheme(generateRandomTheme(theme.isLight))}
                        className="h-7 px-2.5 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] font-medium text-[var(--vxl-text-secondary)] flex items-center gap-1 cursor-pointer"
                      >
                        <Dices className="w-3 h-3" />
                        Random
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeTheme(DEFAULT_THEME)}
                        className="h-7 px-2.5 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] font-medium text-[var(--vxl-text-secondary)] flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {THEME_PRESETS.map((preset) => {
                      const active = theme.id === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onChangeTheme(preset)}
                          className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer space-y-2 ${
                            active
                              ? 'border-[var(--vxl-accent)] bg-[var(--vxl-accent-tint)]'
                              : 'border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-hover-overlay)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-medium text-[var(--vxl-text-primary)] truncate">
                              {preset.name}
                            </span>
                            {active && <Check className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)] shrink-0" />}
                          </div>
                          <div className="flex h-3 rounded overflow-hidden border border-black/20">
                            <span className="flex-1" style={{ backgroundColor: preset.bgBase }} />
                            <span className="flex-1" style={{ backgroundColor: preset.bgSurface }} />
                            <span className="flex-1" style={{ backgroundColor: preset.bgControl }} />
                            <span className="flex-1" style={{ backgroundColor: preset.accent }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="space-y-2.5">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
                    Quick Tweaks
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                      <span className="font-medium text-[var(--vxl-text-primary)]">Accent Color</span>
                      <CustomColorInput
                        value={/^#[0-9a-fA-F]{6}$/.test(theme.accent) ? theme.accent : '#4f86f7'}
                        onChange={(e) =>
                          onChangeTheme({ ...theme, id: 'custom', accent: e.target.value })
                        }
                        className="w-8 h-6 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                      <span className="font-medium text-[var(--vxl-text-primary)] whitespace-nowrap">
                        Corners ({theme.radius}px)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={14}
                        step={1}
                        value={theme.radius}
                        onChange={(e) =>
                          onChangeTheme({ ...theme, id: 'custom', radius: Number(e.target.value) })
                        }
                        className="w-28 accent-[var(--vxl-accent)]"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                    <div className="flex items-center gap-3">
                      <span className="font-medium text-[var(--vxl-text-primary)]">
                        Custom 3D Viewport Backdrop
                      </span>
                      <CustomColorInput
                        disabled={!theme.overrideViewport}
                        value={/^#[0-9a-fA-F]{6}$/.test(theme.viewportBg) ? theme.viewportBg : '#101216'}
                        onChange={(e) =>
                          onChangeTheme({ ...theme, id: 'custom', viewportBg: e.target.value })
                        }
                        className="w-7 h-5 rounded border border-[var(--vxl-border-strong)] cursor-pointer disabled:opacity-35"
                      />
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={theme.overrideViewport}
                      onClick={() =>
                        onChangeTheme({
                          ...theme,
                          id: 'custom',
                          overrideViewport: !theme.overrideViewport,
                        })
                      }
                      className={`relative w-9 h-5 rounded-full transition-colors shrink-0 cursor-pointer ${
                        theme.overrideViewport
                          ? 'bg-[var(--vxl-accent)]'
                          : 'bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-strong)]'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                          theme.overrideViewport ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </section>

                <section className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFullThemeStudio();
                    }}
                    className="h-9 px-4 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-2 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Customize All Colors, Fonts & JSON
                  </button>
                </section>
              </>
            )}

            {/* ==================== SIMPLE MODE ==================== */}
            {tab === 'simple' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                  <div>
                    <div className="font-medium text-[var(--vxl-text-primary)]">
                      Customize Simple Mode
                    </div>
                    <div className="text-[11px] text-[var(--vxl-text-muted)]">
                      Pick exactly which tools and features stay visible when Simple mode is on.
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onChangeUiMode(isSimple ? 'advanced' : 'simple')}
                      className="h-7 px-2.5 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-[11px] font-semibold text-[var(--vxl-text-on-accent)] cursor-pointer"
                    >
                      {isSimple ? 'Currently Simple' : 'Switch to Simple'}
                    </button>
                    <button
                      type="button"
                      onClick={handleEnableAllSimpleFeatures}
                      className="h-7 px-2.5 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] text-[var(--vxl-text-secondary)] cursor-pointer"
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeSimpleConfig({
                          ...DEFAULT_SIMPLE_MODE_CONFIG,
                          tools: [...DEFAULT_SIMPLE_MODE_CONFIG.tools],
                        })
                      }
                      className="h-7 px-2.5 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] text-[var(--vxl-text-secondary)] flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Defaults
                    </button>
                  </div>
                </div>

                {/* Tools Checklist */}
                <section className="space-y-3">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
                    Tools in Simple Mode ({simpleConfig.tools.length}/{toolOptions.length})
                  </h3>
                  {(['transform', 'sculpt', 'paint'] as const).map((group) => (
                    <div key={group} className="space-y-1.5">
                      <div className="text-[11px] font-medium text-[var(--vxl-text-secondary)]">
                        {GROUP_LABELS[group]}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {toolOptions
                          .filter((t) => t.group === group)
                          .map((tool) => {
                            const checked = simpleConfig.tools.includes(tool.id);
                            const locked = tool.id === 'select';
                            return (
                              <button
                                key={tool.id}
                                type="button"
                                disabled={locked}
                                onClick={() => toggleTool(tool.id)}
                                className={`h-8 px-2.5 rounded-md border text-left flex items-center justify-between gap-1.5 transition-colors ${
                                  locked ? 'opacity-70 cursor-default' : 'cursor-pointer'
                                } ${
                                  checked
                                    ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
                                    : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                                }`}
                              >
                                <span className="truncate text-[11px] font-medium">{tool.label}</span>
                                {checked && (
                                  <Check className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)] shrink-0" />
                                )}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  ))}
                </section>

                {/* Top Bar Features */}
                <section className="space-y-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
                    Top Bar Buttons
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {TOP_BAR_TOGGLES.map((item) => (
                      <ToggleRow
                        key={item.key}
                        label={item.label}
                        desc={item.desc}
                        checked={Boolean(simpleConfig[item.key])}
                        onChange={(v) => setBoolFlag(item.key, v)}
                      />
                    ))}
                  </div>
                </section>

                {/* Panel & Dock Features */}
                <section className="space-y-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
                    Panels & Controls
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {PANEL_TOGGLES.map((item) => (
                      <ToggleRow
                        key={item.key}
                        label={item.label}
                        desc={item.desc}
                        checked={Boolean(simpleConfig[item.key])}
                        onChange={(v) => setBoolFlag(item.key, v)}
                      />
                    ))}
                  </div>
                </section>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-4 py-2.5 border-t border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

const CURRENT_VERSION = '1.1.0';

const VersionUpdateCard: React.FC = () => {
  const [status, setStatus] = useState<'idle' | 'checking' | 'latest' | 'update' | 'error'>('idle');
  const [latestTag, setLatestTag] = useState<string>('');
  const [releaseUrl, setReleaseUrl] = useState<string>('');

  const handleCheck = async () => {
    setStatus('checking');
    try {
      const resp = await fetch('https://api.github.com/repos/xvMatt/voxlshape/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!resp.ok) {
        setStatus('latest');
        return;
      }
      const data = (await resp.json()) as { tag_name?: string; html_url?: string };
      const tag = (data.tag_name || '').replace(/^v/i, '');
      setLatestTag(tag);
      setReleaseUrl(data.html_url || '');
      if (!tag || tag === CURRENT_VERSION) {
        setStatus('latest');
      } else {
        setStatus('update');
      }
    } catch {
      setStatus('error');
    }
  };

  return (
    <section className="pt-3 border-t border-[var(--vxl-border-subtle)] space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
        Version &amp; Updates
      </h3>
      <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
        <div className="text-xs">
          <div className="font-semibold text-[var(--vxl-text-primary)]">
            voxlshape <span className="font-mono text-[var(--vxl-accent-soft)]">v{CURRENT_VERSION}</span>
          </div>
          <div className="text-[11px] text-[var(--vxl-text-muted)]">
            {status === 'idle' && 'Check GitHub Releases for newer desktop builds'}
            {status === 'checking' && 'Checking for updates…'}
            {status === 'latest' && 'You are on the latest release'}
            {status === 'update' && `Update available: v${latestTag}`}
            {status === 'error' && 'Could not reach update server (offline?)'}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {status === 'update' && releaseUrl && (
            <a
              href={releaseUrl}
              target="_blank"
              rel="noreferrer"
              className="h-7 px-2.5 rounded bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)] text-[11px] font-semibold flex items-center gap-1"
            >
              Download <ExternalLink className="w-3 h-3" />
            </a>
          )}
          <button
            type="button"
            disabled={status === 'checking'}
            onClick={handleCheck}
            className="h-7 px-2.5 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] disabled:opacity-50 border border-[var(--vxl-border)] text-[11px] font-medium text-[var(--vxl-text-primary)] cursor-pointer"
          >
            Check Updates
          </button>
        </div>
      </div>
    </section>
  );
};
