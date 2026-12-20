import React from 'react';
import { CustomColorInput } from './CustomColorInput';
import {
  FloraScatterModifierOptions,
  IslandTaperModifierOptions,
  IvyOvergrowModifierOptions,
  ProceduralModifierType,
  TerracesModifierOptions,
} from '../types/voxel';

interface V11ModifierControlsProps {
  activeTab: ProceduralModifierType;
  islandTaperOpts: IslandTaperModifierOptions;
  setIslandTaperOpts: React.Dispatch<React.SetStateAction<IslandTaperModifierOptions>>;
  floraScatterOpts: FloraScatterModifierOptions;
  setFloraScatterOpts: React.Dispatch<React.SetStateAction<FloraScatterModifierOptions>>;
  terracesOpts: TerracesModifierOptions;
  setTerracesOpts: React.Dispatch<React.SetStateAction<TerracesModifierOptions>>;
  ivyOvergrowOpts: IvyOvergrowModifierOptions;
  setIvyOvergrowOpts: React.Dispatch<React.SetStateAction<IvyOvergrowModifierOptions>>;
}

const Slider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  fmt?: (v: number) => string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, fmt, onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-[var(--vxl-text-muted)]">{label}</span>
      <span className="font-mono text-[var(--vxl-text-secondary)]">
        {fmt ? fmt(value) : value}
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

