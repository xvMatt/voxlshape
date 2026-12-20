import React, { useMemo, useState } from 'react';
import { CustomColorInput } from './CustomColorInput';
import { MinecraftExportCard } from './MinecraftExportCard';
import {
  X,
  Upload,
  Box,
  Image as ImageIcon,
  Download,
  Grid,
  Layers,
  Code2,
  Copy,
  Check,
  FileText,
  ArrowRight,
  Archive,
  AlertTriangle,
  Package,
} from 'lucide-react';
import { ShapeGroup, VoxelModel } from '../types/voxel';
import {
  convertHeightmapToVoxels,
  exportGreedyMeshToGLTF,
  exportGreedyMeshToOBJ,
  exportSliceBlueprintsZip,
  voxelizeMeshFile,
} from '../engine/advancedImportExport';
import {
  buildZipArchive,
  parseMagicaVoxelBuffer,
  sanitizeVoxFilename,
} from '../engine/ioFormats';
import {
  exportModelToVxls,
  exportModelToVxlsAsync,
  generateGodotImportPluginFiles,
  generateGodotLoaderScript,
  generateVxlsSpecMarkdown,
  GODOT_USAGE_SNIPPET,
  inspectVxlsBuffer,
  parseVxlsBufferAsync,
  VxlsInspectStats,
} from '../engine/vxlsFormat';

export type ImportExportStudioTab = 'voxelize' | 'heightmap' | 'game_export' | 'vxls';

