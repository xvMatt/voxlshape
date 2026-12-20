import React from 'react';
import { CustomColorInput } from './CustomColorInput';
import { Dices } from 'lucide-react';
import {
  CleanupMode,
  CleanupModifierOptions,
  DeformMode,
  DeformModifierOptions,
  DitherMode,
  DitherModifierOptions,
  OutlineMode,
  OutlineModifierOptions,
  PatternModifierOptions,
  ProceduralModifierType,
  ShatterModifierOptions,
  SurfacePatternKind,
  SymmetryModMode,
  SymmetryModifierOptions,
} from '../types/voxel';

interface ExtraModifierControlsProps {
  activeTab: ProceduralModifierType;
  deformOpts: DeformModifierOptions;
  onChangeDeform: (next: DeformModifierOptions) => void;
  outlineOpts: OutlineModifierOptions;
  onChangeOutline: (next: OutlineModifierOptions) => void;
  patternOpts: PatternModifierOptions;
  onChangePattern: (next: PatternModifierOptions) => void;
  shatterOpts: ShatterModifierOptions;
  onChangeShatter: (next: ShatterModifierOptions) => void;
  ditherOpts: DitherModifierOptions;
  onChangeDither: (next: DitherModifierOptions) => void;
  cleanupOpts: CleanupModifierOptions;
  onChangeCleanup: (next: CleanupModifierOptions) => void;
  symmetryOpts: SymmetryModifierOptions;
  onChangeSymmetry: (next: SymmetryModifierOptions) => void;
  splitIntoShapes?: boolean;
  onToggleSplitIntoShapes?: (next: boolean) => void;
}

function ColorSwatchField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 p-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] cursor-pointer">
      <span className="text-[10px] text-[var(--vxl-text-muted)] truncate">{label}</span>
      <div className="flex items-center gap-1.5">
        <CustomColorInput
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] cursor-pointer"
        />
        <span className="text-[10px] font-mono text-[var(--vxl-text-primary)] uppercase">
          {value}
        </span>
      </div>
    </label>
  );
}