export const V11ModifierControls: React.FC<V11ModifierControlsProps> = ({
  activeTab,
  islandTaperOpts,
  setIslandTaperOpts,
  floraScatterOpts,
  setFloraScatterOpts,
  terracesOpts,
  setTerracesOpts,
  ivyOvergrowOpts,
  setIvyOvergrowOpts,
}) => {
  if (activeTab === 'island_taper') {
    return (
      <div className="space-y-3">
        <p className="text-[11px] text-[var(--vxl-text-muted)]">
          Extrudes a tapered rocky underside with dirt strata and hanging vines beneath any shape.
        </p>
        <Slider
          label="Underside Depth"
          value={islandTaperOpts.depth}
          min={3}
          max={40}
          step={1}
          fmt={(v) => `${v} v`}
          onChange={(v) => setIslandTaperOpts((o) => ({ ...o, depth: v }))}
        />
        <Slider
          label="Rock Jaggedness"
          value={islandTaperOpts.roughness}
          min={0.1}
          max={1.2}
          step={0.05}
          fmt={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => setIslandTaperOpts((o) => ({ ...o, roughness: v }))}
        />
        <Slider
          label="Hanging Vines"
          value={islandTaperOpts.vineChance}
          min={0}
          max={0.7}
          step={0.02}
          fmt={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => setIslandTaperOpts((o) => ({ ...o, vineChance: v }))}
        />
        <div className="grid grid-cols-3 gap-2">
          <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
            <span>Stone</span>
            <CustomColorInput
              value={islandTaperOpts.stoneColor}
              onChange={(e) => setIslandTaperOpts((o) => ({ ...o, stoneColor: e.target.value }))}
              className="w-5 h-5 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
            <span>Dirt</span>
            <CustomColorInput
              value={islandTaperOpts.dirtColor}
              onChange={(e) => setIslandTaperOpts((o) => ({ ...o, dirtColor: e.target.value }))}
              className="w-5 h-5 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
            <span>Vines</span>
            <CustomColorInput
              value={islandTaperOpts.vineColor}
              onChange={(e) => setIslandTaperOpts((o) => ({ ...o, vineColor: e.target.value }))}
              className="w-5 h-5 cursor-pointer"
            />
          </label>
        </div>
      </div>
    );
  }

  if (activeTab === 'flora_scatter') {
    return (
      <div className="space-y-3">
        <p className="text-[11px] text-[var(--vxl-text-muted)]">
          Scatters 3D grass tufts, wildflowers, and pebbles across exposed upward-facing surfaces.
        </p>
        <Slider
          label="Grass Density"
          value={floraScatterOpts.density}
          min={0.05}
          max={0.85}
          step={0.02}
          fmt={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => setFloraScatterOpts((o) => ({ ...o, density: v }))}
        />
        <Slider
          label="Grass Height"
          value={floraScatterOpts.grassHeight}
          min={1}
          max={5}
          step={1}
          fmt={(v) => `${v} v`}
          onChange={(v) => setFloraScatterOpts((o) => ({ ...o, grassHeight: v }))}
        />
        <Slider
          label="Wildflowers"
          value={floraScatterOpts.flowerChance}
          min={0}
          max={0.75}
          step={0.02}
          fmt={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => setFloraScatterOpts((o) => ({ ...o, flowerChance: v }))}
        />
        <Slider
          label="Pebbles"
          value={floraScatterOpts.pebbleChance}
          min={0}
          max={0.5}
          step={0.02}
          fmt={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => setFloraScatterOpts((o) => ({ ...o, pebbleChance: v }))}
        />
        <div className="grid grid-cols-3 gap-2">
          <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
            <span>Grass</span>
            <CustomColorInput
              value={floraScatterOpts.grassColor}
              onChange={(e) => setFloraScatterOpts((o) => ({ ...o, grassColor: e.target.value }))}
              className="w-5 h-5 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
            <span>Flower</span>
            <CustomColorInput
              value={floraScatterOpts.flowerColor}
              onChange={(e) => setFloraScatterOpts((o) => ({ ...o, flowerColor: e.target.value }))}
              className="w-5 h-5 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
            <span>Stone</span>
            <CustomColorInput
              value={floraScatterOpts.pebbleColor}
              onChange={(e) => setFloraScatterOpts((o) => ({ ...o, pebbleColor: e.target.value }))}
              className="w-5 h-5 cursor-pointer"
            />
          </label>
        </div>
      </div>
    );
  }

  if (activeTab === 'terraces') {
    return (
      <div className="space-y-3">
        <p className="text-[11px] text-[var(--vxl-text-muted)]">
          Carves layered geological steps and sedimentary color strata across terrain or rocks.
        </p>
        <Slider
          label="Step Height"
          value={terracesOpts.stepHeight}
          min={2}
          max={8}
          step={1}
          fmt={(v) => `${v} v`}
          onChange={(v) => setTerracesOpts((o) => ({ ...o, stepHeight: v }))}
        />
        <Slider
          label="Strata Band Strength"
          value={terracesOpts.strataStrength}
          min={0}
          max={1}
          step={0.05}
          fmt={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => setTerracesOpts((o) => ({ ...o, strataStrength: v }))}
        />
        <label className="flex items-center justify-between text-[11px] cursor-pointer">
          <span className="text-[var(--vxl-text-secondary)]">Overhang Cliff Lips</span>
          <input
            type="checkbox"
            checked={terracesOpts.lipOverhang}
            onChange={(e) => setTerracesOpts((o) => ({ ...o, lipOverhang: e.target.checked }))}
            className="accent-[var(--vxl-accent)] w-3.5 h-3.5"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
            <span>Band A</span>
            <CustomColorInput
              value={terracesOpts.bandColorA}
              onChange={(e) => setTerracesOpts((o) => ({ ...o, bandColorA: e.target.value }))}
              className="w-5 h-5 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
            <span>Band B</span>
            <CustomColorInput
              value={terracesOpts.bandColorB}
              onChange={(e) => setTerracesOpts((o) => ({ ...o, bandColorB: e.target.value }))}
              className="w-5 h-5 cursor-pointer"
            />
          </label>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-[var(--vxl-text-muted)]">
        Grows climbing ivy tendrils up vertical walls and pools moss inside concave corners.
      </p>
      <Slider
        label="Overgrowth Coverage"
        value={ivyOvergrowOpts.coverage}
        min={0.1}
        max={1}
        step={0.05}
        fmt={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => setIvyOvergrowOpts((o) => ({ ...o, coverage: v }))}
      />
      <Slider
        label="Climb Height"
        value={ivyOvergrowOpts.climbHeight}
        min={2}
        max={20}
        step={1}
        fmt={(v) => `${v} v`}
        onChange={(v) => setIvyOvergrowOpts((o) => ({ ...o, climbHeight: v }))}
      />
      <Slider
        label="Blossoms"
        value={ivyOvergrowOpts.blossomChance}
        min={0}
        max={0.5}
        step={0.02}
        fmt={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => setIvyOvergrowOpts((o) => ({ ...o, blossomChance: v }))}
      />
      <div className="grid grid-cols-3 gap-2">
        <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
          <span>Ivy</span>
          <CustomColorInput
            value={ivyOvergrowOpts.ivyColor}
            onChange={(e) => setIvyOvergrowOpts((o) => ({ ...o, ivyColor: e.target.value }))}
            className="w-5 h-5 cursor-pointer"
          />
        </label>
        <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
          <span>Moss</span>
          <CustomColorInput
            value={ivyOvergrowOpts.mossColor}
            onChange={(e) => setIvyOvergrowOpts((o) => ({ ...o, mossColor: e.target.value }))}
            className="w-5 h-5 cursor-pointer"
          />
        </label>
        <label className="flex items-center justify-between px-2 h-7 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-[10px]">
          <span>Bloom</span>
          <CustomColorInput
            value={ivyOvergrowOpts.blossomColor}
            onChange={(e) => setIvyOvergrowOpts((o) => ({ ...o, blossomColor: e.target.value }))}
            className="w-5 h-5 cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
};
