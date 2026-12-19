import React, { useState } from 'react';
import {
  X,
  Sun,
  Bookmark,
  History,
  Stamp,
  Layers,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Unlink,
  Camera,
  RotateCcw,
} from 'lucide-react';
import {
  CameraBookmark,
  HistoryEntryMeta,
  RenderStudioSettings,
  StampAsset,
  VoxelShape,
} from '../types/voxel';

export type StudioToolsTab = 'render' | 'bookmarks' | 'history' | 'stamps' | 'stack';

interface StudioSideToolsModalProps {
  isOpen: boolean;
  initialTab?: StudioToolsTab;
  renderSettings: RenderStudioSettings;
  bookmarks: CameraBookmark[];
  historyMetas: HistoryEntryMeta[];
  historyIndex: number;
  stamps: StampAsset[];
  activeStampId: string | null;
  selectedShape: VoxelShape | null;
  autosaveTimestamp: number | null;
  onClose: () => void;
  onChangeRenderSettings: (patch: Partial<RenderStudioSettings>) => void;
  onExportHighResPng: (scale: 2 | 4) => void;
  onExportSoftGiPng?: (samples?: number) => void;
  onAddBookmark: (name: string) => void;
  onJumpBookmark: (bm: CameraBookmark) => void;
  onDeleteBookmark: (id: string) => void;
  onJumpHistory: (index: number) => void;
  onClearAutosave: () => void;
  onSaveSelectedAsStamp: (name: string) => void;
  onSelectStamp: (id: string) => void;
  onDeleteStamp: (id: string) => void;
  onToggleModifier: (entryId: string) => void;
  onMoveModifier: (entryId: string, dir: -1 | 1) => void;
  onRemoveModifier: (entryId: string) => void;
  onFlattenModifiers: () => void;
  onMakeLinkedInstance: () => void;
  onUnlinkInstance: () => void;
}

