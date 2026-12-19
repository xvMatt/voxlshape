import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Maximize2,
  Move,
  Paintbrush,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { BrushSettings, BrushTip, ToolMode, TransformMode } from '../types/voxel';

export interface CanvasDockToolItem {
  id: ToolMode;
  label: string;
  shortcut: string;
  group: 'transform' | 'sculpt' | 'paint';
  icon: React.ComponentType<{ className?: string }>;
}

interface CanvasDockProps {
  tools: CanvasDockToolItem[];
  activeTool: ToolMode;
  transformMode: TransformMode;
  isBrushTool: boolean;
  brush: BrushSettings;
  activeColor: string;
  activeBrushPreviewSwatches: string[];
  hasSelection: boolean;
  showBrushTipAndMirror: boolean;
  optionsOpen: boolean;
  colorSourceDesc: string;
  onSelectTool: (tool: ToolMode) => void;
  onSetTransformMode: (mode: TransformMode) => void;
  onRotateSelected90: (dir: -1 | 1 | 2) => void;
  onScaleSelectedUniform: (factor: 0.5 | 2) => void;
  onUpdateBrush: (updater: (prev: BrushSettings) => BrushSettings) => void;
  onToggleBrushColor: (hex: string) => void;
  onQuickFillShapeWithBrush: () => void;
  onOpenPalette: () => void;
  onToggleOptionsOpen: () => void;
}

/**
 * Apple-inspired floating bottom tool dock with an attached translucent
 * contextual options capsule right above it.
 */
