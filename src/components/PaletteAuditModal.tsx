import React, { useMemo, useState } from 'react';
import { X, Palette, Trash2, Merge, RefreshCw, Sparkles } from 'lucide-react';
import { PaletteSwatch, VoxelShape } from '../types/voxel';
import {
  auditPaletteUsage,
  mergeDuplicatePaletteSwatches,
} from '../engine/paletteAudit';

interface PaletteAuditModalProps {
  isOpen: boolean;
  palette: PaletteSwatch[];
  shapes: VoxelShape[];
  selectedShapeIds: string[];
  activeColor: string;
  onClose: () => void;
  onUpdatePalette: (next: PaletteSwatch[]) => void;
  onReplaceColor: (fromHex: string, toHex: string, tolerance: number, scope: 'selected' | 'all') => void;
  onSnapToPalette: (scope: 'selected' | 'all') => void;
  onNotify: (msg: string) => void;
}

export const PaletteAuditModal: React.FC<PaletteAuditModalProps> = ({
  isOpen,
  palette,
  shapes,
  selectedShapeIds,
  activeColor,
  onClose,
  onUpdatePalette,
  onReplaceColor,
  onSnapToPalette,
  onNotify,
}) => {
  const [fromColor, setFromColor] = useState(activeColor);
  const [toColor, setToColor] = useState('#4f86f7');
  const [tolerance, setTolerance] = useState(0.06);
  const [scope, setScope] = useState<'selected' | 'all'>('all');

  const audit = useMemo(
    () => (isOpen ? auditPaletteUsage(palette, shapes) : null),
    [isOpen, palette, shapes]
  );

  if (!isOpen || !audit) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-strong)] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)]">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-[var(--vxl-accent-soft)]" />
            <h2 className="text-sm font-semibold text-[var(--vxl-text-primary)]">
              Color Replace & Palette Audit
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-5">
          {/* Global Color Replace */}
          <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)] flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
                Global Color Replace
              </h3>
              <div className="inline-flex p-0.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] text-[11px]">
                <button
                  type="button"
                  onClick={() => setScope('selected')}
                  disabled={selectedShapeIds.length === 0}
                  className={`px-2 py-0.5 rounded cursor-pointer disabled:opacity-40 ${
                    scope === 'selected'
                      ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                      : 'text-[var(--vxl-text-muted)]'
                  }`}
                >
                  Selected ({selectedShapeIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    scope === 'all'
                      ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                      : 'text-[var(--vxl-text-muted)]'
                  }`}
                >
                  All Shapes
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="flex items-center justify-between px-2.5 h-8 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)]">
                <span className="text-[var(--vxl-text-muted)]">From</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono">{fromColor.toUpperCase()}</span>
                  <input
                    type="color"
                    value={fromColor}
                    onChange={(e) => setFromColor(e.target.value)}
                    className="w-5 h-5 cursor-pointer bg-transparent"
                  />
                </div>
              </label>
              <label className="flex items-center justify-between px-2.5 h-8 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)]">
                <span className="text-[var(--vxl-text-muted)]">To</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono">{toColor.toUpperCase()}</span>
                  <input
                    type="color"
                    value={toColor}
                    onChange={(e) => setToColor(e.target.value)}
                    className="w-5 h-5 cursor-pointer bg-transparent"
                  />
                </div>
              </label>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--vxl-text-muted)]">Similarity Tolerance</span>
                  <span className="font-mono">{Math.round(tolerance * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.4}
                  step={0.01}
                  value={tolerance}
                  onChange={(e) => setTolerance(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <button
                type="button"
                onClick={() => onReplaceColor(fromColor, toColor, tolerance, scope)}
                className="h-8 px-3.5 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] cursor-pointer shrink-0"
              >
                Replace Color
              </button>
            </div>
          </div>

          {/* Cleanup Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={audit.unusedCount === 0}
              onClick={() => {
                const kept = audit.swatchAudit
                  .filter((a) => a.used || a.swatch.locked)
                  .map((a) => a.swatch);
                onUpdatePalette(kept.length > 0 ? kept : palette);
                onNotify(`Removed ${audit.unusedCount} unused swatches`);
              }}
              className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove Unused ({audit.unusedCount})
            </button>
            <button
              type="button"
              onClick={() => {
                const { nextPalette, removedCount } = mergeDuplicatePaletteSwatches(palette, 0.06);
                onUpdatePalette(nextPalette);
                onNotify(
                  removedCount > 0
                    ? `Merged ${removedCount} near-duplicate swatches`
                    : 'No duplicate swatches found'
                );
              }}
              className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
            >
              <Merge className="w-3.5 h-3.5" />
              Merge Near-Duplicates
            </button>
            <button
              type="button"
              onClick={() => onSnapToPalette(scope)}
              className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Snap {scope === 'selected' ? 'Selected' : 'All'} to Palette
            </button>
          </div>

          {/* Scene Color Usage */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--vxl-text-primary)]">
                Scene Color Usage ({audit.sceneColors.length} unique colors)
              </span>
              <span className="font-mono text-[var(--vxl-text-muted)]">
                {audit.totalVoxels.toLocaleString()} total voxels
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-52 overflow-y-auto pr-1">
              {audit.sceneColors.slice(0, 60).map((sc) => (
                <button
                  key={sc.hex}
                  type="button"
                  title="Click to pick as 'From' color"
                  onClick={() => setFromColor(sc.hex)}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-white/20 shrink-0"
                      style={{ backgroundColor: sc.hex }}
                    />
                    <span className="font-mono truncate">{sc.hex.toUpperCase()}</span>
                  </span>
                  <span className="font-mono text-[var(--vxl-text-muted)]">
                    {sc.count.toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
