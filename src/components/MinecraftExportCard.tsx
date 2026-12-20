import React, { useMemo, useState } from 'react';
import { Download, Blocks, Eye, EyeOff } from 'lucide-react';
import { VoxelModel } from '../types/voxel';
import { sanitizeVoxFilename } from '../engine/ioFormats';
import { MinecraftPaletteSet } from '../engine/minecraftBlocks';
import {
  convertModelToMinecraftBlocks,
  exportModelToMinecraftSchematic,
  MINECRAFT_VERSIONS,
  MinecraftSchematicFormat,
} from '../engine/minecraftExport';

interface MinecraftExportCardProps {
  model: VoxelModel;
  onDownloadBlob: (blob: Blob, filename: string) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const PALETTE_PRESETS: Array<{ id: MinecraftPaletteSet; label: string }> = [
  { id: 'all', label: 'All Blocks' },
  { id: 'stone_natural', label: 'Stone & Wood' },
  { id: 'concrete', label: 'Concrete' },
  { id: 'wool', label: 'Wool' },
  { id: 'terracotta', label: 'Terracotta' },
];

export const MinecraftExportCard: React.FC<MinecraftExportCardProps> = ({
  model,
  onDownloadBlob,
  onNotify,
  onError,
}) => {
  const [format, setFormat] = useState<MinecraftSchematicFormat>('litematic');
  const [dataVersion, setDataVersion] = useState<number>(MINECRAFT_VERSIONS[0].dataVersion);
  const [paletteSet, setPaletteSet] = useState<MinecraftPaletteSet>('all');
  const [avoidGravity, setAvoidGravity] = useState(true);
  const [useGlass, setUseGlass] = useState(true);
  const [useLights, setUseLights] = useState(true);
  const [showPreview, setShowPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const preview = useMemo(() => {
    if (!showPreview) return null;
    try {
      return convertModelToMinecraftBlocks(model, {
        paletteSet,
        dataVersion,
        avoidGravity,
        useGlassForTransparent: useGlass,
        useLightsForEmissive: useLights,
      });
    } catch {
      return null;
    }
  }, [showPreview, model, paletteSet, dataVersion, avoidGravity, useGlass, useLights]);

  const handleExport = async (overrideFormat?: MinecraftSchematicFormat) => {
    const fmt = overrideFormat || format;
    setBusy(true);
    setLocalError(null);
    setProgress({ pct: 5, label: 'Starting…' });
    onError(null);
    try {
      const { blob, ext, summary } = await exportModelToMinecraftSchematic(model, {
        format: fmt,
        paletteSet,
        dataVersion,
        avoidGravity,
        useGlassForTransparent: useGlass,
        useLightsForEmissive: useLights,
        author: 'voxlshape',
        onProgress: (pct, label) => setProgress({ pct, label }),
      });
      const base = sanitizeVoxFilename(model.name, 'model');
      onDownloadBlob(blob, `${base}.${ext}`);
      onNotify(
        `Exported ${summary.totalBlocks.toLocaleString()} blocks (${summary.uniqueBlocks} types) as .${ext}`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Minecraft schematic export failed.';
      setLocalError(msg);
      onError(msg);
    } finally {
      setBusy(false);
      window.setTimeout(() => setProgress(null), 500);
    }
  };

  return (
    <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)] flex items-center gap-1.5">
            <Blocks className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
            Minecraft Schematic (.litematic / .schem)
          </h3>
          <p className="text-[11px] text-[var(--vxl-text-muted)]">
            Maps each voxel to its closest Minecraft block using perceptual CIELAB color matching.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPreview((p) => !p)}
          className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] text-[var(--vxl-text-secondary)] flex items-center gap-1 shrink-0 cursor-pointer"
        >
          {showPreview ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          {showPreview ? 'Hide Blocks' : 'Preview Blocks'}
        </button>
      </div>

      {/* Format + Target MC Version */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div className="space-y-1">
          <span className="text-[10px] uppercase tracking-wider text-[var(--vxl-text-muted)]">
            Format
          </span>
          <div className="inline-flex w-full p-0.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)]">
            <button
              type="button"
              onClick={() => setFormat('litematic')}
              className={`flex-1 h-6 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                format === 'litematic'
                  ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                  : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-secondary)]'
              }`}
            >
              .litematic (Litematica)
            </button>
            <button
              type="button"
              onClick={() => setFormat('schem')}
              className={`flex-1 h-6 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                format === 'schem'
                  ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                  : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-secondary)]'
              }`}
            >
              .schem (WorldEdit)
            </button>
          </div>
        </div>

        <label className="space-y-1">
          <span className="text-[10px] uppercase tracking-wider text-[var(--vxl-text-muted)] block">
            Minecraft Version
          </span>
          <select
            value={dataVersion}
            onChange={(e) => setDataVersion(Number(e.target.value))}
            className="w-full h-7 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px] text-[var(--vxl-text-primary)] focus:outline-none focus:border-[var(--vxl-accent)]"
          >
            {MINECRAFT_VERSIONS.map((v) => (
              <option key={v.id} value={v.dataVersion}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Block Palette Preset */}
      <div className="space-y-1">
        <span className="text-[10px] uppercase tracking-wider text-[var(--vxl-text-muted)] block">
          Block Palette
        </span>
        <div className="flex flex-wrap gap-1">
          {PALETTE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPaletteSet(p.id)}
              className={`h-6 px-2.5 rounded text-[10px] font-medium border cursor-pointer transition-colors ${
                paletteSet === p.id
                  ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
                  : 'bg-[var(--vxl-bg-control)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Options */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[var(--vxl-text-secondary)]">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={avoidGravity}
            onChange={(e) => setAvoidGravity(e.target.checked)}
            className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
          />
          No gravity blocks (sand/gravel)
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={useGlass}
            onChange={(e) => setUseGlass(e.target.checked)}
            className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
          />
          Glass for transparent
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={useLights}
            onChange={(e) => setUseLights(e.target.checked)}
            className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
          />
          Light blocks for emissive
        </label>
      </div>

      {/* Matched Block Preview */}
      {showPreview && preview && (
        <div className="p-2.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] space-y-2">
          <div className="flex items-center justify-between text-[10px] text-[var(--vxl-text-muted)]">
            <span>
              Size: <strong className="text-[var(--vxl-text-primary)] font-mono">{preview.width}×{preview.height}×{preview.length}</strong>
            </span>
            <span>
              <strong className="text-[var(--vxl-text-primary)] font-mono">{preview.totalBlocks.toLocaleString()}</strong> blocks ·{' '}
              <strong className="text-[var(--vxl-text-primary)] font-mono">{preview.uniqueBlocks}</strong> types
            </span>
          </div>
          {preview.topBlocks.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
              {preview.topBlocks.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center gap-1.5 px-1.5 py-1 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px] min-w-0"
                  title={`${b.id} ×${b.count}`}
                >
                  <span
                    className="w-3 h-3 rounded-sm border border-black/30 shrink-0"
                    style={{ backgroundColor: b.hex }}
                  />
                  <span className="truncate text-[var(--vxl-text-secondary)]">
                    {b.id.replace('minecraft:', '')}
                  </span>
                  <span className="ml-auto font-mono text-[var(--vxl-text-muted)] shrink-0">
                    {b.count}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-[var(--vxl-text-muted)]">No visible voxels to convert.</p>
          )}
        </div>
      )}

      {/* Inline error message */}
      {localError && (
        <div className="px-2.5 py-1.5 rounded-md bg-[var(--vxl-danger-bg)] border border-[var(--vxl-danger)]/40 text-[11px] text-[var(--vxl-danger)]">
          {localError}
        </div>
      )}

      {/* Export Buttons + Live Progress Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => handleExport()}
          className="h-8 px-3 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] disabled:opacity-50 text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          {busy ? 'Exporting…' : `Export .${format}`}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleExport(format === 'litematic' ? 'schem' : 'litematic')}
          className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] disabled:opacity-50 border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Export .{format === 'litematic' ? 'schem' : 'litematic'}
        </button>
        {progress && (
          <div className="flex-1 min-w-[140px] flex flex-col gap-1 pl-1">
            <div className="flex items-center justify-between text-[10px] text-[var(--vxl-text-muted)]">
              <span className="truncate">{progress.label}</span>
              <span className="font-mono tabular-nums ml-2">{progress.pct}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--vxl-accent)] transition-all duration-150"
                style={{ width: `${Math.max(4, Math.min(100, progress.pct))}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
