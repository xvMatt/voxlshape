import React, { useRef } from 'react';
import { CustomColorInput } from './CustomColorInput';
import {
  Camera,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Focus,
  Sparkles,
  Layers,
  ImagePlus,
  Film,
  Trash2,
} from 'lucide-react';

export interface PathTracerSettings {
  maxSamples: number;
  bounces: number; // 1..4
  sunAzimuth: number; // 0..360
  sunElevation: number; // 5..88
  sunSoftness: number; // 0.01..0.35 (area light angular radius)
  sunIntensity: number; // 0..8
  skyTopColor: string;
  skyHorizonColor: string;
  skyIntensity: number; // 0..2.5
  emissiveBoost: number; // 0..5
  exposure: number; // 0.4..2.4
  fov: number; // 20..80
  aperture: number; // 0..2.0 (DoF)
  focusDistance: number; // 2..220
  groundEnabled: boolean;
  groundColor: string;
  groundRoughness: number; // 0.05..1.0
  groundReflectivity: number; // 0..0.85
  fogDensity: number; // 0..0.025
  toneMap: 'aces' | 'reinhard' | 'linear';
  denoise: boolean;
  denoiseStrength: number; // 0.1..1.0
  interactiveScale: number; // 0.4..1.0
  hdriRotation: number; // 0..360 deg
  hdriIntensity: number; // 0..3.0
  hdriName?: string;
}

export const DEFAULT_PATHTRACER_SETTINGS: PathTracerSettings = {
  maxSamples: 128,
  bounces: 3,
  sunAzimuth: 42,
  sunElevation: 48,
  sunSoftness: 0.09,
  sunIntensity: 4.2,
  skyTopColor: '#254a82',
  skyHorizonColor: '#c9dcf5',
  skyIntensity: 1.05,
  emissiveBoost: 2.2,
  exposure: 1.05,
  fov: 40,
  aperture: 0,
  focusDistance: 45,
  groundEnabled: true,
  groundColor: '#363b45',
  groundRoughness: 0.72,
  groundReflectivity: 0.12,
  fogDensity: 0.0015,
  toneMap: 'aces',
  denoise: true,
  denoiseStrength: 0.65,
  interactiveScale: 0.6,
  hdriRotation: 0,
  hdriIntensity: 1.0,
};

const PRESETS: Array<{ name: string; patch: Partial<PathTracerSettings> }> = [
  {
    name: 'Studio',
    patch: {
      sunAzimuth: 42,
      sunElevation: 50,
      sunSoftness: 0.11,
      sunIntensity: 4.0,
      skyTopColor: '#3b4a66',
      skyHorizonColor: '#cbd5e1',
      skyIntensity: 1.1,
      groundColor: '#3a3f4a',
      groundRoughness: 0.7,
      groundReflectivity: 0.15,
      exposure: 1.05,
      fogDensity: 0.0012,
    },
  },
  {
    name: 'Golden',
    patch: {
      sunAzimuth: 68,
      sunElevation: 16,
      sunSoftness: 0.12,
      sunIntensity: 5.2,
      skyTopColor: '#233b72',
      skyHorizonColor: '#f5b786',
      skyIntensity: 1.25,
      groundColor: '#4e423d',
      groundRoughness: 0.65,
      groundReflectivity: 0.18,
      exposure: 1.0,
      fogDensity: 0.003,
    },
  },
  {
    name: 'Daylight',
    patch: {
      sunAzimuth: 25,
      sunElevation: 62,
      sunSoftness: 0.05,
      sunIntensity: 4.8,
      skyTopColor: '#2f6ec4',
      skyHorizonColor: '#e0eeff',
      skyIntensity: 1.2,
      groundColor: '#cbd5e1',
      groundRoughness: 0.85,
      groundReflectivity: 0.05,
      exposure: 0.95,
      fogDensity: 0.001,
    },
  },
  {
    name: 'Neon Night',
    patch: {
      sunAzimuth: 210,
      sunElevation: 22,
      sunSoftness: 0.25,
      sunIntensity: 0.8,
      skyTopColor: '#090c1a',
      skyHorizonColor: '#261e45',
      skyIntensity: 0.45,
      emissiveBoost: 3.6,
      groundColor: '#151822',
      groundRoughness: 0.22,
      groundReflectivity: 0.55,
      exposure: 1.25,
      fogDensity: 0.004,
    },
  },
];