interface ImportExportStudioModalProps {
  isOpen: boolean;
  initialTab?: ImportExportStudioTab;
  model: VoxelModel;
  activeColor: string;
  onClose: () => void;
  onInsertVoxelsAsShape: (name: string, voxels: Record<string, string>) => void;
  onImportVxlsModel?: (model: VoxelModel, mode: 'replace' | 'insert') => void;
  onExportSpriteSheet: (dirs: 4 | 8, ortho: boolean) => Promise<void>;
  onNotify: (msg: string) => void;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

interface ConvertedVoxEntry {
  id: string;
  sourceName: string;
  outputName: string;
  sourceBytes: number;
  vxlsBuffer: ArrayBuffer;
  stats: VxlsInspectStats;
  model: VoxelModel;
}

export const ImportExportStudioModal: React.FC<ImportExportStudioModalProps> = ({
  isOpen,
  initialTab = 'voxelize',
  model,
  activeColor,
  onClose,
  onInsertVoxelsAsShape,
  onImportVxlsModel,
  onExportSpriteSheet,
  onNotify,
}) => {
  const [tab, setTab] = useState<ImportExportStudioTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [vxlsImportMode, setVxlsImportMode] = useState<'replace' | 'insert'>('replace');
  const [vxlsCompress, setVxlsCompress] = useState(true);
  const [vxlsCompressedBytes, setVxlsCompressedBytes] = useState<number | null>(null);
  const [voxWrapGroup, setVoxWrapGroup] = useState(true);
  const [voxTagsDraft, setVoxTagsDraft] = useState('');
  const [convertedVoxList, setConvertedVoxList] = useState<ConvertedVoxEntry[]>([]);

  React.useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setErrorMsg(null);
    }
  }, [isOpen, initialTab]);

  const vxlsStats = useMemo(() => {
    if (!isOpen || tab !== 'vxls') return null;
    try {
      const buf = exportModelToVxls(model);
      return inspectVxlsBuffer(buf);
    } catch {
      return null;
    }
  }, [isOpen, tab, model]);

  React.useEffect(() => {
    if (!isOpen || tab !== 'vxls' || !vxlsCompress) {
      setVxlsCompressedBytes(null);
      return;
    }
    let cancelled = false;
    exportModelToVxlsAsync(model, { compress: true })
      .then((buf) => {
        if (!cancelled) setVxlsCompressedBytes(buf.byteLength);
      })
      .catch(() => {
        if (!cancelled) setVxlsCompressedBytes(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, tab, vxlsCompress, model]);

  // Mesh voxelizer settings
  const [meshRes, setMeshRes] = useState(32);
  const [solidFill, setSolidFill] = useState(true);

  // Heightmap settings
  const [hmWidth, setHmWidth] = useState(40);
  const [hmDepth, setHmDepth] = useState(40);
  const [hmHeight, setHmHeight] = useState(18);
  const [hmInvert, setHmInvert] = useState(false);
  const [hmSolid, setHmSolid] = useState(true);
  const [hmLow, setHmLow] = useState('#2b4c7e');
  const [hmMid, setHmMid] = useState('#5a8f49');
  const [hmHigh, setHmHigh] = useState('#e2e8f0');

  // Game export settings
  const [bakeAO, setBakeAO] = useState(true);
  const [spriteDirs, setSpriteDirs] = useState<4 | 8>(8);
  const [spriteOrtho, setSpriteOrtho] = useState(true);

  if (!isOpen) return null;

  const handleMeshUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const voxels = await voxelizeMeshFile(file, {
        resolution: meshRes,
        solidFill,
        defaultColor: activeColor,
      });
      const count = Object.keys(voxels).length;
      if (count === 0) throw new Error('No voxels generated from this mesh.');
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      onInsertVoxelsAsShape(`${cleanName} (Voxelized)`, voxels);
      onNotify(`Voxelized "${cleanName}" (${count.toLocaleString()} voxels)`);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to voxelize mesh.');
    } finally {
      setBusy(false);
    }
  };

  const handleHeightmapUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const voxels = await convertHeightmapToVoxels(file, {
        width: hmWidth,
        depth: hmDepth,
        maxHeight: hmHeight,
        invert: hmInvert,
        lowColor: hmLow,
        midColor: hmMid,
        highColor: hmHigh,
        solidColumn: hmSolid,
      });
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      onInsertVoxelsAsShape(`${cleanName} (Heightmap)`, voxels);
      onNotify(`Imported heightmap "${cleanName}"`);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import heightmap.');
    } finally {
      setBusy(false);
    }
  };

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
            <Box className="w-4 h-4 text-[var(--vxl-accent-soft)]" />
            <h2 className="text-sm font-semibold text-[var(--vxl-text-primary)]">
              Voxelizer, Heightmap & Game Exports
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

        <div className="px-4 py-2 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-base)] flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'vxls', label: '.vxls Format (Godot)', icon: Code2 },
              { id: 'voxelize', label: '3D Mesh Voxelizer', icon: Box },
              { id: 'heightmap', label: 'Heightmap Import', icon: ImageIcon },
              { id: 'game_export', label: 'Game-Ready & Sheets', icon: Grid },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setErrorMsg(null);
                }}
                className={`h-7 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  tab === t.id
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {errorMsg && (
            <div className="px-3 py-2 rounded-md bg-[#3b1c22] border border-red-500/40 text-xs text-[#fca5a5]">
              {errorMsg}
            </div>
          )}

          {tab === 'voxelize' && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--vxl-text-muted)]">
                Upload any 3D mesh (<strong>.obj</strong>, <strong>.stl</strong>,{' '}
                <strong>.glb</strong>, or <strong>.gltf</strong>) to convert it into a crisp voxel
                shape directly in your browser.
              </p>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--vxl-text-secondary)]">Max Resolution (longest axis)</span>
                  <span className="font-mono text-[var(--vxl-text-primary)]">{meshRes} voxels</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={72}
                  value={meshRes}
                  onChange={(e) => setMeshRes(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <label className="flex items-center justify-between text-xs text-[var(--vxl-text-secondary)] cursor-pointer select-none">
                <span>Solid interior fill (watertight flood-fill)</span>
                <input
                  type="checkbox"
                  checked={solidFill}
                  onChange={(e) => setSolidFill(e.target.checked)}
                  className="accent-[var(--vxl-accent)] w-4 h-4"
                />
              </label>

              <label
                className={`flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-[var(--vxl-border-strong)] bg-[var(--vxl-bg-base)] hover:border-[var(--vxl-accent)] transition-colors cursor-pointer ${
                  busy ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <Upload className="w-6 h-6 text-[var(--vxl-accent-soft)]" />
                <span className="text-xs font-medium text-[var(--vxl-text-primary)]">
                  {busy ? 'Voxelizing 3D mesh...' : 'Choose .OBJ, .STL, .GLB, or .GLTF file'}
                </span>
                <input
                  type="file"
                  accept=".obj,.stl,.glb,.gltf"
                  onChange={handleMeshUpload}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {tab === 'heightmap' && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--vxl-text-muted)]">
                Turn any grayscale PNG or JPG heightmap into 3D voxel terrain or relief artwork.
              </p>

              <div className="grid grid-cols-3 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--vxl-text-muted)]">Width</span>
                  <input
                    type="number"
                    min={4}
                    max={128}
                    value={hmWidth}
                    onChange={(e) => setHmWidth(Number(e.target.value) || 32)}
                    className="w-full h-8 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] font-mono text-[var(--vxl-text-primary)]"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--vxl-text-muted)]">Depth</span>
                  <input
                    type="number"
                    min={4}
                    max={128}
                    value={hmDepth}
                    onChange={(e) => setHmDepth(Number(e.target.value) || 32)}
                    className="w-full h-8 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] font-mono text-[var(--vxl-text-primary)]"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--vxl-text-muted)]">Max Height</span>
                  <input
                    type="number"
                    min={2}
                    max={64}
                    value={hmHeight}
                    onChange={(e) => setHmHeight(Number(e.target.value) || 16)}
                    className="w-full h-8 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] font-mono text-[var(--vxl-text-primary)]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <label className="flex items-center justify-between px-2.5 h-8 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)]">
                  <span>Low</span>
                  <CustomColorInput value={hmLow} onChange={(e) => setHmLow(e.target.value)} className="w-5 h-5 cursor-pointer" />
                </label>
                <label className="flex items-center justify-between px-2.5 h-8 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)]">
                  <span>Mid</span>
                  <CustomColorInput value={hmMid} onChange={(e) => setHmMid(e.target.value)} className="w-5 h-5 cursor-pointer" />
                </label>
                <label className="flex items-center justify-between px-2.5 h-8 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)]">
                  <span>Peak</span>
                  <CustomColorInput value={hmHigh} onChange={(e) => setHmHigh(e.target.value)} className="w-5 h-5 cursor-pointer" />
                </label>
              </div>

              <div className="flex items-center gap-5 text-xs text-[var(--vxl-text-secondary)]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={hmSolid} onChange={(e) => setHmSolid(e.target.checked)} className="accent-[var(--vxl-accent)] w-4 h-4" />
                  <span>Solid columns</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={hmInvert} onChange={(e) => setHmInvert(e.target.checked)} className="accent-[var(--vxl-accent)] w-4 h-4" />
                  <span>Invert brightness</span>
                </label>
              </div>

              <label
                className={`flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-[var(--vxl-border-strong)] bg-[var(--vxl-bg-base)] hover:border-[var(--vxl-accent)] transition-colors cursor-pointer ${
                  busy ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <ImageIcon className="w-6 h-6 text-[var(--vxl-accent-soft)]" />
                <span className="text-xs font-medium text-[var(--vxl-text-primary)]">
                  {busy ? 'Generating heightmap voxels...' : 'Choose PNG / JPG heightmap image'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleHeightmapUpload}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {tab === 'game_export' && (
            <div className="space-y-4">
              {/* Greedy-meshed game exports */}
              <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                      Game-Ready Optimized Mesh (Greedy Meshed)
                    </h3>
                    <p className="text-[11px] text-[var(--vxl-text-muted)]">
                      Merged flat faces for far fewer triangles in Blender, Unity, Godot, or Roblox.
                    </p>
                  </div>
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={bakeAO}
                      onChange={(e) => setBakeAO(e.target.checked)}
                      className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
                    />
                    Bake AO
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const blob = await exportGreedyMeshToGLTF(model, true, bakeAO);
                        downloadBlob(blob, `${sanitizeVoxFilename(model.name, 'model')}_optimized.glb`);
                        onNotify('Exported greedy-meshed GLB');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="h-8 px-3 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Greedy .GLB
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const obj = exportGreedyMeshToOBJ(model, bakeAO);
                      downloadBlob(
                        new Blob([obj], { type: 'text/plain' }),
                        `${sanitizeVoxFilename(model.name, 'model')}_optimized.obj`
                      );
                      onNotify('Exported greedy-meshed OBJ with vertex colors');
                    }}
                    className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Greedy .OBJ
                  </button>
                </div>
              </div>

              {/* Sprite Sheet Export */}
              <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-3">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                    Isometric / Turntable Sprite Sheet (.PNG)
                  </h3>
                  <p className="text-[11px] text-[var(--vxl-text-muted)]">
                    Transparent multi-angle sprite strip ready for 2D/retro games.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div className="inline-flex p-0.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)]">
                    {([4, 8] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSpriteDirs(d)}
                        className={`h-6 px-2.5 rounded text-xs cursor-pointer ${
                          spriteDirs === d
                            ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                            : 'text-[var(--vxl-text-muted)]'
                        }`}
                      >
                        {d} Directions
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={spriteOrtho}
                      onChange={(e) => setSpriteOrtho(e.target.checked)}
                      className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
                    />
                    Orthographic
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onExportSpriteSheet(spriteDirs, spriteOrtho);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer ml-auto"
                  >
                    <Grid className="w-3.5 h-3.5" />
                    Export Sprite Sheet
                  </button>
                </div>
              </div>

              {/* Minecraft Schematic (.litematic / .schem) */}
              <MinecraftExportCard
                model={model}
                onDownloadBlob={downloadBlob}
                onNotify={onNotify}
                onError={setErrorMsg}
              />

              {/* Layered Blueprint Slice ZIP */}
              <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                    Layered Build Blueprints (.ZIP)
                  </h3>
                  <p className="text-[11px] text-[var(--vxl-text-muted)]">
                    Bottom-up horizontal Y-layer PNG guides for Minecraft / LEGO building.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setErrorMsg(null);
                    try {
                      const { blob, layerCount } = await exportSliceBlueprintsZip(
                        model.shapes,
                        model.name
                      );
                      downloadBlob(blob, `${sanitizeVoxFilename(model.name, 'model')}_layers.zip`);
                      onNotify(`Exported ${layerCount} layer blueprints (.zip)`);
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Export Layers ZIP
                </button>
              </div>
            </div>
          )}

          {tab === 'vxls' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  Hybrid binary scene format (<strong>.vxls v1</strong>): 16-byte header + UTF-8
                  JSON manifest + packed binary voxel payload (8 bytes/voxel, deduplicated across
                  linked instances). Preserves nested groups, explicit pivots, finishes, tags, and
                  custom key-value properties for code-driven manipulation and animation.
                </p>
              </div>

              {/* Live Stats Card */}
              {vxlsStats && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-xs">
                    <div>
                      <div className="text-[10px] text-[var(--vxl-text-muted)]">
                        {vxlsCompress && vxlsCompressedBytes !== null ? 'Size (gzip)' : 'Binary Size'}
                      </div>
                      <div className="font-mono font-semibold text-[var(--vxl-text-primary)]">
                        {(() => {
                          const shown =
                            vxlsCompress && vxlsCompressedBytes !== null
                              ? vxlsCompressedBytes
                              : vxlsStats.totalBytes;
                          const pct =
                            vxlsCompress &&
                            vxlsCompressedBytes !== null &&
                            vxlsStats.totalBytes > 0
                              ? Math.round((1 - vxlsCompressedBytes / vxlsStats.totalBytes) * 100)
                              : 0;
                          return (
                            <>
                              {(shown / 1024).toFixed(shown < 1024 ? 2 : 1)} KB
                              {pct > 0 && (
                                <span className="ml-1 text-[10px] font-normal text-emerald-400">
                                  -{pct}%
                                </span>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--vxl-text-muted)]">Manifest / Raw Payload</div>
                      <div className="font-mono text-[var(--vxl-text-secondary)]">
                        {(vxlsStats.manifestBytes / 1024).toFixed(1)} /{' '}
                        {(vxlsStats.rawPayloadBytes / 1024).toFixed(1)} KB
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--vxl-text-muted)]">Groups / Shapes</div>
                      <div className="font-mono text-[var(--vxl-text-secondary)]">
                        {vxlsStats.groupCount} / {vxlsStats.shapeCount}
                        {vxlsStats.uniquePayloadCount !== vxlsStats.shapeCount
                          ? ` (${vxlsStats.uniquePayloadCount} uniq)`
                          : ''}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--vxl-text-muted)]">Palette / Tagged</div>
                      <div className="font-mono text-[var(--vxl-text-secondary)]">
                        {vxlsStats.paletteCount} / {vxlsStats.taggedCount}
                      </div>
                    </div>
                  </div>

                  {vxlsStats.warnings.length > 0 && (
                    <div className="px-3 py-2 rounded-md bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-200 space-y-0.5">
                      {vxlsStats.warnings.map((w, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Primary Export & Import Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-accent-border)] space-y-2.5 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div>
                      <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                        Export Current Scene (.vxls)
                      </h3>
                      <p className="text-[11px] text-[var(--vxl-text-muted)] mt-0.5">
                        Saves groups, shapes, pivots, rotations, scales, tags, props, palette finishes & alpha.
                      </p>
                    </div>
                    <label className="flex items-center gap-1.5 text-[11px] text-[var(--vxl-text-secondary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={vxlsCompress}
                        onChange={(e) => setVxlsCompress(e.target.checked)}
                        className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
                      />
                      Compress payload (gzip, flags=1)
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const buf = await exportModelToVxlsAsync(model, { compress: vxlsCompress });
                        const blob = new Blob([buf], { type: 'application/octet-stream' });
                        const fname = `${sanitizeVoxFilename(model.name, 'model')}.vxls`;
                        downloadBlob(blob, fname);
                        onNotify(`Exported ${fname} (${(buf.byteLength / 1024).toFixed(1)} KB)`);
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'Failed to export .vxls file.'
                        );
                      }
                    }}
                    className="h-8 px-3 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export .vxls
                  </button>
                </div>

                <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-2.5 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                        Import .vxls Scene
                      </h3>
                      <p className="text-[11px] text-[var(--vxl-text-muted)] mt-0.5">
                        Load a binary .vxls with nested groups and metadata.
                      </p>
                    </div>
                    <div className="inline-flex p-0.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] shrink-0">
                      {(['replace', 'insert'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setVxlsImportMode(m)}
                          className={`h-5 px-2 rounded text-[10px] font-medium cursor-pointer capitalize ${
                            vxlsImportMode === m
                              ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                              : 'text-[var(--vxl-text-muted)]'
                          }`}
                        >
                          {m === 'replace' ? 'Open' : 'Insert'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {vxlsImportMode === 'replace' ? 'Open .vxls File' : 'Insert .vxls File'}
                    <input
                      type="file"
                      accept=".vxls"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setErrorMsg(null);
                        try {
                          const buf = await file.arrayBuffer();
                          const parsed = await parseVxlsBufferAsync(buf);
                          if (onImportVxlsModel) {
                            onImportVxlsModel(parsed, vxlsImportMode);
                          }
                          onClose();
                        } catch (err) {
                          setErrorMsg(
                            err instanceof Error ? err.message : 'Failed to parse .vxls file.'
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* .vox -> .vxls Converter (Single & Batch) */}
              <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)] flex items-center gap-1.5">
                      <span>Convert</span>
                      <span className="font-mono text-[var(--vxl-accent-soft)]">.vox</span>
                      <ArrowRight className="w-3 h-3 text-[var(--vxl-text-muted)]" />
                      <span className="font-mono text-[var(--vxl-accent-soft)]">.vxls</span>
                    </h3>
                    <p className="text-[11px] text-[var(--vxl-text-muted)] mt-0.5">
                      Converts MagicaVoxel <span className="font-mono">nGRP</span> nested groups, <span className="font-mono">_r</span> rotations, <span className="font-mono">MATL</span> materials, alpha, and palette into Y-up binary <span className="font-mono">.vxls</span>.
                    </p>
                  </div>
                  <label className="h-7 px-3 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-[11px] font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1.5 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    Choose .vox file(s)
                    <input
                      type="file"
                      accept=".vox"
                      multiple
                      className="hidden"
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []);
                        e.target.value = '';
                        if (files.length === 0) return;
                        setErrorMsg(null);
                        setBusy(true);
                        try {
                          const starterTags = Array.from(
                            new Set(
                              voxTagsDraft
                                .split(',')
                                .map((t) => t.trim())
                                .filter(Boolean)
                            )
                          );
                          const usedNames = new Map<string, number>();
                          const results: ConvertedVoxEntry[] = [];
                          for (let i = 0; i < files.length; i++) {
                            const file = files[i];
                            const rawBuf = await file.arrayBuffer();
                            const parsed = parseMagicaVoxelBuffer(rawBuf, file.name);
                            const baseName = file.name.replace(/\.vox$/i, '');
                            const safeBase = sanitizeVoxFilename(baseName, `model_${i + 1}`);
                            const seenCount = usedNames.get(safeBase) || 0;
                            usedNames.set(safeBase, seenCount + 1);
                            const outputName =
                              seenCount === 0
                                ? `${safeBase}.vxls`
                                : `${safeBase}_${seenCount + 1}.vxls`;

                            let groups: ShapeGroup[] = parsed.groups ? [...parsed.groups] : [];
                            let shapes = parsed.shapes.map((s) =>
                              starterTags.length > 0
                                ? { ...s, tags: Array.from(new Set([...(s.tags || []), ...starterTags])) }
                                : s
                            );
                            if (voxWrapGroup && shapes.length > 1) {
                              const rootGroupId = `grp_vox_${Date.now()}_${i}`;
                              groups = [
                                {
                                  id: rootGroupId,
                                  name: parsed.name || baseName,
                                  visible: true,
                                  locked: false,
                                  collapsed: false,
                                  tags: starterTags.length > 0 ? [...starterTags] : undefined,
                                },
                                ...groups,
                              ];
                              shapes = shapes.map((s) =>
                                s.groupId ? s : { ...s, groupId: rootGroupId }
                              );
                            }

                            const convertedModel: VoxelModel = {
                              ...parsed,
                              name: baseName,
                              groups,
                              shapes,
                            };
                            const vxlsBuffer = await exportModelToVxlsAsync(convertedModel, {
                              compress: vxlsCompress,
                            });
                            const stats = inspectVxlsBuffer(vxlsBuffer);
                            results.push({
                              id: `${safeBase}_${Date.now()}_${i}`,
                              sourceName: file.name,
                              outputName,
                              sourceBytes: rawBuf.byteLength,
                              vxlsBuffer,
                              stats,
                              model: convertedModel,
                            });
                          }
                          setConvertedVoxList(results);
                          if (results.length === 1) {
                            onNotify(
                              `Converted ${results[0].sourceName} → ${results[0].outputName} (${(
                                results[0].stats.totalBytes / 1024
                              ).toFixed(1)} KB)`
                            );
                          } else {
                            onNotify(`Converted ${results.length} .vox files to .vxls`);
                          }
                        } catch (err) {
                          setErrorMsg(
                            err instanceof Error ? err.message : 'Failed to convert .vox file.'
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                    />
                  </label>
                </div>

                {/* Conversion Options */}
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--vxl-text-secondary)]">
                  <label className="flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={voxWrapGroup}
                      onChange={(e) => setVoxWrapGroup(e.target.checked)}
                      className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
                    />
                    Wrap multi-shape .vox in root group
                  </label>
                  <label className="flex items-center gap-1.5 flex-1 min-w-[180px]">
                    <span className="text-[var(--vxl-text-muted)] whitespace-nowrap">Tags:</span>
                    <input
                      type="text"
                      value={voxTagsDraft}
                      onChange={(e) => setVoxTagsDraft(e.target.value)}
                      placeholder="prop, imported (optional)"
                      className="flex-1 min-w-0 h-6 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] text-[11px] font-mono text-[var(--vxl-text-primary)] placeholder:text-[var(--vxl-text-muted)] focus:outline-none focus:border-[var(--vxl-accent)]"
                    />
                  </label>
                </div>

                {/* Converted Output List */}
                {convertedVoxList.length > 0 && (
                  <div className="space-y-2 pt-1 border-t border-[var(--vxl-border-subtle)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[var(--vxl-text-secondary)]">
                        Ready: {convertedVoxList.length} file
                        {convertedVoxList.length === 1 ? '' : 's'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {convertedVoxList.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const zipBytes = buildZipArchive(
                                convertedVoxList.map((item) => ({
                                  name: item.outputName,
                                  data: new Uint8Array(item.vxlsBuffer),
                                }))
                              );
                              downloadBlob(
                                new Blob([zipBytes.slice()], { type: 'application/zip' }),
                                'converted_vxls.zip'
                              );
                              onNotify(
                                `Downloaded ${convertedVoxList.length} .vxls files (converted_vxls.zip)`
                              );
                            }}
                            className="h-6 px-2.5 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-[10px] font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1 cursor-pointer"
                          >
                            <Archive className="w-3 h-3" />
                            Download All (.zip)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConvertedVoxList([])}
                          className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {convertedVoxList.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-md bg-[var(--vxl-bg-surface)] border border-[var(--vxl-border-subtle)] text-[11px]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-mono font-semibold text-[var(--vxl-text-primary)] truncate">
                              {item.outputName}
                            </div>
                            <div className="text-[10px] font-mono text-[var(--vxl-text-muted)]">
                              {(item.sourceBytes / 1024).toFixed(1)} KB .vox →{' '}
                              {(item.stats.totalBytes / 1024).toFixed(1)} KB .vxls
                              {item.stats.compressed ? ' (gzip)' : ''} ·{' '}
                              {item.stats.groupCount > 0
                                ? `${item.stats.groupCount} grp · `
                                : ''}
                              {item.stats.shapeCount} shape{item.stats.shapeCount === 1 ? '' : 's'} ·{' '}
                              {item.stats.voxelCount.toLocaleString()} vox ·{' '}
                              {item.stats.paletteCount} colors
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                downloadBlob(
                                  new Blob([item.vxlsBuffer], { type: 'application/octet-stream' }),
                                  item.outputName
                                );
                                onNotify(`Downloaded ${item.outputName}`);
                              }}
                              className="h-6 px-2 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-[10px] font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              .vxls
                            </button>
                            {onImportVxlsModel && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onImportVxlsModel(item.model, 'replace');
                                    onClose();
                                  }}
                                  className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] text-[var(--vxl-text-primary)] cursor-pointer"
                                >
                                  Open
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onImportVxlsModel(item.model, 'insert');
                                    onClose();
                                  }}
                                  className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] cursor-pointer"
                                >
                                  Insert
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Godot 4 SDK, Native Import Plugin & Spec Downloads */}
              <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-3">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                    Godot 4 Import Plugin, Runtime Loader & Spec
                  </h3>
                  <p className="text-[11px] text-[var(--vxl-text-muted)] mt-0.5">
                    Install <span className="font-mono">addons/vxls/</span> to import <span className="font-mono">.vxls</span> natively as pre-built <span className="font-mono">.scn</span> scenes — with greedy meshing, GPU palette shader, gzip, CoW instances, unique paths, auto-rebuilding collision, and bouncing debris.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const enc = new TextEncoder();
                      const { pluginCfg, editorPluginGd, importPluginGd } =
                        generateGodotImportPluginFiles();
                      const loaderGd = generateGodotLoaderScript();
                      const zipBytes = buildZipArchive([
                        { name: 'addons/vxls/plugin.cfg', data: enc.encode(pluginCfg) },
                        { name: 'addons/vxls/vxls_editor_plugin.gd', data: enc.encode(editorPluginGd) },
                        { name: 'addons/vxls/vxls_import_plugin.gd', data: enc.encode(importPluginGd) },
                        { name: 'addons/vxls/vxls_loader.gd', data: enc.encode(loaderGd) },
                      ]);
                      downloadBlob(
                        new Blob([zipBytes.slice()], { type: 'application/zip' }),
                        'godot_vxls_plugin.zip'
                      );
                      onNotify('Downloaded Godot 4 import plugin (godot_vxls_plugin.zip)');
                    }}
                    className="h-8 px-3 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Package className="w-3.5 h-3.5" />
                    Download Godot Plugin (.zip)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const script = generateGodotLoaderScript();
                      downloadBlob(new Blob([script], { type: 'text/plain' }), 'vxls_loader.gd');
                      onNotify('Downloaded Godot 4 loader (vxls_loader.gd)');
                    }}
                    className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-accent-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
                    vxls_loader.gd
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const md = generateVxlsSpecMarkdown();
                      downloadBlob(new Blob([md], { type: 'text/markdown' }), 'VXLS_SPEC.md');
                      onNotify('Downloaded VXLS_SPEC.md');
                    }}
                    className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    VXLS_SPEC.md
                  </button>
                </div>
              </div>

              {/* Quick-Start GDScript Snippet */}
              <div className="rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)]">
                  <span className="text-[11px] font-semibold text-[var(--vxl-text-secondary)]">
                    Godot 4 Quick-Start (GDScript)
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(GODOT_USAGE_SNIPPET);
                        setCopiedSnippet(true);
                        onNotify('Copied GDScript quick-start snippet');
                        window.setTimeout(() => setCopiedSnippet(false), 1800);
                      } catch {
                        setErrorMsg('Clipboard access blocked by browser.');
                      }
                    }}
                    className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] font-medium text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
                  >
                    {copiedSnippet ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 text-[11px] leading-relaxed font-mono text-[var(--vxl-text-secondary)] overflow-x-auto max-h-56">
                  {GODOT_USAGE_SNIPPET}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