export const CanvasDock: React.FC<CanvasDockProps> = ({
  tools,
  activeTool,
  transformMode,
  isBrushTool,
  brush,
  activeColor,
  activeBrushPreviewSwatches,
  hasSelection,
  showBrushTipAndMirror,
  optionsOpen,
  colorSourceDesc,
  onSelectTool,
  onSetTransformMode,
  onRotateSelected90,
  onScaleSelectedUniform,
  onUpdateBrush,
  onToggleBrushColor,
  onQuickFillShapeWithBrush,
  onOpenPalette,
  onToggleOptionsOpen,
}) => {
  return (
    <div className="pointer-events-none flex flex-col items-center gap-2 max-w-[92%]">
      {/* Contextual Floating Options Capsule */}
      {optionsOpen ? (
        <div className="pointer-events-auto vxl-glass rounded-full pl-3.5 pr-1.5 py-1 flex items-center gap-2 flex-wrap justify-center transition-all duration-150">
          {activeTool === 'select' ? (
            <>
              <div className="vxl-seg-track flex items-center p-0.5 rounded-full">
                {(
                  [
                    { id: 'translate', label: 'Move', icon: Move },
                    { id: 'rotate', label: 'Rotate', icon: RotateCw },
                    { id: 'scale', label: 'Scale', icon: Maximize2 },
                  ] as const
                ).map((m) => {
                  const MIcon = m.icon;
                  const active = transformMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSetTransformMode(m.id)}
                      className={`h-7 px-2.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'vxl-seg-thumb text-[var(--vxl-text-primary)]'
                          : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                      }`}
                    >
                      <MIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="w-px h-4 bg-[var(--vxl-border)]" aria-hidden="true" />

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onRotateSelected90(-1)}
                  title="Grid Rotate -90° (Y)"
                  className="h-7 px-2 rounded-full text-[11px] font-mono text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-30 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  -90°
                </button>
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onRotateSelected90(1)}
                  title="Grid Rotate +90° (Y)"
                  className="h-7 px-2 rounded-full text-[11px] font-mono text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-30 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  +90°
                </button>
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onRotateSelected90(2)}
                  title="Grid Rotate 180° (Y)"
                  className="h-7 px-2 rounded-full text-[11px] font-mono text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-30 transition-colors cursor-pointer"
                >
                  180°
                </button>
              </div>

              <div className="w-px h-4 bg-[var(--vxl-border)]" aria-hidden="true" />

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onScaleSelectedUniform(0.5)}
                  title="Downsample shape ÷2"
                  className="h-7 px-2 rounded-full text-[11px] font-mono text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-30 transition-colors cursor-pointer"
                >
                  ÷2
                </button>
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onScaleSelectedUniform(2)}
                  title="Subdivide shape ×2"
                  className="h-7 px-2 rounded-full text-[11px] font-mono text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-30 transition-colors cursor-pointer"
                >
                  ×2
                </button>
              </div>
            </>
          ) : isBrushTool ? (
            <>
              {activeTool !== 'bucket' && activeTool !== 'extrude' && activeTool !== 'box_drag' && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-[var(--vxl-text-muted)]">Size</span>
                  <input
                    type="range"
                    min={1}
                    max={Math.max(32, brush.size)}
                    step={1}
                    value={brush.size}
                    onChange={(e) => onUpdateBrush((b) => ({ ...b, size: Number(e.target.value) }))}
                    className="w-20"
                  />
                  <span className="text-[11px] font-mono text-[var(--vxl-text-primary)] w-6 text-right tabular-nums">
                    {brush.size}
                  </span>
                </div>
              )}

              {showBrushTipAndMirror &&
                activeTool !== 'bucket' &&
                activeTool !== 'extrude' &&
                activeTool !== 'box_drag' && (
                  <select
                    value={brush.tip}
                    onChange={(e) =>
                      onUpdateBrush((b) => ({ ...b, tip: e.target.value as BrushTip }))
                    }
                    aria-label="Brush tip shape"
                    className="h-7 px-2.5 rounded-full bg-[var(--vxl-glass-control)] text-[11px] font-medium text-[var(--vxl-text-primary)] focus:outline-none cursor-pointer"
                  >
                    <option value="cube">Cube</option>
                    <option value="sphere">Sphere</option>
                    <option value="diamond">Diamond</option>
                    <option value="disk">Disk</option>
                  </select>
                )}

              {activeTool === 'shade' && (
                <div className="vxl-seg-track flex items-center p-0.5 rounded-full">
                  <button
                    type="button"
                    onClick={() => onUpdateBrush((b) => ({ ...b, shadeMode: 'lighten' }))}
                    className={`h-6 px-2.5 rounded-full text-[11px] font-medium cursor-pointer ${
                      brush.shadeMode === 'lighten'
                        ? 'vxl-seg-thumb text-[var(--vxl-text-primary)]'
                        : 'text-[var(--vxl-text-muted)]'
                    }`}
                  >
                    Lighten
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateBrush((b) => ({ ...b, shadeMode: 'darken' }))}
                    className={`h-6 px-2.5 rounded-full text-[11px] font-medium cursor-pointer ${
                      brush.shadeMode === 'darken'
                        ? 'vxl-seg-thumb text-[var(--vxl-text-primary)]'
                        : 'text-[var(--vxl-text-muted)]'
                    }`}
                  >
                    Darken
                  </button>
                </div>
              )}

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
                      onUpdateBrush((b) => ({ ...b, sprayDensity: Number(e.target.value) }))
                    }
                    className="w-16"
                  />
                </div>
              )}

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
                      onUpdateBrush((b) => ({ ...b, noiseVariance: Number(e.target.value) }))
                    }
                    className="w-16"
                  />
                </div>
              )}

              {(activeTool === 'noise_paint' || activeTool === 'spray') && (
                <div className="flex items-center gap-1.5 pl-2 border-l border-[var(--vxl-border)]">
                  <div className="vxl-seg-track flex items-center p-0.5 rounded-full">
                    <button
                      type="button"
                      onClick={() => onUpdateBrush((b) => ({ ...b, colorMode: 'auto' }))}
                      className={`h-6 px-2 rounded-full text-[11px] font-medium cursor-pointer ${
                        brush.colorMode === 'auto'
                          ? 'vxl-seg-thumb text-[var(--vxl-text-primary)]'
                          : 'text-[var(--vxl-text-muted)]'
                      }`}
                    >
                      Auto
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateBrush((b) => ({
                          ...b,
                          colorMode: 'custom',
                          brushColors: b.brushColors.length > 0 ? b.brushColors : [activeColor],
                        }));
                        onOpenPalette();
                      }}
                      className={`h-6 px-2 rounded-full text-[11px] font-medium cursor-pointer ${
                        brush.colorMode === 'custom'
                          ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                          : 'text-[var(--vxl-text-muted)]'
                      }`}
                    >
                      Mix{brush.brushColors.length > 0 ? ` (${brush.brushColors.length})` : ''}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenPalette}
                    title={colorSourceDesc}
                    className="flex items-center -space-x-1 px-1 cursor-pointer"
                  >
                    {activeBrushPreviewSwatches.slice(0, 4).map((hex, i) => (
                      <span
                        key={`${hex}-${i}`}
                        className="w-4 h-4 rounded-full border border-white/50 shadow-sm"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleBrushColor(activeColor)}
                    title="Add or remove Active Color from Custom Mix"
                    className="h-6 px-2 rounded-full bg-[var(--vxl-glass-control)] hover:bg-[var(--vxl-hover-overlay-strong)] text-[11px] text-[var(--vxl-text-secondary)] cursor-pointer whitespace-nowrap"
                  >
                    + Active
                  </button>
                </div>
              )}

              {showBrushTipAndMirror &&
                activeTool !== 'bucket' &&
                activeTool !== 'extrude' &&
                activeTool !== 'box_drag' && (
                  <div className="flex items-center gap-1 pl-2 border-l border-[var(--vxl-border)]">
                    <span className="text-[11px] text-[var(--vxl-text-muted)] mr-0.5">Mirror</span>
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <button
                        key={axis}
                        type="button"
                        onClick={() =>
                          onUpdateBrush((b) => ({
                            ...b,
                            symmetry: { ...b.symmetry, [axis]: !b.symmetry[axis] },
                          }))
                        }
                        className={`w-6 h-6 rounded-full text-[10px] font-mono uppercase font-semibold transition-all cursor-pointer ${
                          brush.symmetry[axis]
                            ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)] shadow-sm'
                            : 'bg-[var(--vxl-glass-control)] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                        }`}
                      >
                        {axis}
                      </button>
                    ))}
                  </div>
                )}

              {(activeTool === 'paint' ||
                activeTool === 'noise_paint' ||
                activeTool === 'spray' ||
                activeTool === 'shade') && (
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={onQuickFillShapeWithBrush}
                  className="h-7 px-3 rounded-full bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] disabled:opacity-30 text-[11px] font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Paintbrush className="w-3 h-3" />
                  Fill Shape
                </button>
              )}

              {(activeTool === 'bucket' || activeTool === 'extrude' || activeTool === 'box_drag') && (
                <span className="text-[11px] text-[var(--vxl-text-muted)] px-1 whitespace-nowrap">
                  {activeTool === 'bucket' && 'Click to flood-fill connected color'}
                  {activeTool === 'extrude' && 'Click a face to extrude 1 layer'}
                  {activeTool === 'box_drag' && 'Click and drag to draw a voxel box'}
                </span>
              )}
            </>
          ) : (
            <span className="text-[11px] text-[var(--vxl-text-muted)] px-1 whitespace-nowrap">
              Click any voxel to sample its color
            </span>
          )}

          <button
            type="button"
            onClick={onToggleOptionsOpen}
            title="Hide options bar"
            className="w-6 h-6 rounded-full hover:bg-[var(--vxl-hover-overlay)] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onToggleOptionsOpen}
          className="pointer-events-auto vxl-glass h-7 px-3 rounded-full text-[11px] font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <ChevronUp className="w-3 h-3" />
          Options
        </button>
      )}

      {/* Primary Floating macOS / Freeform-Style Tool Dock */}
      <div className="pointer-events-auto vxl-glass-elevated rounded-[20px] p-1.5 flex items-center gap-0.5 max-w-full overflow-x-auto no-scrollbar">
        {tools.map((tool, idx) => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;
          const isNewGroup = idx > 0 && tools[idx - 1].group !== tool.group;
          return (
            <React.Fragment key={tool.id}>
              {isNewGroup && (
                <div className="w-px h-6 bg-[var(--vxl-border)] mx-1 shrink-0" aria-hidden="true" />
              )}
              <button
                type="button"
                onClick={() => onSelectTool(tool.id)}
                title={`${tool.label} (${tool.shortcut})`}
                className={`group relative w-10 h-10 rounded-[14px] flex items-center justify-center transition-all duration-150 shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)] shadow-md -translate-y-0.5'
                    : 'text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] active:scale-95'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
              </button>
            </React.Fragment>
          );
        })}

        <div className="w-px h-6 bg-[var(--vxl-border)] mx-1 shrink-0" aria-hidden="true" />

        {/* Active Color Swatch Orb */}
        <button
          type="button"
          onClick={onOpenPalette}
          title={`Active Color ${activeColor.toUpperCase()} — Open Palette`}
          className="w-10 h-10 rounded-[14px] flex items-center justify-center hover:bg-[var(--vxl-hover-overlay)] transition-colors shrink-0 cursor-pointer"
        >
          <span
            className="w-6 h-6 rounded-full shadow-inner transition-transform group-hover:scale-105"
            style={{
              backgroundColor: activeColor,
              boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.22), 0 0 0 2px rgba(255,255,255,0.65)',
            }}
          />
        </button>
      </div>
    </div>
  );
};
