import React, { useState } from 'react';
import {
  Dices,
  Lock,
  Unlock,
  Plus,
  Wand2,
  Pipette,
  Layers,
  Sparkles,
  Check,
  X,
  Link2,
  ArrowLeftRight,
} from 'lucide-react';
import {
  BrushColorMode,
  BrushPaintTarget,
  PaletteGeneratorConfig,
  PaletteHarmony,
  PaletteSwatch,
  VoxelMaterial,
} from '../types/voxel';
import { CURATED_PALETTES, PALETTE_HARMONIES } from '../engine/paletteGenerator';
import { MaterialBrushSection } from './MaterialBrushSection';

interface PalettePanelProps {
  palette: PaletteSwatch[];
  activeColor: string;
  brushColorMode: BrushColorMode;
  brushColors: string[];
  config: PaletteGeneratorConfig;
  hasSelectedShape: boolean;
  onSelectColor: (hex: string) => void;
  onChangeBrushColorMode: (mode: BrushColorMode) => void;
  onToggleBrushColor: (hex: string) => void;
  onSetBrushColors: (colors: string[]) => void;
  onConfigChange: (next: PaletteGeneratorConfig) => void;
  onGeneratePalette: (overrideConfig?: PaletteGeneratorConfig) => void;
  onToggleLock: (id: string) => void;
  onAddSwatch: (hex: string) => void;
  onApplyPreset: (colors: string[]) => void;
  onExtractFromModel: () => void;
  onRecolorSelected: () => void;
  onRecolorModel: () => void;
  showAdvancedPalette?: boolean;
  modelMaterials?: VoxelMaterial[];
  paintTarget?: BrushPaintTarget;
  activeMaterialId?: string | null;
  onChangePaintTarget?: (target: BrushPaintTarget) => void;
  onSelectMaterial?: (id: string | null) => void;
  onCreateMaterial?: (base?: Partial<VoxelMaterial>) => VoxelMaterial;
  onUpdateMaterial?: (id: string, patch: Partial<VoxelMaterial>) => void;
  onDeleteMaterial?: (id: string) => void;
  onApplyMaterialToSelected?: (id: string | null) => void;
  paletteLinked?: boolean;
  onTogglePaletteLinked?: () => void;
  onUpdateLinkedSwatch?: (swatchId: string, oldHex: string, newHex: string) => void;
  onReorderPalette?: (fromIndex: number, toIndex: number) => void;
  onGradientBetweenSwatches?: (fromIndex: number, toIndex: number) => void;
}