export const StudioSideToolsModal: React.FC<StudioSideToolsModalProps> = ({
  isOpen,
  initialTab = 'render',
  renderSettings,
  bookmarks,
  historyMetas,
  historyIndex,
  stamps,
  activeStampId,
  selectedShape,
  autosaveTimestamp,
  onClose,
  onChangeRenderSettings,
  onExportHighResPng,
  onExportSoftGiPng,
  onAddBookmark,
  onJumpBookmark,
  onDeleteBookmark,
  onJumpHistory,
  onClearAutosave,
  onSaveSelectedAsStamp,
  onSelectStamp,
  onDeleteStamp,
  onToggleModifier,
  onMoveModifier,
  onRemoveModifier,
  onFlattenModifiers,
  onMakeLinkedInstance,
  onUnlinkInstance,
}) => {
  const [tab, setTab] = useState<StudioToolsTab>(initialTab);
  const [bmName, setBmName] = useState('');
  const [stampName, setStampName] = useState('');

  React.useEffect(() => {
    if (isOpen) setTab(initialTab);
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-strong)] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)]">
          <h2 className="text-sm font-semibold text-[var(--vxl-text-primary)]">
            Studio Controls — Render, History, Stamps & Stack
          </h2>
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
              { id: 'render', label: 'Render & Light', icon: Sun },
              { id: 'bookmarks', label: 'Cameras', icon: Bookmark },
              { id: 'history', label: 'History', icon: History },
              { id: 'stamps', label: 'Stamps', icon: Stamp },
              { id: 'stack', label: 'Stack & Instances', icon: Layers },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`h-7 px-2.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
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
          {tab === 'render' && (
            <div className="space-y-4 text-xs">
              <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-semibold text-[var(--vxl-text-primary)]">Custom Sun Angle</span>
                  <input
                    type="checkbox"
                    checked={renderSettings.customSunEnabled}
                    onChange={(e) => onChangeRenderSettings({ customSunEnabled: e.target.checked })}
                    className="accent-[var(--vxl-accent)] w-4 h-4"
                  />
                </label>
                {renderSettings.customSunEnabled && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[var(--vxl-text-muted)]">Azimuth</span>
                        <span className="font-mono">{renderSettings.sunAzimuth}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        value={renderSettings.sunAzimuth}
                        onChange={(e) => onChangeRenderSettings({ sunAzimuth: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[var(--vxl-text-muted)]">Elevation</span>
                        <span className="font-mono">{renderSettings.sunElevation}°</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={85}
                        value={renderSettings.sunElevation}
                        onChange={(e) => onChangeRenderSettings({ sunElevation: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-semibold text-[var(--vxl-text-primary)]">Sky Gradient Backdrop</span>
                  <input
                    type="checkbox"
                    checked={renderSettings.skyGradientEnabled}
                    onChange={(e) => onChangeRenderSettings({ skyGradientEnabled: e.target.checked })}
                    className="accent-[var(--vxl-accent)] w-4 h-4"
                  />
                </label>
                {renderSettings.skyGradientEnabled && (
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex items-center justify-between px-2.5 h-8 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)]">
                      <span>Zenith</span>
                      <input
                        type="color"
                        value={renderSettings.skyTopColor}
                        onChange={(e) => onChangeRenderSettings({ skyTopColor: e.target.value })}
                        className="w-5 h-5 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between px-2.5 h-8 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)]">
                      <span>Horizon</span>
                      <input
                        type="color"
                        value={renderSettings.skyBottomColor}
                        onChange={(e) => onChangeRenderSettings({ skyBottomColor: e.target.value })}
                        className="w-5 h-5 bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-semibold text-[var(--vxl-text-primary)]">Bloom Glow (Emissive)</span>
                  <input
                    type="checkbox"
                    checked={renderSettings.bloomEnabled}
                    onChange={(e) => onChangeRenderSettings({ bloomEnabled: e.target.checked })}
                    className="accent-[var(--vxl-accent)] w-4 h-4"
                  />
                </label>
                {renderSettings.bloomEnabled && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[var(--vxl-text-muted)]">Strength</span>
                        <span className="font-mono">{renderSettings.bloomStrength.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1.8}
                        step={0.05}
                        value={renderSettings.bloomStrength}
                        onChange={(e) => onChangeRenderSettings({ bloomStrength: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[var(--vxl-text-muted)]">Threshold</span>
                        <span className="font-mono">{renderSettings.bloomThreshold.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1.0}
                        step={0.05}
                        value={renderSettings.bloomThreshold}
                        onChange={(e) => onChangeRenderSettings({ bloomThreshold: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                  </div>
                )}

                <label className="flex items-center justify-between cursor-pointer pt-1">
                  <span>Real colored light from emissive shapes</span>
                  <input
                    type="checkbox"
                    checked={renderSettings.emissiveLightsEnabled}
                    onChange={(e) => onChangeRenderSettings({ emissiveLightsEnabled: e.target.checked })}
                    className="accent-[var(--vxl-accent)] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Show W×H×D dimension overlay on selected shape</span>
                  <input
                    type="checkbox"
                    checked={renderSettings.showDimensionOverlay}
                    onChange={(e) => onChangeRenderSettings({ showDimensionOverlay: e.target.checked })}
                    className="accent-[var(--vxl-accent)] w-4 h-4"
                  />
                </label>
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between">
                    <span className="text-[var(--vxl-text-muted)]">Exposure</span>
                    <span className="font-mono">{renderSettings.exposure.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.8}
                    step={0.05}
                    value={renderSettings.exposure}
                    onChange={(e) => onChangeRenderSettings({ exposure: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              </div>

              {/* HDR Environment Reflections & Glass Look-Dev */}
              <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-semibold text-[var(--vxl-text-primary)]">HDR Reflections (Metal &amp; Glass)</span>
                  <input
                    type="checkbox"
                    checked={renderSettings.envEnabled !== false}
                    onChange={(e) => onChangeRenderSettings({ envEnabled: e.target.checked })}
                    className="accent-[var(--vxl-accent)] w-4 h-4"
                  />
                </label>
                {renderSettings.envEnabled !== false && (
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={renderSettings.envPreset ?? 'studio'}
                      onChange={(e) =>
                        onChangeRenderSettings({
                          envPreset: e.target.value as RenderStudioSettings['envPreset'],
                        })
                      }
                      className="h-8 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px]"
                    >
                      <option value="studio">Studio Softbox</option>
                      <option value="warm_sun">Warm Golden Sun</option>
                      <option value="cool_sky">Cool Overcast Sky</option>
                      <option value="neon_dark">Cyber Neon Rim</option>
                    </select>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[var(--vxl-text-muted)]">Intensity</span>
                        <span className="font-mono">{(renderSettings.envIntensity ?? 1.0).toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={2.0}
                        step={0.05}
                        value={renderSettings.envIntensity ?? 1.0}
                        onChange={(e) => onChangeRenderSettings({ envIntensity: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-[var(--vxl-text-muted)]">Bounce Fill (GI)</span>
                      <span className="font-mono">{(renderSettings.bounceIntensity ?? 0.55).toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={renderSettings.bounceIntensity ?? 0.55}
                      onChange={(e) => onChangeRenderSettings({ bounceIntensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-[var(--vxl-text-muted)]">Glass Refraction</span>
                      <span className="font-mono">{Math.round((renderSettings.glassTransmission ?? 0.35) * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={renderSettings.glassTransmission ?? 0.35}
                      onChange={(e) => onChangeRenderSettings({ glassTransmission: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              {/* Atmospheric Fog */}
              <div className="p-3.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-semibold text-[var(--vxl-text-primary)]">Atmospheric Haze / Fog</span>
                  <input
                    type="checkbox"
                    checked={Boolean(renderSettings.fogEnabled)}
                    onChange={(e) => onChangeRenderSettings({ fogEnabled: e.target.checked })}
                    className="accent-[var(--vxl-accent)] w-4 h-4"
                  />
                </label>
                {renderSettings.fogEnabled && (
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex items-center justify-between px-2.5 h-8 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)]">
                      <span>Tint</span>
                      <input
                        type="color"
                        value={renderSettings.fogColor ?? '#1a2030'}
                        onChange={(e) => onChangeRenderSettings({ fogColor: e.target.value })}
                        className="w-5 h-5 bg-transparent cursor-pointer"
                      />
                    </label>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[var(--vxl-text-muted)]">Density</span>
                        <span className="font-mono">{(renderSettings.fogDensity ?? 0.008).toFixed(3)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.001}
                        max={0.035}
                        step={0.001}
                        value={renderSettings.fogDensity ?? 0.008}
                        onChange={(e) => onChangeRenderSettings({ fogDensity: Number(e.target.value) })}
                        className="w-full"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onExportSoftGiPng && (
                  <button
                    type="button"
                    onClick={() => onExportSoftGiPng(16)}
                    className="h-8 px-3.5 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1.5 cursor-pointer"
                    title="Accumulates 16 jittered area-sun & soft-shadow passes for a MagicaVoxel-style crisp photo render"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Render Soft-GI Photo (16×)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onExportHighResPng(2)}
                  className="h-8 px-3.5 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Export 2× PNG
                </button>
                <button
                  type="button"
                  onClick={() => onExportHighResPng(4)}
                  className="h-8 px-3.5 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Export 4× PNG
                </button>
              </div>
            </div>
          )}

          {tab === 'bookmarks' && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={bmName}
                  onChange={(e) => setBmName(e.target.value)}
                  placeholder="Camera name (e.g. Hero Angle)"
                  className="flex-1 h-8 px-2.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[var(--vxl-text-primary)] focus:outline-none focus:border-[var(--vxl-accent)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    onAddBookmark(bmName.trim() || `View ${bookmarks.length + 1}`);
                    setBmName('');
                  }}
                  className="h-8 px-3 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save Angle
                </button>
              </div>
              {bookmarks.length === 0 ? (
                <p className="text-[var(--vxl-text-muted)] py-6 text-center">
                  No saved camera bookmarks yet. Orbit to your favorite angle and save it.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onJumpBookmark(bm);
                          onClose();
                        }}
                        className="flex-1 text-left font-medium text-[var(--vxl-text-primary)] hover:text-[var(--vxl-accent-soft)] cursor-pointer"
                      >
                        {bm.name}{' '}
                        <span className="ml-2 text-[10px] font-mono text-[var(--vxl-text-muted)]">
                          {bm.ortho ? 'ORTHO' : 'PERSP'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBookmark(bm.id)}
                        className="p-1 text-[var(--vxl-text-muted)] hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                <div>
                  <span className="font-medium text-[var(--vxl-text-primary)]">Auto-Save Recovery</span>
                  <span className="ml-2 text-[var(--vxl-text-muted)]">
                    {autosaveTimestamp
                      ? `Last saved ${new Date(autosaveTimestamp).toLocaleTimeString()}`
                      : 'Active in browser storage'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClearAutosave}
                  className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Clear
                </button>
              </div>
              <div className="space-y-1 max-h-72 overflow-y-auto pr-1">
                {historyMetas.map((hm, idx) => {
                  const active = idx === historyIndex;
                  return (
                    <button
                      key={`${hm.timestamp}-${idx}`}
                      type="button"
                      onClick={() => onJumpHistory(idx)}
                      className={`w-full flex items-center justify-between px-3 py-1.5 rounded-md text-left cursor-pointer border ${
                        active
                          ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
                          : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                      }`}
                    >
                      <span className="font-medium">
                        {idx + 1}. {hm.label}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--vxl-text-muted)]">
                        {hm.shapeCount}s · {hm.voxelCount.toLocaleString()}v
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'stamps' && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={stampName}
                  onChange={(e) => setStampName(e.target.value)}
                  placeholder={
                    selectedShape ? `Stamp name (${selectedShape.name})` : 'Select a shape first'
                  }
                  className="flex-1 h-8 px-2.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[var(--vxl-text-primary)]"
                />
                <button
                  type="button"
                  disabled={!selectedShape}
                  onClick={() => {
                    onSaveSelectedAsStamp(
                      stampName.trim() || selectedShape?.name || `Stamp ${stamps.length + 1}`
                    );
                    setStampName('');
                  }}
                  className="h-8 px-3 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save Stamp
                </button>
              </div>
              {stamps.length === 0 ? (
                <p className="text-[var(--vxl-text-muted)] py-6 text-center">
                  Save any selected shape as a reusable stamp, then click surfaces in the viewport with the Stamp tool.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {stamps.map((st) => {
                    const active = st.id === activeStampId;
                    return (
                      <div
                        key={st.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border ${
                          active
                            ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent-border)]'
                            : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border-subtle)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectStamp(st.id);
                            onClose();
                          }}
                          className="flex-1 text-left cursor-pointer"
                        >
                          <div className="font-medium text-[var(--vxl-text-primary)]">{st.name}</div>
                          <div className="text-[10px] font-mono text-[var(--vxl-text-muted)]">
                            {st.size[0]}×{st.size[1]}×{st.size[2]} · {st.voxelCount} vox
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteStamp(st.id)}
                          className="p-1 text-[var(--vxl-text-muted)] hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'stack' && (
            <div className="space-y-4 text-xs">
              {!selectedShape ? (
                <p className="text-[var(--vxl-text-muted)] py-6 text-center">
                  Select a shape to manage its non-destructive modifier stack or linked instances.
                </p>
              ) : (
                <>
                  {/* Linked Instance Controls */}
                  <div className="p-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[var(--vxl-text-primary)]">
                        Linked Instances
                      </div>
                      <div className="text-[11px] text-[var(--vxl-text-muted)]">
                        {selectedShape.instanceOfId
                          ? 'This shape is linked — edits sync with its siblings.'
                          : 'Create copies whose voxel edits stay synchronized.'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onMakeLinkedInstance}
                        className="h-7 px-2.5 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-[var(--vxl-text-on-accent)] font-medium cursor-pointer"
                      >
                        Create Linked Copy
                      </button>
                      {selectedShape.instanceOfId && (
                        <button
                          type="button"
                          onClick={onUnlinkInstance}
                          className="h-7 px-2.5 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] flex items-center gap-1 cursor-pointer"
                        >
                          <Unlink className="w-3 h-3" />
                          Unlink
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Non-destructive Modifier Stack */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--vxl-text-primary)]">
                        Modifier Stack — {selectedShape.name}
                      </span>
                      {(selectedShape.modifierStack?.length || 0) > 0 && (
                        <button
                          type="button"
                          onClick={onFlattenModifiers}
                          className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] cursor-pointer"
                        >
                          Bake / Flatten Stack
                        </button>
                      )}
                    </div>
                    {!selectedShape.modifierStack || selectedShape.modifierStack.length === 0 ? (
                      <p className="text-[var(--vxl-text-muted)] py-4 text-center rounded-lg border border-dashed border-[var(--vxl-border)]">
                        No stacked modifiers yet. Use &ldquo;Add to Stack&rdquo; inside Procedural Modifiers to keep edits non-destructive.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {selectedShape.modifierStack.map((entry, idx) => (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]"
                          >
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onToggleModifier(entry.id)}
                                className="p-1 text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] cursor-pointer"
                              >
                                {entry.enabled ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5 opacity-40" />
                                )}
                              </button>
                              <span
                                className={
                                  entry.enabled
                                    ? 'font-medium text-[var(--vxl-text-primary)]'
                                    : 'text-[var(--vxl-text-muted)] line-through'
                                }
                              >
                                {entry.label}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => onMoveModifier(entry.id, -1)}
                                className="p-1 rounded hover:bg-[var(--vxl-bg-hover)] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === selectedShape.modifierStack!.length - 1}
                                onClick={() => onMoveModifier(entry.id, 1)}
                                className="p-1 rounded hover:bg-[var(--vxl-bg-hover)] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveModifier(entry.id)}
                                className="p-1 rounded text-[var(--vxl-text-muted)] hover:text-red-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
