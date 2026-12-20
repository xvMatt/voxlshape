import React, { useRef, useState } from 'react';
import {
  X,
  Upload,
  Download,
  Save,
  FolderPlus,
  Trash2,
  Camera,
  FileJson,
  Box,
  Layers,
  Check,
  Archive,
  Printer,
  Film,
  Sparkles,
  Package,
} from 'lucide-react';
import { LibraryModelItem, VoxelModel } from '../types/voxel';
import { MinecraftExportCard } from './MinecraftExportCard';

function downloadBlobLocal(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

interface ModelLibraryModalProps {
  isOpen: boolean;
  initialTab?: 'library' | 'import' | 'export';
  model: VoxelModel;
  currentModelName: string;
  visibleShapeCount: number;
  selectedShapeName: string | null;
  libraryModels: LibraryModelItem[];
  onClose: () => void;
  onSaveCurrentToLibrary: (name: string) => void;
  onInsertModelIntoCurrent: (model: VoxelModel, mergePalette: boolean) => void;
  onOpenModelReplace: (model: VoxelModel) => void;
  onDeleteSavedModel: (id: string) => void;
  onImportFile: (file: File, mode: 'insert' | 'replace', mergePalette: boolean) => Promise<void>;
  onDownloadBlob?: (blob: Blob, filename: string) => void;
  onExportVxls: (onProgress?: (pct: number, label: string) => void) => Promise<void> | void;
  onExportVox: () => void;
  onExportSeparateVoxZip: () => void;
  onExportSelectedShapeVox: () => void;
  onExportObj: () => void;
  onExportGlb: () => Promise<void> | void;
  onExportGltf: () => Promise<void> | void;
  onExportStl: () => void;
  onExportPng: (transparent?: boolean) => void;
  onExportTurntable: () => Promise<void> | void;
}

export const ModelLibraryModal: React.FC<ModelLibraryModalProps> = ({
  isOpen,
  initialTab = 'library',
  model,
  currentModelName,
  visibleShapeCount,
  selectedShapeName,
  libraryModels,
  onClose,
  onSaveCurrentToLibrary,
  onInsertModelIntoCurrent,
  onOpenModelReplace,
  onDeleteSavedModel,
  onImportFile,
  onDownloadBlob,
  onExportVxls,
  onExportVox,
  onExportSeparateVoxZip,
  onExportSelectedShapeVox,
  onExportObj,
  onExportGlb,
  onExportGltf,
  onExportStl,
  onExportPng,
  onExportTurntable,
}) => {
  const [tab, setTab] = useState<'library' | 'import' | 'export'>(initialTab);
  const [saveName, setSaveName] = useState(currentModelName);
  const [mergePalette, setMergePalette] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyExport, setBusyExport] = useState<string | null>(null);
  const [vxlsProgress, setVxlsProgress] = useState<{ pct: number; label: string } | null>(null);
  const insertFileRef = useRef<HTMLInputElement | null>(null);
  const replaceFileRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setSaveName(currentModelName);
    if (isOpen) {
      setTab(initialTab);
    }
  }, [currentModelName, isOpen, initialTab]);

  if (!isOpen) return null;

  const notify = (msg: string) => {
    setErrorMsg(null);
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 2600);
  };

  const handleFilePick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    mode: 'insert' | 'replace'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await onImportFile(file, mode, mergePalette);
      notify(
        mode === 'insert'
          ? `Imported "${file.name}" into current model`
          : `Opened "${file.name}"`
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse model file.');
    }
  };

  const savedModels = libraryModels.filter((m) => m.category === 'Saved');
  const starterModels = libraryModels.filter((m) => m.category === 'Starter');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border)] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-[var(--vxl-border-subtle)] shrink-0">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-6 min-w-0">
            <h2 className="text-sm font-semibold text-[var(--vxl-text-primary)] whitespace-nowrap">
              Models & Export
            </h2>
            <div className="flex items-center gap-1 p-0.5 bg-[var(--vxl-bg-base)] rounded-lg border border-[var(--vxl-border-subtle)]">
              {(
                [
                  { id: 'library', label: 'Library' },
                  { id: 'import', label: 'Import' },
                  { id: 'export', label: 'Export' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 sm:py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    tab === t.id
                      ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                      : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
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

        {/* Status / Error Feedback */}
        {(statusMsg || errorMsg) && (
          <div
            className={`px-5 py-2 text-xs flex items-center gap-2 border-b border-[var(--vxl-border-subtle)] ${
              errorMsg ? 'bg-[#3b1c22] text-[#fca5a5]' : 'bg-[#19332b] text-[#8de3cf]'
            }`}
          >
            {statusMsg && <Check className="w-3.5 h-3.5 shrink-0" />}
            <span>{errorMsg || statusMsg}</span>
          </div>
        )}

        {/* Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {tab === 'library' && (
            <>
              {/* Save Current Model to Library */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                <div className="flex items-center gap-2.5 flex-1 min-w-[240px]">
                  <Save className="w-4 h-4 text-[var(--vxl-accent-soft)] shrink-0" />
                  <input
                    type="text"
                    value={saveName}
                    onChange={(e) => setSaveName(e.target.value)}
                    placeholder="Model name"
                    className="flex-1 h-8 px-2.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-xs text-[var(--vxl-text-primary)] focus:outline-none focus:border-[var(--vxl-accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = saveName.trim() || 'Untitled Model';
                      onSaveCurrentToLibrary(trimmed);
                      notify(`Saved "${trimmed}" to your library`);
                    }}
                    className="h-8 px-3.5 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] whitespace-nowrap cursor-pointer transition-colors"
                  >
                    Save to Library
                  </button>
                </div>

                <label className="flex items-center gap-2 text-xs text-[var(--vxl-text-muted)] cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={mergePalette}
                    onChange={(e) => setMergePalette(e.target.checked)}
                    className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
                  />
                  Merge palette colors when inserting
                </label>
              </div>

              {/* Saved User Models */}
              {savedModels.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">Your Saved Models</h3>
                    <span className="text-xs text-[var(--vxl-text-muted)] font-mono">
                      {savedModels.length} saved locally
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {savedModels.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] overflow-hidden flex flex-col"
                      >
                        <div className="h-28 bg-[#1b2029] relative flex items-center justify-center overflow-hidden">
                          {item.thumbnail ? (
                            <img
                              src={item.thumbnail}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Box className="w-8 h-8 text-[#525b6e]" />
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteSavedModel(item.id)}
                            title="Remove from saved library"
                            className="absolute top-2 right-2 p-1.5 rounded bg-black/60 hover:bg-[#5c1e26] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                          <div>
                            <div className="text-xs font-semibold text-[var(--vxl-text-primary)] truncate">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-[var(--vxl-text-muted)] font-mono mt-0.5">
                              {item.shapeCount} shapes · {item.voxelCount.toLocaleString()} voxels
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onInsertModelIntoCurrent(item.model, mergePalette);
                                onClose();
                              }}
                              className="flex-1 h-7 px-2 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-[11px] font-semibold text-[var(--vxl-text-on-accent)] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <FolderPlus className="w-3 h-3" />
                              Insert Into Scene
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onOpenModelReplace(item.model);
                                onClose();
                              }}
                              className="h-7 px-2.5 rounded bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] text-[11px] font-medium text-[var(--vxl-text-secondary)] cursor-pointer whitespace-nowrap"
                            >
                              Open
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Built-in Starter Models */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">Studio Starter Models</h3>
                  <span className="text-xs text-[var(--vxl-text-muted)]">
                    Insert any multi-shape model directly into your active scene
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {starterModels.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--vxl-text-primary)]">{item.name}</span>
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: item.accentHex }}
                          />
                        </div>
                        <p className="text-[11px] text-[var(--vxl-text-muted)] leading-relaxed">
                          {item.description}
                        </p>
                        <div className="text-[11px] font-mono text-[var(--vxl-text-muted)] pt-0.5">
                          {item.shapeCount} shapes · {item.voxelCount.toLocaleString()} voxels
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onInsertModelIntoCurrent(item.model, mergePalette);
                            onClose();
                          }}
                          className="flex-1 h-7 px-2 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-[11px] font-semibold text-[var(--vxl-text-on-accent)] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <FolderPlus className="w-3 h-3" />
                          Insert Into Scene
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onOpenModelReplace(item.model);
                            onClose();
                          }}
                          className="h-7 px-2.5 rounded bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] text-[11px] font-medium text-[var(--vxl-text-secondary)] cursor-pointer whitespace-nowrap"
                        >
                          Open
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'import' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-[var(--vxl-text-muted)]">
                  Supports native <span className="font-mono text-[var(--vxl-text-primary)]">.vxls</span>, MagicaVoxel <span className="font-mono text-[var(--vxl-text-primary)]">.vox</span>, Minecraft <span className="font-mono text-[var(--vxl-text-primary)]">.litematic / .schem / .schematic</span>, and legacy <span className="font-mono text-[var(--vxl-text-primary)]">.voxlshape.json</span>.
                </p>
                <label className="flex items-center gap-2 text-xs text-[var(--vxl-text-muted)] cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={mergePalette}
                    onChange={(e) => setMergePalette(e.target.checked)}
                    className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
                  />
                  Import palette swatches
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] space-y-3">
                  <div className="w-9 h-9 rounded-lg bg-[var(--vxl-accent-tint)] text-[var(--vxl-accent-soft)] flex items-center justify-center">
                    <FolderPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--vxl-text-primary)]">Import Into Current Model</h3>
                    <p className="text-xs text-[var(--vxl-text-muted)] mt-1 leading-relaxed">
                      Inserts all shapes from another model directly into your active workspace while preserving their exact voxel-grid layout.
                    </p>
                  </div>
                  <input
                    ref={insertFileRef}
                    type="file"
                    accept=".vxls,.json,.voxlshape,.vox,.litematic,.schem,.schematic"
                    onChange={(e) => handleFilePick(e, 'insert')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => insertFileRef.current?.click()}
                    className="w-full h-9 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Choose Model to Insert
                  </button>
                </div>

                <div className="p-5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] space-y-3">
                  <div className="w-9 h-9 rounded-lg bg-[var(--vxl-hover-overlay)] text-[var(--vxl-text-secondary)] flex items-center justify-center">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--vxl-text-primary)]">Open as New Project</h3>
                    <p className="text-xs text-[var(--vxl-text-muted)] mt-1 leading-relaxed">
                      Replaces the active workspace with a saved voxlshape project file or MagicaVoxel model.
                    </p>
                  </div>
                  <input
                    ref={replaceFileRef}
                    type="file"
                    accept=".vxls,.json,.voxlshape,.vox,.litematic,.schem,.schematic"
                    onChange={(e) => handleFilePick(e, 'replace')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => replaceFileRef.current?.click()}
                    className="w-full h-9 rounded-md bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-semibold text-[var(--vxl-text-primary)] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Choose Project File to Open
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'export' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* 1. Native .vxls Project (Default) */}
              <button
                type="button"
                disabled={busyExport !== null}
                onClick={async () => {
                  setBusyExport('vxls');
                  setVxlsProgress({ pct: 8, label: 'Starting .vxls export…' });
                  setErrorMsg(null);
                  try {
                    await onExportVxls((pct, label) => setVxlsProgress({ pct, label }));
                    notify('Exported native .vxls project');
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Failed to export .vxls file.');
                  } finally {
                    setBusyExport(null);
                    window.setTimeout(() => setVxlsProgress(null), 500);
                  }
                }}
                className="p-4 rounded-lg bg-[var(--vxl-bg-elevated)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-accent-border)] disabled:opacity-60 text-left space-y-2 transition-colors cursor-pointer sm:col-span-2"
              >
                <div className="flex items-center justify-between">
                  <Package className="w-5 h-5 text-[var(--vxl-accent-soft)]" />
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--vxl-accent-soft)]">
                    Default Native · .vxls
                  </span>
                </div>
                <div className="text-sm font-semibold text-[var(--vxl-text-primary)]">
                  {busyExport === 'vxls' ? 'Exporting .vxls…' : 'voxlshape Project (.vxls)'}
                </div>
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  Compressed binary native format preserving every separate shape, group, pivot, unlimited bounds, PBR material, animation clip, and color palette.
                </p>
                {vxlsProgress && (
                  <div className="pt-1 space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-[var(--vxl-text-muted)]">
                      <span>{vxlsProgress.label}</span>
                      <span className="font-mono tabular-nums">{vxlsProgress.pct}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--vxl-accent)] transition-all duration-150"
                        style={{ width: `${Math.max(4, Math.min(100, vxlsProgress.pct))}%` }}
                      />
                    </div>
                  </div>
                )}
              </button>

              {/* 2. Combined .vox */}
              <button
                type="button"
                onClick={() => {
                  onExportVox();
                  notify('Exported combined MagicaVoxel .vox file');
                }}
                className="p-4 rounded-lg bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-left space-y-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Box className="w-5 h-5 text-[#f08b49]" />
                  <Download className="w-4 h-4 text-[var(--vxl-text-muted)]" />
                </div>
                <div className="text-sm font-semibold text-[var(--vxl-text-primary)]">
                  MagicaVoxel — Combined (.vox)
                </div>
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  All visible shapes merged into one spec-compliant v150 binary .vox file compatible with MagicaVoxel, Blender, Godot, and Unity.
                </p>
              </button>

              {/* 3. Separate .vox (.zip) */}
              <button
                type="button"
                disabled={visibleShapeCount === 0}
                onClick={() => {
                  onExportSeparateVoxZip();
                  notify(
                    `Exported ${visibleShapeCount} separate .vox file${visibleShapeCount === 1 ? '' : 's'} (.zip)`
                  );
                }}
                className="p-4 rounded-lg bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] disabled:opacity-40 text-left space-y-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Archive className="w-5 h-5 text-[var(--vxl-accent-soft)]" />
                  <span className="text-[10px] font-mono text-[var(--vxl-accent-soft)]">
                    {visibleShapeCount} .vox file{visibleShapeCount === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="text-sm font-semibold text-[var(--vxl-text-primary)]">
                  Every Shape = Separate .vox (.zip)
                </div>
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  Exports each visible shape as its own standalone .vox file named after the shape, bundled cleanly in a single .zip archive.
                </p>
              </button>

              {/* 4. Selected Shape Only (.vox) */}
              <button
                type="button"
                disabled={!selectedShapeName}
                onClick={() => {
                  onExportSelectedShapeVox();
                  notify(`Exported "${selectedShapeName}" as .vox`);
                }}
                className="p-4 rounded-lg bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] disabled:opacity-40 text-left space-y-2 transition-colors cursor-pointer sm:col-span-2"
              >
                <div className="flex items-center justify-between">
                  <Box className="w-5 h-5 text-[#fbbf24]" />
                  <Download className="w-4 h-4 text-[var(--vxl-text-muted)]" />
                </div>
                <div className="text-sm font-semibold text-[var(--vxl-text-primary)] truncate">
                  Selected Shape Only (.vox)
                </div>
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  {selectedShapeName
                    ? `Exports only "${selectedShapeName}" as a standalone spec-compliant .vox file.`
                    : 'Select any shape in the scene to export it as its own .vox file.'}
                </p>
              </button>

              {/* 5. Minecraft Schematic (.litematic / .schem) */}
              <div className="sm:col-span-2">
                <MinecraftExportCard
                  model={model}
                  onDownloadBlob={onDownloadBlob || downloadBlobLocal}
                  onNotify={notify}
                  onError={setErrorMsg}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  onExportObj();
                  notify('Exported Wavefront .obj mesh');
                }}
                className="p-4 rounded-lg bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-left space-y-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Layers className="w-5 h-5 text-[#4fc2b1]" />
                  <Download className="w-4 h-4 text-[var(--vxl-text-muted)]" />
                </div>
                <div className="text-sm font-semibold text-[var(--vxl-text-primary)]">3D Mesh (.obj)</div>
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  Face-culled Wavefront OBJ geometry with per-vertex colors ready for Blender, Unity, Godot, or Unreal.
                </p>
              </button>

              <button
                type="button"
                disabled={visibleShapeCount === 0 || busyExport !== null}
                onClick={async () => {
                  setBusyExport('glb');
                  try {
                    await onExportGlb();
                    notify('Exported binary GLTF (.glb)');
                  } catch {
                    setErrorMsg('Failed to export .glb file.');
                  } finally {
                    setBusyExport(null);
                  }
                }}
                className="p-4 rounded-lg bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-accent-border)] disabled:opacity-40 text-left space-y-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Box className="w-5 h-5 text-sky-400" />
                  <Download className="w-4 h-4 text-[var(--vxl-text-muted)]" />
                </div>
                <div className="text-sm font-semibold text-[var(--vxl-text-primary)]">
                  {busyExport === 'glb' ? 'Exporting GLB…' : 'GLTF Binary (.glb)'}
                </div>
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  Single-file PBR mesh with Glow/Glass materials & vertex colors for Blender, Godot, Unity, Unreal, and the web.
                </p>
              </button>

              <button
                type="button"
                disabled={visibleShapeCount === 0 || busyExport !== null}
                onClick={async () => {
                  setBusyExport('gltf');
                  try {
                    await onExportGltf();
                    notify('Exported GLTF JSON (.gltf)');
                  } catch {
                    setErrorMsg('Failed to export .gltf file.');
                  } finally {
                    setBusyExport(null);
                  }
                }}
                className="p-4 rounded-lg bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] disabled:opacity-40 text-left space-y-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <FileJson className="w-5 h-5 text-cyan-400" />
                  <Download className="w-4 h-4 text-[var(--vxl-text-muted)]" />
                </div>
                <div className="text-sm font-semibold text-[var(--vxl-text-primary)]">
                  {busyExport === 'gltf' ? 'Exporting GLTF…' : 'GLTF JSON (.gltf)'}
                </div>
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  Human-readable GLTF 2.0 format preserving scene hierarchy, pivots, and material finishes.
                </p>
              </button>

              <button
                type="button"
                disabled={visibleShapeCount === 0}
                onClick={() => {
                  onExportStl();
                  notify('Exported binary STL for 3D printing');
                }}
                className="p-4 rounded-lg bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] disabled:opacity-40 text-left space-y-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Printer className="w-5 h-5 text-emerald-400" />
                  <Download className="w-4 h-4 text-[var(--vxl-text-muted)]" />
                </div>
                <div className="text-sm font-semibold text-[var(--vxl-text-primary)]">
                  3D Print Mesh (.stl)
                </div>
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  Z-up binary STL ready for Bambu Studio, PrusaSlicer, and Cura (1 voxel = 2 mm).
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  onExportPng(false);
                  notify('Downloaded PNG studio snapshot');
                }}
                className="p-4 rounded-lg bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-left space-y-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Camera className="w-5 h-5 text-[#c084fc]" />
                  <Download className="w-4 h-4 text-[var(--vxl-text-muted)]" />
                </div>
                <div className="text-sm font-semibold text-[var(--vxl-text-primary)]">Studio Render (.png)</div>
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  Clean high-resolution viewport render without gizmos or selection overlays.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  onExportPng(true);
                  notify('Downloaded transparent PNG cutout');
                }}
                className="p-4 rounded-lg bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-left space-y-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Sparkles className="w-5 h-5 text-fuchsia-400" />
                  <Download className="w-4 h-4 text-[var(--vxl-text-muted)]" />
                </div>
                <div className="text-sm font-semibold text-[var(--vxl-text-primary)]">
                  Transparent Cutout (.png)
                </div>
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  Alpha-channel PNG render with no floor or background — great for thumbnails, icons, and decks.
                </p>
              </button>

              <button
                type="button"
                disabled={visibleShapeCount === 0 || busyExport !== null}
                onClick={async () => {
                  setBusyExport('turntable');
                  try {
                    await onExportTurntable();
                    notify('Saved 360° turntable video (.webm)');
                  } catch {
                    setErrorMsg('Turntable recording is not supported in this browser.');
                  } finally {
                    setBusyExport(null);
                  }
                }}
                className="p-4 rounded-lg bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] disabled:opacity-40 text-left space-y-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Film className="w-5 h-5 text-amber-400" />
                  <Download className="w-4 h-4 text-[var(--vxl-text-muted)]" />
                </div>
                <div className="text-sm font-semibold text-[var(--vxl-text-primary)]">
                  {busyExport === 'turntable' ? 'Recording 360° Spin…' : '360° Turntable Video (.webm)'}
                </div>
                <p className="text-xs text-[var(--vxl-text-muted)] leading-relaxed">
                  Smoothly orbits around your model for 4 seconds and downloads a shareable showcase video.
                </p>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