function SliderRow({
  label,
  valueText,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-[var(--vxl-text-secondary)]">{label}</span>
        <span className="font-mono text-[var(--vxl-text-primary)]">{valueText}</span>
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
}

export const ExtraModifierControls: React.FC<ExtraModifierControlsProps> = ({
  activeTab,
  deformOpts,
  onChangeDeform,
  outlineOpts,
  onChangeOutline,
  patternOpts,
  onChangePattern,
  shatterOpts,
  onChangeShatter,
  ditherOpts,
  onChangeDither,
  cleanupOpts,
  onChangeCleanup,
  symmetryOpts,
  onChangeSymmetry,
  splitIntoShapes,
  onToggleSplitIntoShapes,
}) => {
  /* ==================== DEFORM ==================== */
  if (activeTab === 'deform') {
    const modes: Array<{ id: DeformMode; label: string }> = [
      { id: 'bend', label: 'Bend' },
      { id: 'twist', label: 'Twist' },
      { id: 'taper', label: 'Taper' },
      { id: 'wave', label: 'Wave' },
      { id: 'shear', label: 'Shear' },
    ];
    return (
      <div className="space-y-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[var(--vxl-text-muted)] block">Deform Mode</span>
          <div className="grid grid-cols-5 gap-1">
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeDeform({ ...deformOpts, mode: m.id })}
                className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                  deformOpts.mode === m.id
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[var(--vxl-text-muted)] block">Primary Axis</span>
          <div className="grid grid-cols-3 gap-1.5">
            {(['x', 'y', 'z'] as const).map((ax) => (
              <button
                key={ax}
                type="button"
                onClick={() => onChangeDeform({ ...deformOpts, axis: ax })}
                className={`h-7 rounded text-xs font-mono uppercase cursor-pointer ${
                  deformOpts.axis === ax
                    ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                }`}
              >
                {ax}-Axis
              </button>
            ))}
          </div>
        </div>

        <SliderRow
          label={deformOpts.mode === 'bend' || deformOpts.mode === 'twist' ? 'Angle' : 'Strength'}
          valueText={
            deformOpts.mode === 'bend' || deformOpts.mode === 'twist'
              ? `${deformOpts.strength}°`
              : `${deformOpts.strength}%`
          }
          min={deformOpts.mode === 'taper' ? -80 : -180}
          max={deformOpts.mode === 'taper' ? 95 : 180}
          step={5}
          value={deformOpts.strength}
          onChange={(v) => onChangeDeform({ ...deformOpts, strength: v })}
        />

        {deformOpts.mode === 'wave' && (
          <SliderRow
            label="Wave Frequency"
            valueText={`${deformOpts.frequency.toFixed(1)}×`}
            min={0.5}
            max={6}
            step={0.25}
            value={deformOpts.frequency}
            onChange={(v) => onChangeDeform({ ...deformOpts, frequency: v })}
          />
        )}

        <p className="text-[11px] text-[var(--vxl-text-muted)] leading-relaxed">
          Inverse-sampled warp keeps curved walls, twisted towers, and rippled surfaces solid without gaps.
        </p>
      </div>
    );
  }

  /* ==================== OUTLINE, TRIM & AUTO-CAP ==================== */
  if (activeTab === 'outline') {
    const modes: Array<{ id: OutlineMode; label: string }> = [
      { id: 'outline_shell', label: 'Outline' },
      { id: 'edge_trim', label: 'Edge Trim' },
      { id: 'cornice', label: 'Cornice' },
      { id: 'roof_cap', label: 'Roof Cap' },
    ];
    return (
      <div className="space-y-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[var(--vxl-text-muted)] block">
            Border / Cap Style
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeOutline({ ...outlineOpts, mode: m.id })}
                className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                  outlineOpts.mode === m.id
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <SliderRow
          label={outlineOpts.mode === 'roof_cap' ? 'Roof Steepness' : 'Thickness / Height'}
          valueText={`${outlineOpts.thickness} vox`}
          min={1}
          max={4}
          step={1}
          value={outlineOpts.thickness}
          onChange={(v) => onChangeOutline({ ...outlineOpts, thickness: v })}
        />

        {(outlineOpts.mode === 'cornice' || outlineOpts.mode === 'roof_cap') && (
          <SliderRow
            label="Eave Overhang"
            valueText={`${outlineOpts.overhang} vox`}
            min={0}
            max={4}
            step={1}
            value={outlineOpts.overhang}
            onChange={(v) => onChangeOutline({ ...outlineOpts, overhang: v })}
          />
        )}

        <div className="grid grid-cols-2 gap-2">
          <ColorSwatchField
            label="Primary Color"
            value={outlineOpts.color}
            onChange={(hex) => onChangeOutline({ ...outlineOpts, color: hex })}
          />
          <ColorSwatchField
            label={outlineOpts.mode === 'edge_trim' ? 'Corner Accent' : 'Secondary Trim'}
            value={outlineOpts.secondaryColor}
            onChange={(hex) => onChangeOutline({ ...outlineOpts, secondaryColor: hex })}
          />
        </div>
      </div>
    );
  }

  /* ==================== SURFACE PATTERNS ==================== */
  if (activeTab === 'pattern') {
    const kinds: Array<{ id: SurfacePatternKind; label: string }> = [
      { id: 'circuit', label: 'Circuit PCB' },
      { id: 'rivets', label: 'Riveted' },
      { id: 'honeycomb', label: 'Honeycomb' },
      { id: 'checker', label: 'Checker' },
      { id: 'wood_grain', label: 'Wood Grain' },
    ];
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[var(--vxl-text-muted)]">Surface Pattern</span>
          <button
            type="button"
            onClick={() =>
              onChangePattern({ ...patternOpts, seed: Math.floor(Math.random() * 9999) })
            }
            className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
          >
            <Dices className="w-3 h-3" /> #{patternOpts.seed}
          </button>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
          {kinds.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => onChangePattern({ ...patternOpts, kind: k.id })}
              className={`h-7 px-1 rounded text-[11px] font-medium truncate cursor-pointer ${
                patternOpts.kind === k.id
                  ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                  : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        <SliderRow
          label="Pattern Cell Scale"
          valueText={`${patternOpts.scale} vox`}
          min={2}
          max={12}
          step={1}
          value={patternOpts.scale}
          onChange={(v) => onChangePattern({ ...patternOpts, scale: v })}
        />

        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-xs cursor-pointer">
            <span>Extrude Relief</span>
            <input
              type="checkbox"
              checked={patternOpts.relief}
              onChange={(e) => onChangePattern({ ...patternOpts, relief: e.target.checked })}
              className="accent-[var(--vxl-accent)]"
            />
          </label>
          <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-xs cursor-pointer">
            <span>Walls Only</span>
            <input
              type="checkbox"
              checked={patternOpts.applyWallsOnly}
              onChange={(e) =>
                onChangePattern({ ...patternOpts, applyWallsOnly: e.target.checked })
              }
              className="accent-[var(--vxl-accent)]"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <ColorSwatchField
            label="Base"
            value={patternOpts.baseColor}
            onChange={(hex) => onChangePattern({ ...patternOpts, baseColor: hex })}
          />
          <ColorSwatchField
            label="Accent"
            value={patternOpts.accentColor}
            onChange={(hex) => onChangePattern({ ...patternOpts, accentColor: hex })}
          />
          <ColorSwatchField
            label="Seam / Trim"
            value={patternOpts.secondaryColor}
            onChange={(hex) => onChangePattern({ ...patternOpts, secondaryColor: hex })}
          />
        </div>
      </div>
    );
  }

  /* ==================== SHATTER / FRACTURE ==================== */
  if (activeTab === 'shatter') {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[var(--vxl-text-muted)]">
            Voronoi Fracture Settings
          </span>
          <button
            type="button"
            onClick={() =>
              onChangeShatter({ ...shatterOpts, seed: Math.floor(Math.random() * 9999) })
            }
            className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
          >
            <Dices className="w-3 h-3" /> #{shatterOpts.seed}
          </button>
        </div>

        <SliderRow
          label="Fracture Shards"
          valueText={`${shatterOpts.cellCount}`}
          min={2}
          max={28}
          step={1}
          value={shatterOpts.cellCount}
          onChange={(v) => onChangeShatter({ ...shatterOpts, cellCount: v })}
        />
        <SliderRow
          label="Explosion Spread / Gap"
          valueText={`${shatterOpts.gap} vox`}
          min={0}
          max={12}
          step={1}
          value={shatterOpts.gap}
          onChange={(v) => onChangeShatter({ ...shatterOpts, gap: v })}
        />
        <SliderRow
          label="Vertical Debris Drift"
          valueText={`${shatterOpts.verticalDrift} vox`}
          min={0}
          max={10}
          step={1}
          value={shatterOpts.verticalDrift}
          onChange={(v) => onChangeShatter({ ...shatterOpts, verticalDrift: v })}
        />
        <SliderRow
          label="Darken at Edges (Crack Seam)"
          valueText={`${Math.round(shatterOpts.crackDarken * 100)}%`}
          min={0}
          max={1}
          step={0.05}
          value={shatterOpts.crackDarken}
          onChange={(v) => onChangeShatter({ ...shatterOpts, crackDarken: v })}
        />
        <SliderRow
          label="Remove Random Chunks"
          valueText={`${Math.round(shatterOpts.deleteFraction * 100)}%`}
          min={0}
          max={0.65}
          step={0.05}
          value={shatterOpts.deleteFraction}
          onChange={(v) => onChangeShatter({ ...shatterOpts, deleteFraction: v })}
        />
        {onToggleSplitIntoShapes && (
          <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-xs cursor-pointer">
            <div>
              <span className="font-medium text-[var(--vxl-text-primary)] block">
                Split into separate shapes
              </span>
              <span className="text-[11px] text-[var(--vxl-text-muted)]">
                Places each fractured shard into its own shape under one group folder
              </span>
            </div>
            <input
              type="checkbox"
              checked={Boolean(splitIntoShapes)}
              onChange={(e) => onToggleSplitIntoShapes(e.target.checked)}
              className="accent-[var(--vxl-accent)] w-4 h-4 shrink-0"
            />
          </label>
        )}
      </div>
    );
  }

  /* ==================== DITHER & COLOR REMAP ==================== */
  if (activeTab === 'dither') {
    const modes: Array<{ id: DitherMode; label: string }> = [
      { id: 'bayer_dither', label: 'Bayer Dither' },
      { id: 'biome_bands', label: 'Biome Bands' },
      { id: 'directional_wash', label: 'Gradient Wash' },
    ];
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-1.5">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeDither({ ...ditherOpts, mode: m.id })}
              className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                ditherOpts.mode === m.id
                  ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                  : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(['x', 'y', 'z'] as const).map((ax) => (
            <button
              key={ax}
              type="button"
              onClick={() => onChangeDither({ ...ditherOpts, axis: ax })}
              className={`h-7 rounded text-xs font-mono uppercase cursor-pointer ${
                ditherOpts.axis === ax
                  ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                  : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
              }`}
            >
              {ax}-Axis
            </button>
          ))}
        </div>

        <SliderRow
          label="Blend Strength"
          valueText={`${Math.round(ditherOpts.mixStrength * 100)}%`}
          min={0.05}
          max={1}
          step={0.05}
          value={ditherOpts.mixStrength}
          onChange={(v) => onChangeDither({ ...ditherOpts, mixStrength: v })}
        />

        <SliderRow
          label="Edge Jitter"
          valueText={`${Math.round(ditherOpts.bandJitter * 100)}%`}
          min={0}
          max={0.25}
          step={0.01}
          value={ditherOpts.bandJitter}
          onChange={(v) => onChangeDither({ ...ditherOpts, bandJitter: v })}
        />

        <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-xs cursor-pointer">
          <span>Preserve Original Shading / Luminance</span>
          <input
            type="checkbox"
            checked={ditherOpts.preserveLuminance}
            onChange={(e) =>
              onChangeDither({ ...ditherOpts, preserveLuminance: e.target.checked })
            }
            className="accent-[var(--vxl-accent)]"
          />
        </label>

        <div className={`grid gap-2 ${ditherOpts.mode === 'bayer_dither' ? 'grid-cols-2' : ditherOpts.mode === 'directional_wash' ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}`}>
          <ColorSwatchField
            label={ditherOpts.mode === 'biome_bands' ? 'Low / Sand' : 'Start'}
            value={ditherOpts.colorA}
            onChange={(hex) => onChangeDither({ ...ditherOpts, colorA: hex })}
          />
          <ColorSwatchField
            label={ditherOpts.mode === 'biome_bands' ? 'Mid / Grass' : ditherOpts.mode === 'bayer_dither' ? 'End' : 'Middle'}
            value={ditherOpts.colorB}
            onChange={(hex) => onChangeDither({ ...ditherOpts, colorB: hex })}
          />
          {ditherOpts.mode !== 'bayer_dither' && (
            <ColorSwatchField
              label={ditherOpts.mode === 'biome_bands' ? 'Cliff / Rock' : 'End'}
              value={ditherOpts.colorC}
              onChange={(hex) => onChangeDither({ ...ditherOpts, colorC: hex })}
            />
          )}
          {ditherOpts.mode === 'biome_bands' && (
            <ColorSwatchField
              label="Peak / Snow"
              value={ditherOpts.colorD}
              onChange={(hex) => onChangeDither({ ...ditherOpts, colorD: hex })}
            />
          )}
        </div>
      </div>
    );
  }

  /* ==================== CLEANUP ==================== */
  if (activeTab === 'cleanup') {
    const modes: Array<{ id: CleanupMode; label: string }> = [
      { id: 'remove_specks', label: 'Remove Specks' },
      { id: 'fill_pinholes', label: 'Fill Pinholes' },
      { id: 'thicken', label: 'Thicken Stems' },
    ];
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-1.5">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeCleanup({ ...cleanupOpts, mode: m.id })}
              className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                cleanupOpts.mode === m.id
                  ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                  : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {cleanupOpts.mode === 'remove_specks' ? (
          <SliderRow
            label="Minimum Floating Cluster Size"
            valueText={`${cleanupOpts.minClusterSize} vox`}
            min={2}
            max={30}
            step={1}
            value={cleanupOpts.minClusterSize}
            onChange={(v) => onChangeCleanup({ ...cleanupOpts, minClusterSize: v })}
          />
        ) : (
          <SliderRow
            label="Passes"
            valueText={`${cleanupOpts.passes}`}
            min={1}
            max={3}
            step={1}
            value={cleanupOpts.passes}
            onChange={(v) => onChangeCleanup({ ...cleanupOpts, passes: v })}
          />
        )}

        {cleanupOpts.mode === 'fill_pinholes' && (
          <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-xs cursor-pointer">
            <span>Strict Mode (5+ surrounding voxels)</span>
            <input
              type="checkbox"
              checked={cleanupOpts.onlyEmptyInterior}
              onChange={(e) =>
                onChangeCleanup({ ...cleanupOpts, onlyEmptyInterior: e.target.checked })
              }
              className="accent-[var(--vxl-accent)]"
            />
          </label>
        )}

        <p className="text-[11px] text-[var(--vxl-text-muted)] leading-relaxed">
          {cleanupOpts.mode === 'remove_specks' &&
            'Deletes stray disconnected floating dust clusters smaller than the threshold.'}
          {cleanupOpts.mode === 'fill_pinholes' &&
            'Closes tiny missing gaps and interior pinholes for cleaner meshes and STL prints.'}
          {cleanupOpts.mode === 'thicken' &&
            'Expands thin geometry by 1 voxel per pass so fragile bridges and limbs survive 3D printing.'}
        </p>
      </div>
    );
  }

  /* ==================== MIRROR & KALEIDOSCOPE SYMMETRY ==================== */
  if (activeTab === 'symmetry') {
    const modes: Array<{ id: SymmetryModMode; label: string }> = [
      { id: 'axis_mirror', label: 'Axis Mirror Fold' },
      { id: 'kaleidoscope', label: 'Radial Kaleidoscope' },
    ];
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-1.5">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeSymmetry({ ...symmetryOpts, mode: m.id })}
              className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                symmetryOpts.mode === m.id
                  ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                  : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {symmetryOpts.mode === 'axis_mirror' ? (
          <>
            <div className="grid grid-cols-3 gap-1.5">
              {(['x', 'y', 'z'] as const).map((ax) => (
                <button
                  key={ax}
                  type="button"
                  onClick={() => onChangeSymmetry({ ...symmetryOpts, axis: ax })}
                  className={`h-7 rounded text-xs font-mono uppercase cursor-pointer ${
                    symmetryOpts.axis === ax
                      ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                      : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                  }`}
                >
                  {ax}-Axis
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeSymmetry({ ...symmetryOpts, mirrorPositiveToNegative: true })
                }
                className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                  symmetryOpts.mirrorPositiveToNegative
                    ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                }`}
              >
                +{symmetryOpts.axis.toUpperCase()} → -{symmetryOpts.axis.toUpperCase()}
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeSymmetry({ ...symmetryOpts, mirrorPositiveToNegative: false })
                }
                className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                  !symmetryOpts.mirrorPositiveToNegative
                    ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                }`}
              >
                -{symmetryOpts.axis.toUpperCase()} → +{symmetryOpts.axis.toUpperCase()}
              </button>
            </div>
            <SliderRow
              label="Center Gap Offset"
              valueText={`${symmetryOpts.gapOffset} vox`}
              min={0}
              max={6}
              step={1}
              value={symmetryOpts.gapOffset}
              onChange={(v) => onChangeSymmetry({ ...symmetryOpts, gapOffset: v })}
            />
          </>
        ) : (
          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--vxl-text-muted)] block">
              Radial Symmetry Folds
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {[4, 6, 8, 12].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => onChangeSymmetry({ ...symmetryOpts, folds: f })}
                  className={`h-8 rounded text-xs font-mono cursor-pointer ${
                    symmetryOpts.folds === f
                      ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                      : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                  }`}
                >
                  {f}-way
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
};