export const PalettePanel: React.FC<PalettePanelProps> = ({
  palette,
  activeColor,
  brushColorMode,
  brushColors,
  config,
  hasSelectedShape,
  onSelectColor,
  onChangeBrushColorMode,
  onToggleBrushColor,
  onSetBrushColors,
  onConfigChange,
  onGeneratePalette,
  onToggleLock,
  onAddSwatch,
  onApplyPreset,
  onExtractFromModel,
  onRecolorSelected,
  onRecolorModel,
  showAdvancedPalette = true,
  modelMaterials,
  paintTarget = 'color',
  activeMaterialId = null,
  onChangePaintTarget,
  onSelectMaterial,
  onCreateMaterial,
  onUpdateMaterial,
  onDeleteMaterial,
  onApplyMaterialToSelected,
  paletteLinked = true,
  onTogglePaletteLinked,
  onUpdateLinkedSwatch,
  onReorderPalette,
  onGradientBetweenSwatches,
}) => {
  const [hexDraft, setHexDraft] = useState(activeColor);
  const [showPresets, setShowPresets] = useState(false);
  const [appliedToast, setAppliedToast] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  React.useEffect(() => {
    setHexDraft(activeColor);
  }, [activeColor]);

  const flashToast = (msg: string) => {
    setAppliedToast(msg);
    window.setTimeout(() => setAppliedToast(null), 1600);
  };

  const handleHexCommit = () => {
    const clean = hexDraft.trim().startsWith('#') ? hexDraft.trim() : `#${hexDraft.trim()}`;
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
      const nextHex = clean.toLowerCase();
      if (paletteLinked && onUpdateLinkedSwatch && nextHex !== activeColor.toLowerCase()) {
        const sw = palette.find((p) => p.hex.toLowerCase() === activeColor.toLowerCase());
        if (sw) {
          onUpdateLinkedSwatch(sw.id, sw.hex, nextHex);
          return;
        }
      }
      onSelectColor(nextHex);
    } else {
      setHexDraft(activeColor);
    }
  };

  const handleRandomize = () => {
    const nextHue = Math.floor(Math.random() * 360);
    const nextSeed = Math.floor(Math.random() * 1000000);
    const nextCfg: PaletteGeneratorConfig = {
      ...config,
      baseHue: nextHue,
      seed: nextSeed,
    };
    onConfigChange(nextCfg);
    onGeneratePalette(nextCfg);
  };

  const lockedCount = palette.filter((p) => p.locked).length;

  return (
    <div className="flex flex-col h-full overflow-y-auto px-3.5 py-3 space-y-4">
      {/* Active Swatch Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[var(--vxl-text-muted)]">Active Color</span>
          <span className="text-[11px] text-[var(--vxl-text-muted)] font-mono">
            {palette.length} swatches{lockedCount > 0 ? ` · ${lockedCount} locked` : ''}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label className="relative w-9 h-9 rounded-md border border-[var(--vxl-border-strong)] shrink-0 cursor-pointer overflow-hidden">
            <input
              type="color"
              value={activeColor}
              onChange={(e) => {
                const nextHex = e.target.value.toLowerCase();
                if (paletteLinked && onUpdateLinkedSwatch && nextHex !== activeColor.toLowerCase()) {
                  const sw = palette.find((p) => p.hex.toLowerCase() === activeColor.toLowerCase());
                  if (sw) {
                    onUpdateLinkedSwatch(sw.id, sw.hex, nextHex);
                    return;
                  }
                }
                onSelectColor(nextHex);
              }}
              className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
              aria-label="Pick custom color"
            />
            <span
              className="block w-full h-full"
              style={{ backgroundColor: activeColor }}
            />
          </label>
          <input
            type="text"
            value={hexDraft}
            onChange={(e) => setHexDraft(e.target.value)}
            onBlur={handleHexCommit}
            onKeyDown={(e) => e.key === 'Enter' && handleHexCommit()}
            className="flex-1 h-9 px-2.5 rounded-md bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-xs font-mono text-[var(--vxl-text-primary)] focus:outline-none focus:border-[var(--vxl-accent)]"
            aria-label="Hex color value"
          />
          <button
            type="button"
            onClick={() => {
              onAddSwatch(activeColor);
              flashToast('Swatch added');
            }}
            title="Save active color to palette"
            className="h-9 px-2.5 rounded-md bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        {/* Palette-Link Toggle (MagicaVoxel workflow) */}
        {onTogglePaletteLinked && (
          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={onTogglePaletteLinked}
              className={`h-6 px-2 rounded text-[10px] font-medium flex items-center gap-1.5 border cursor-pointer transition-colors ${
                paletteLinked
                  ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent-border)] text-[var(--vxl-accent-soft)]'
                  : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-muted)]'
              }`}
              title="When linked, editing a swatch color live-updates every matching voxel in the scene (like MagicaVoxel)"
            >
              <Link2 className="w-3 h-3" />
              Link Colors to Voxels: {paletteLinked ? 'ON' : 'OFF'}
            </button>
            <span className="text-[10px] text-[var(--vxl-text-muted)] flex items-center gap-1">
              <ArrowLeftRight className="w-2.5 h-2.5" />
              Drag to reorder
            </span>
          </div>
        )}
      </div>

      {/* Swatch Grid */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px] text-[var(--vxl-text-muted)]">
          <span>
            {showAdvancedPalette
              ? 'Alt+Click: Gradient Fill · Shift+Click: Mix · Right-click: Lock'
              : 'Click swatch · Alt+Click: Gradient · Drag: Reorder'}
          </span>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {palette.map((sw, idx) => {
            const normHex = sw.hex.toLowerCase();
            const isActive = normHex === activeColor.toLowerCase();
            const inMix = showAdvancedPalette && brushColors.some((c) => c.toLowerCase() === normHex);
            const isDropTarget = dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;
            return (
              <div
                key={sw.id}
                draggable={Boolean(onReorderPalette)}
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => {
                  if (!onReorderPalette) return;
                  e.preventDefault();
                  setDragOverIndex(idx);
                }}
                onDragLeave={() => setDragOverIndex(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (onReorderPalette && dragIndex !== null && dragIndex !== idx) {
                    onReorderPalette(dragIndex, idx);
                    flashToast('Reordered swatch');
                  }
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className={`relative group ${isDropTarget ? 'scale-105 ring-2 ring-amber-400 rounded-[5px]' : ''}`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    if (e.altKey && onGradientBetweenSwatches) {
                      const activeIdx = palette.findIndex(
                        (p) => p.hex.toLowerCase() === activeColor.toLowerCase()
                      );
                      if (activeIdx >= 0 && activeIdx !== idx) {
                        onGradientBetweenSwatches(activeIdx, idx);
                        flashToast('Filled swatch gradient');
                        return;
                      }
                    }
                    if (showAdvancedPalette && e.shiftKey) {
                      onToggleBrushColor(sw.hex);
                    } else {
                      onSelectColor(sw.hex);
                    }
                  }}
                  onContextMenu={(e) => {
                    if (!showAdvancedPalette) return;
                    e.preventDefault();
                    onToggleLock(sw.id);
                  }}
                  title={
                    showAdvancedPalette
                      ? `${sw.hex.toUpperCase()}${sw.ramp ? ` · ${sw.ramp}` : ''} · Alt+Click: Gradient · Shift+Click: Mix · Drag: Reorder`
                      : `${sw.hex.toUpperCase()} · Alt+Click: Gradient · Drag: Reorder`
                  }
                  className={`w-full aspect-square rounded-[5px] transition-transform cursor-pointer ${
                    isActive
                      ? 'ring-2 ring-white ring-offset-1 ring-offset-[#181b22] scale-[1.04] z-10'
                      : inMix && brushColorMode === 'custom'
                      ? 'ring-2 ring-[#4f86f7] ring-offset-1 ring-offset-[#181b22]'
                      : 'border border-[var(--vxl-border)] hover:scale-[1.06]'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
                {inMix && (
                  <span
                    className="pointer-events-none absolute -bottom-0.5 -left-0.5 w-3.5 h-3.5 rounded-full bg-[var(--vxl-accent)] border border-[var(--vxl-bg-surface)] flex items-center justify-center text-[var(--vxl-text-on-accent)]"
                    title="Included in Brush Mix"
                  >
                    <Check className="w-2 h-2 stroke-[3]" />
                  </span>
                )}
                {showAdvancedPalette && sw.locked && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLock(sw.id);
                    }}
                    title="Unlock swatch"
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-strong)] flex items-center justify-center text-[var(--vxl-text-primary)] cursor-pointer"
                  >
                    <Lock className="w-2.5 h-2.5" />
                  </button>
                )}
                {showAdvancedPalette && !sw.locked && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLock(sw.id);
                    }}
                    title="Lock swatch during regeneration"
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[var(--vxl-bg-base)]/90 border border-[var(--vxl-border-strong)] hidden group-hover:flex items-center justify-center text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] cursor-pointer"
                  >
                    <Unlock className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Per-Voxel PBR Surface Material Painting */}
      {onChangePaintTarget &&
        onSelectMaterial &&
        onCreateMaterial &&
        onUpdateMaterial &&
        onDeleteMaterial &&
        onApplyMaterialToSelected && (
          <MaterialBrushSection
            modelMaterials={modelMaterials}
            paintTarget={paintTarget}
            activeMaterialId={activeMaterialId}
            hasSelectedShape={hasSelectedShape}
            onChangePaintTarget={onChangePaintTarget}
            onSelectMaterial={onSelectMaterial}
            onCreateMaterial={onCreateMaterial}
            onUpdateMaterial={onUpdateMaterial}
            onDeleteMaterial={onDeleteMaterial}
            onApplyMaterialToSelected={onApplyMaterialToSelected}
          />
        )}

      {/* Simple Mode: Compact Preset Swatch Loader */}
      {!showAdvancedPalette && (
        <div className="pt-3 border-t border-[var(--vxl-border-subtle)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--vxl-text-primary)]">Color Themes</span>
            <button
              type="button"
              onClick={() => setShowPresets((v) => !v)}
              className="text-[11px] font-medium text-[var(--vxl-accent-soft)] cursor-pointer"
            >
              {showPresets ? 'Hide' : 'Browse'}
            </button>
          </div>
          {showPresets && (
            <div className="space-y-1.5">
              {CURATED_PALETTES.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    onApplyPreset(preset.colors);
                    flashToast(`Loaded ${preset.name}`);
                  }}
                  className="w-full p-2 rounded-md bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] transition-colors text-left space-y-1.5 cursor-pointer"
                >
                  <div className="text-xs font-medium text-[var(--vxl-text-primary)]">{preset.name}</div>
                  <div className="flex h-2.5 rounded-sm overflow-hidden">
                    {preset.colors.slice(0, 12).map((c, idx) => (
                      <span key={idx} className="flex-1" style={{ backgroundColor: c }} />
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}
          {appliedToast && (
            <div className="flex items-center gap-1.5 text-[11px] text-[#8de3cf] pt-1">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{appliedToast}</span>
            </div>
          )}
        </div>
      )}

      {/* Multi-Color Brush Selection (Noise, Spray, Gradient, Paint Entire Shape) */}
      {showAdvancedPalette && (
      <>
      <div className="pt-3 border-t border-[var(--vxl-border-subtle)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--vxl-text-primary)]">Brush Color Mix</span>
          <div className="flex items-center p-0.5 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
            <button
              type="button"
              onClick={() => onChangeBrushColorMode('auto')}
              title="Noise & Spray automatically vary around your Active Color"
              className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                brushColorMode === 'auto'
                  ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                  : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
              }`}
            >
              Auto
            </button>
            <button
              type="button"
              onClick={() => onChangeBrushColorMode('custom')}
              title="Noise, Spray & Paint Shape strictly use only the colors you pick below"
              className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                brushColorMode === 'custom'
                  ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                  : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-on-accent)]'
              }`}
            >
              Custom ({brushColors.length})
            </button>
          </div>
        </div>

        <p className="text-[11px] text-[var(--vxl-text-muted)] leading-snug">
          {brushColorMode === 'auto'
            ? 'Paint & Add use Active Color. Noise & Spray auto-vary around Active Color.'
            : 'Noise, Spray, Gradient & Scatter paint strictly from your chosen colors below.'}
        </p>

        <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-md bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] min-h-[38px]">
          {brushColors.length === 0 ? (
            <span className="text-[11px] text-[var(--vxl-text-muted)]">
              Shift+Click swatches above or click + Active
            </span>
          ) : (
            brushColors.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => onToggleBrushColor(hex)}
                title={`Remove ${hex.toUpperCase()} from Brush Mix`}
                className="group relative w-6 h-6 rounded border border-[var(--vxl-border-strong)] cursor-pointer shrink-0 hover:scale-105 transition-transform"
                style={{ backgroundColor: hex }}
              >
                <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 rounded flex items-center justify-center text-[var(--vxl-text-primary)] transition-opacity">
                  <X className="w-3 h-3" />
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (!brushColors.some((c) => c.toLowerCase() === activeColor.toLowerCase())) {
                onSetBrushColors([...brushColors, activeColor]);
              }
              onChangeBrushColorMode('custom');
            }}
            className="flex-1 h-7 px-2 rounded bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            Add Active
          </button>
          <button
            type="button"
            onClick={() => {
              const locked = palette.filter((p) => p.locked).map((p) => p.hex);
              const pick = locked.length >= 2 ? locked : palette.slice(0, 6).map((p) => p.hex);
              onSetBrushColors(pick);
              onChangeBrushColorMode('custom');
            }}
            className="h-7 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] text-[var(--vxl-text-secondary)] cursor-pointer whitespace-nowrap"
            title="Fill Brush Mix from locked swatches (or top 6 palette swatches)"
          >
            From Palette
          </button>
          {brushColors.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onSetBrushColors([]);
                onChangeBrushColorMode('auto');
              }}
              className="h-7 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Automatic Perceptual Palette Generator */}
      <div className="pt-3 border-t border-[var(--vxl-border-subtle)] space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">Perceptual Generator</h3>
          <button
            type="button"
            onClick={() => setShowPresets((v) => !v)}
            className="text-[11px] font-medium text-[var(--vxl-accent-soft)] hover:text-[var(--vxl-accent-soft)] transition-colors cursor-pointer whitespace-nowrap"
          >
            {showPresets ? 'Hide Presets' : 'Studio Presets'}
          </button>
        </div>

        {showPresets && (
          <div className="space-y-1.5 pb-1">
            {CURATED_PALETTES.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => {
                  onApplyPreset(preset.colors);
                  flashToast(`Loaded ${preset.name}`);
                }}
                className="w-full p-2 rounded-md bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] transition-colors text-left space-y-1.5 cursor-pointer"
              >
                <div className="text-xs font-medium text-[var(--vxl-text-primary)]">{preset.name}</div>
                <div className="flex h-2.5 rounded-sm overflow-hidden">
                  {preset.colors.slice(0, 12).map((c, idx) => (
                    <span key={idx} className="flex-1" style={{ backgroundColor: c }} />
                  ))}
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Primary Generate Row */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              const nextCfg = { ...config, seed: Math.floor(Math.random() * 1000000) };
              onConfigChange(nextCfg);
              onGeneratePalette(nextCfg);
            }}
            className="h-9 px-3 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-[var(--vxl-text-on-accent)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5" />
            Generate
          </button>
          <button
            type="button"
            onClick={handleRandomize}
            className="h-9 px-3 rounded-md bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[var(--vxl-text-primary)] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Dices className="w-3.5 h-3.5" />
            Random Mood
          </button>
        </div>

        {/* Harmony Mode Selector */}
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-[var(--vxl-text-muted)]" htmlFor="palette-harmony">
            Color Harmony
          </label>
          <select
            id="palette-harmony"
            value={config.harmony}
            onChange={(e) => {
              const nextCfg = { ...config, harmony: e.target.value as PaletteHarmony };
              onConfigChange(nextCfg);
              onGeneratePalette(nextCfg);
            }}
            className="w-full h-8 px-2.5 rounded-md bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-xs text-[var(--vxl-text-primary)] focus:outline-none focus:border-[var(--vxl-accent)]"
          >
            {PALETTE_HARMONIES.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-[var(--vxl-text-muted)] leading-snug">
            {PALETTE_HARMONIES.find((h) => h.id === config.harmony)?.description}
          </p>
        </div>

        {/* Base Hue Slider */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--vxl-text-muted)]">Anchor Hue</span>
            <span className="font-mono text-[var(--vxl-text-secondary)]">{Math.round(config.baseHue)}°</span>
          </div>
          <div
            className="h-2.5 rounded-full relative flex items-center"
            style={{
              background:
                'linear-gradient(to right, #ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #8b5cf6, #ec4899, #ef4444)',
            }}
          >
            <input
              type="range"
              min={0}
              max={359}
              value={config.baseHue}
              onChange={(e) => {
                const nextCfg = { ...config, baseHue: Number(e.target.value) };
                onConfigChange(nextCfg);
                onGeneratePalette(nextCfg);
              }}
              className="w-full opacity-90"
              aria-label="Anchor Hue"
            />
          </div>
        </div>

        {/* Saturation, Contrast, Painterly Hue-Shift */}
        <div className="space-y-2.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--vxl-text-muted)]">Chroma / Saturation</span>
              <span className="font-mono text-[var(--vxl-text-secondary)]">{Math.round(config.saturation * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.02}
              value={config.saturation}
              onChange={(e) => {
                const nextCfg = { ...config, saturation: Number(e.target.value) };
                onConfigChange(nextCfg);
                onGeneratePalette(nextCfg);
              }}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--vxl-text-muted)]">Tonal Contrast</span>
              <span className="font-mono text-[var(--vxl-text-secondary)]">{Math.round(config.contrast * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.35}
              max={1}
              step={0.02}
              value={config.contrast}
              onChange={(e) => {
                const nextCfg = { ...config, contrast: Number(e.target.value) };
                onConfigChange(nextCfg);
                onGeneratePalette(nextCfg);
              }}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--vxl-text-muted)]">Shadow-Light Hue Shift</span>
              <span className="font-mono text-[var(--vxl-text-secondary)]">{Math.round(config.hueShift * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={config.hueShift}
              onChange={(e) => {
                const nextCfg = { ...config, hueShift: Number(e.target.value) };
                onConfigChange(nextCfg);
                onGeneratePalette(nextCfg);
              }}
              className="w-full"
            />
          </div>
        </div>

        {/* Swatch Count Selector */}
        <div className="flex items-center justify-between pt-0.5">
          <span className="text-[11px] text-[var(--vxl-text-muted)]">Palette Size</span>
          <div className="flex items-center gap-1 p-0.5 bg-[var(--vxl-bg-base)] rounded-md border border-[var(--vxl-border-subtle)]">
            {[16, 24, 32].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => {
                  const nextCfg = { ...config, swatchCount: count };
                  onConfigChange(nextCfg);
                  onGeneratePalette(nextCfg);
                }}
                className={`px-2 py-0.5 text-[11px] font-mono rounded transition-colors cursor-pointer ${
                  config.swatchCount === count
                    ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                    : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                }`}
              >
                {count}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Palette Application to 3D Shapes */}
      <div className="pt-3 border-t border-[var(--vxl-border-subtle)] space-y-2">
        <span className="text-xs font-semibold text-[var(--vxl-text-primary)] block">Apply & Sample</span>
        <div className="grid grid-cols-1 gap-1.5">
          <button
            type="button"
            disabled={!hasSelectedShape}
            onClick={() => {
              onRecolorSelected();
              flashToast('Recolored selected shape');
            }}
            className="h-8 px-2.5 rounded-md bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] disabled:opacity-40 disabled:cursor-not-allowed border border-[var(--vxl-border-subtle)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
            Recolor Selected Shape
          </button>
          <button
            type="button"
            onClick={() => {
              onRecolorModel();
              flashToast('Recolored entire model');
            }}
            className="h-8 px-2.5 rounded-md bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
            Recolor Entire Model
          </button>
          <button
            type="button"
            onClick={() => {
              onExtractFromModel();
              flashToast('Extracted model colors');
            }}
            className="h-8 px-2.5 rounded-md bg-[var(--vxl-bg-base)] hover:bg-[#1e222b] border border-[var(--vxl-border-subtle)] text-xs font-medium text-[var(--vxl-text-secondary)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Pipette className="w-3.5 h-3.5" />
            Extract Palette from Model
          </button>
        </div>

        {appliedToast && (
          <div className="flex items-center gap-1.5 text-[11px] text-[#8de3cf] pt-1">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{appliedToast}</span>
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
};