interface RenderInspectorPanelProps {
  settings: PathTracerSettings;
  samples: number;
  paused: boolean;
  volumeInfo: { dims: [number, number, number]; cellSize: number; downsampled: boolean; filledCells: number } | null;
  turntableProgress?: { frame: number; total: number } | null;
  onChange: (patch: Partial<PathTracerSettings>) => void;
  onTogglePause: () => void;
  onResetSamples: () => void;
  onSavePng: () => void;
  onUploadHdri?: (file: File) => void;
  onClearHdri?: () => void;
  onExportTurntable?: (frames: number, sppPerFrame: number) => void;
}

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, display, onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-[var(--vxl-text-muted)]">{label}</span>
      <span className="font-mono text-[var(--vxl-text-secondary)]">
        {display ?? value.toFixed(2)}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full"
    />
  </div>
);

export const RenderInspectorPanel: React.FC<RenderInspectorPanelProps> = ({
  settings,
  samples,
  paused,
  volumeInfo,
  turntableProgress,
  onChange,
  onTogglePause,
  onResetSamples,
  onSavePng,
  onUploadHdri,
  onClearHdri,
  onExportTurntable,
}) => {
  const pct = Math.min(100, Math.round((samples / Math.max(1, settings.maxSamples)) * 100));
  const hdriInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="flex flex-col h-full overflow-y-auto px-3.5 py-3 space-y-4 text-xs select-none">
      {/* Progress & Actions */}
      <div className="p-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[var(--vxl-text-primary)] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
            Live Path Tracer
          </span>
          <span className="font-mono text-[11px] text-[var(--vxl-accent-soft)]">
            {samples} / {settings.maxSamples} SPP
          </span>
        </div>

        <div className="h-1.5 rounded-full bg-[var(--vxl-bg-control)] overflow-hidden">
          <div
            className="h-full bg-[var(--vxl-accent)] transition-[width] duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={onTogglePause}
            className="h-7 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
          >
            {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={onResetSamples}
            className="h-7 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
          <button
            type="button"
            onClick={onSavePng}
            className="h-7 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-[var(--vxl-text-on-accent)] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Camera className="w-3 h-3" />
            Save
          </button>
        </div>

        {/* Denoiser & Adaptive Scale */}
        <div className="pt-2 border-t border-[var(--vxl-border-subtle)] space-y-2">
          <label className="flex items-center justify-between text-[11px] cursor-pointer">
            <span className="text-[var(--vxl-text-secondary)]">Edge-Aware Denoiser</span>
            <input
              type="checkbox"
              checked={settings.denoise}
              onChange={(e) => onChange({ denoise: e.target.checked })}
              className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
            />
          </label>
          {settings.denoise && (
            <SliderRow
              label="Denoise Strength"
              value={settings.denoiseStrength}
              min={0.1}
              max={1.0}
              step={0.05}
              display={`${Math.round(settings.denoiseStrength * 100)}%`}
              onChange={(v) => onChange({ denoiseStrength: v })}
            />
          )}
          <SliderRow
            label="Orbit Res Scale"
            value={settings.interactiveScale}
            min={0.4}
            max={1.0}
            step={0.05}
            display={`${Math.round(settings.interactiveScale * 100)}%`}
            onChange={(v) => onChange({ interactiveScale: v })}
          />
        </div>

        {onExportTurntable && (
          <div className="pt-2 border-t border-[var(--vxl-border-subtle)] flex items-center gap-1.5">
            <button
              type="button"
              disabled={Boolean(turntableProgress)}
              onClick={() => onExportTurntable(8, 24)}
              className="flex-1 h-7 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] disabled:opacity-50 border border-[var(--vxl-border)] text-[10px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              title="Render an 8-frame path-traced turntable sprite sheet PNG"
            >
              <Film className="w-3 h-3 text-[var(--vxl-accent-soft)]" />
              {turntableProgress
                ? `Turntable ${turntableProgress.frame}/${turntableProgress.total}…`
                : 'Path-Traced Turntable (8f)'}
            </button>
          </div>
        )}

        {volumeInfo && (
          <div className="text-[10px] font-mono text-[var(--vxl-text-muted)] pt-0.5 flex justify-between">
            <span>
              Grid {volumeInfo.dims[0]}×{volumeInfo.dims[1]}×{volumeInfo.dims[2]}
            </span>
            {volumeInfo.downsampled && (
              <span className="text-amber-400">Scale {volumeInfo.cellSize}×</span>
            )}
          </div>
        )}
      </div>

      {/* Look Presets */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-[var(--vxl-text-secondary)]">Mood Presets</span>
        <div className="grid grid-cols-2 gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => onChange(p.patch)}
              className="h-7 rounded-md bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] font-medium text-[var(--vxl-text-primary)] cursor-pointer transition-colors"
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {/* HDRI / Environment Map */}
      {onUploadHdri && (
        <div className="pt-3 border-t border-[var(--vxl-border-subtle)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--vxl-text-primary)]">
              <ImagePlus className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
              HDRI Sky Map
            </span>
            {settings.hdriName && onClearHdri && (
              <button
                type="button"
                onClick={onClearHdri}
                className="text-[10px] text-[var(--vxl-text-muted)] hover:text-red-400 flex items-center gap-0.5 cursor-pointer"
                title="Remove HDRI sky map"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            )}
          </div>
          <input
            ref={hdriInputRef}
            type="file"
            accept=".hdr,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadHdri(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => hdriInputRef.current?.click()}
            className="w-full h-7 rounded bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] text-[var(--vxl-text-secondary)] truncate px-2 cursor-pointer"
          >
            {settings.hdriName ? `HDRI: ${settings.hdriName}` : 'Load .hdr / equirectangular image…'}
          </button>
          {settings.hdriName && (
            <>
              <SliderRow
                label="HDRI Intensity"
                value={settings.hdriIntensity}
                min={0.1}
                max={3.0}
                step={0.05}
                onChange={(v) => onChange({ hdriIntensity: v })}
              />
              <SliderRow
                label="HDRI Rotation"
                value={settings.hdriRotation}
                min={0}
                max={360}
                step={1}
                display={`${Math.round(settings.hdriRotation)}°`}
                onChange={(v) => onChange({ hdriRotation: v })}
              />
            </>
          )}
        </div>
      )}

      {/* Lighting & Bounces */}
      <div className="pt-3 border-t border-[var(--vxl-border-subtle)] space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--vxl-text-primary)]">
          <Sun className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
          Light &amp; Sky
        </div>
        <SliderRow
          label="Sun Azimuth"
          value={settings.sunAzimuth}
          min={0}
          max={360}
          step={1}
          display={`${Math.round(settings.sunAzimuth)}°`}
          onChange={(v) => onChange({ sunAzimuth: v })}
        />
        <SliderRow
          label="Sun Elevation"
          value={settings.sunElevation}
          min={4}
          max={88}
          step={1}
          display={`${Math.round(settings.sunElevation)}°`}
          onChange={(v) => onChange({ sunElevation: v })}
        />
        <SliderRow
          label="Sun Softness (Area)"
          value={settings.sunSoftness}
          min={0.01}
          max={0.4}
          step={0.01}
          onChange={(v) => onChange({ sunSoftness: v })}
        />
        <SliderRow
          label="Sun Intensity"
          value={settings.sunIntensity}
          min={0}
          max={8}
          step={0.1}
          onChange={(v) => onChange({ sunIntensity: v })}
        />
        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
            <span>Zenith</span>
            <CustomColorInput
              value={settings.skyTopColor}
              onChange={(e) => onChange({ skyTopColor: e.target.value })}
              className="w-5 h-5 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
            <span>Horizon</span>
            <CustomColorInput
              value={settings.skyHorizonColor}
              onChange={(e) => onChange({ skyHorizonColor: e.target.value })}
              className="w-5 h-5 cursor-pointer"
            />
          </label>
        </div>
        <SliderRow
          label="Sky Strength"
          value={settings.skyIntensity}
          min={0}
          max={2.5}
          step={0.05}
          onChange={(v) => onChange({ skyIntensity: v })}
        />
        <SliderRow
          label="Emissive Glow"
          value={settings.emissiveBoost}
          min={0}
          max={5}
          step={0.1}
          onChange={(v) => onChange({ emissiveBoost: v })}
        />
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <span className="text-[10px] text-[var(--vxl-text-muted)]">GI Bounces</span>
            <select
              value={settings.bounces}
              onChange={(e) => onChange({ bounces: Number(e.target.value) })}
              className="w-full h-7 px-2 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[11px] font-mono"
            >
              <option value={1}>1 (Direct)</option>
              <option value={2}>2 (Fast GI)</option>
              <option value={3}>3 (Rich GI)</option>
              <option value={4}>4 (Ultra GI)</option>
            </select>
          </div>
          <div className="space-y-1">
            <span className="text-[10px] text-[var(--vxl-text-muted)]">Max Samples</span>
            <select
              value={settings.maxSamples}
              onChange={(e) => onChange({ maxSamples: Number(e.target.value) })}
              className="w-full h-7 px-2 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[11px] font-mono"
            >
              <option value={32}>32 SPP</option>
              <option value={64}>64 SPP</option>
              <option value={128}>128 SPP</option>
              <option value={256}>256 SPP</option>
              <option value={512}>512 SPP</option>
            </select>
          </div>
        </div>
      </div>

      {/* Camera & Depth of Field */}
      <div className="pt-3 border-t border-[var(--vxl-border-subtle)] space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--vxl-text-primary)]">
          <Focus className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
          Camera &amp; Lens
        </div>
        <SliderRow
          label="Exposure"
          value={settings.exposure}
          min={0.4}
          max={2.4}
          step={0.05}
          onChange={(v) => onChange({ exposure: v })}
        />
        <SliderRow
          label="FOV"
          value={settings.fov}
          min={20}
          max={80}
          step={1}
          display={`${Math.round(settings.fov)}°`}
          onChange={(v) => onChange({ fov: v })}
        />
        <SliderRow
          label="Aperture (DoF)"
          value={settings.aperture}
          min={0}
          max={2.0}
          step={0.05}
          onChange={(v) => onChange({ aperture: v })}
        />
        <SliderRow
          label="Focus Distance"
          value={settings.focusDistance}
          min={2}
          max={220}
          step={1}
          display={`${settings.focusDistance.toFixed(0)} u`}
          onChange={(v) => onChange({ focusDistance: v })}
        />
        <p className="text-[10px] text-[var(--vxl-text-muted)]">
          Tip: <strong className="text-[var(--vxl-text-secondary)]">Shift+Click</strong> any voxel in Render view to autofocus the lens.
        </p>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--vxl-text-muted)]">Tone Map</span>
          <select
            value={settings.toneMap}
            onChange={(e) => onChange({ toneMap: e.target.value as PathTracerSettings['toneMap'] })}
            className="h-7 px-2 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[11px]"
          >
            <option value="aces">ACES Filmic</option>
            <option value="reinhard">Reinhard Soft</option>
            <option value="linear">Linear Raw</option>
          </select>
        </div>
      </div>

      {/* Stage & Ground */}
      <div className="pt-3 border-t border-[var(--vxl-border-subtle)] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--vxl-text-primary)]">
            <Layers className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
            Ground &amp; Haze
          </span>
          <input
            type="checkbox"
            checked={settings.groundEnabled}
            onChange={(e) => onChange({ groundEnabled: e.target.checked })}
            className="accent-[var(--vxl-accent)] w-4 h-4"
          />
        </div>
        {settings.groundEnabled && (
          <>
            <label className="flex items-center justify-between px-2.5 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[11px]">
              <span>Floor Color</span>
              <CustomColorInput
                value={settings.groundColor}
                onChange={(e) => onChange({ groundColor: e.target.value })}
                className="w-5 h-5 cursor-pointer"
              />
            </label>
            <SliderRow
              label="Floor Roughness"
              value={settings.groundRoughness}
              min={0.05}
              max={1.0}
              step={0.02}
              onChange={(v) => onChange({ groundRoughness: v })}
            />
            <SliderRow
              label="Floor Reflectivity"
              value={settings.groundReflectivity}
              min={0}
              max={0.85}
              step={0.02}
              onChange={(v) => onChange({ groundReflectivity: v })}
            />
          </>
        )}
        <SliderRow
          label="Atmospheric Fog"
          value={settings.fogDensity}
          min={0}
          max={0.02}
          step={0.0005}
          display={settings.fogDensity.toFixed(4)}
          onChange={(v) => onChange({ fogDensity: v })}
        />
      </div>
    </div>
  );
};
