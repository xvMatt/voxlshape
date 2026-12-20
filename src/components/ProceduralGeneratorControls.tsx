import React from 'react';
import { CustomColorInput } from './CustomColorInput';
import { Dices, Upload } from 'lucide-react';
import {
  BridgeGeneratorOptions,
  BridgeStyle,
  BuildingGeneratorOptions,
  BuildingStyle,
  BuildingWindowMode,
  ConduitGeneratorOptions,
  ConduitKind,
  ConduitLayout,
  FenceGeneratorOptions,
  FenceKind,
  NatureGeneratorOptions,
  NatureKind,
  PropGeneratorOptions,
  PropKind,
  ShapePrimitiveType,
  SpiralStairsGeneratorOptions,
  TerrainGeneratorOptions,
  TerrainMode,
  TextExtrudeMode,
  TextGeneratorOptions,
  TextSourceMode,
  WaterGeneratorOptions,
  WaterKind,
} from '../types/voxel';
import {
  BRIDGE_PRESETS,
  BUILDING_PRESETS,
  CONDUIT_PRESETS,
  FENCE_PRESETS,
  NATURE_PRESETS,
  PROP_PRESETS,
  TERRAIN_PRESETS,
  WATER_PRESETS,
} from '../engine/shapeGenerators';
import { cacheImageDataUrlForVoxelizer } from '../engine/extraGenerators';

interface ProceduralGeneratorControlsProps {
  selectedType: ShapePrimitiveType;
  seed: number;
  onRandomizeSeed: () => void;
  onApplyDefaultSize: (size: [number, number, number]) => void;

  terrainOpts: TerrainGeneratorOptions;
  onChangeTerrain: (next: TerrainGeneratorOptions) => void;

  buildingOpts: BuildingGeneratorOptions;
  onChangeBuilding: (next: BuildingGeneratorOptions) => void;

  spiralOpts: SpiralStairsGeneratorOptions;
  onChangeSpiral: (next: SpiralStairsGeneratorOptions) => void;

  bridgeOpts: BridgeGeneratorOptions;
  onChangeBridge: (next: BridgeGeneratorOptions) => void;

  natureOpts: NatureGeneratorOptions;
  onChangeNature: (next: NatureGeneratorOptions) => void;

  conduitOpts: ConduitGeneratorOptions;
  onChangeConduit: (next: ConduitGeneratorOptions) => void;

  textOpts: TextGeneratorOptions;
  onChangeText: (next: TextGeneratorOptions) => void;

  fenceOpts: FenceGeneratorOptions;
  onChangeFence: (next: FenceGeneratorOptions) => void;

  waterOpts: WaterGeneratorOptions;
  onChangeWater: (next: WaterGeneratorOptions) => void;

  propOpts: PropGeneratorOptions;
  onChangeProp: (next: PropGeneratorOptions) => void;
}

const TERRAIN_MODES: TerrainMode[] = ['island', 'hills', 'mesa', 'crater', 'peaks'];
const BUILDING_STYLES: BuildingStyle[] = ['cottage', 'manor', 'pagoda', 'tower', 'modern'];
const BRIDGE_STYLES: BridgeStyle[] = ['stone_arch', 'rope_suspension', 'wooden_truss', 'aqueduct'];
const NATURE_KINDS: NatureKind[] = ['crystal', 'cloud', 'bush'];
const CONDUIT_KINDS: ConduitKind[] = ['cable', 'chain', 'pipe'];
const FENCE_KINDS: FenceKind[] = [
  'picket',
  'ranch',
  'stone_wall',
  'curtain_wall',
  'hedge',
  'cobble_path',
];
const WATER_KINDS: WaterKind[] = ['waterfall', 'river', 'campfire', 'smoke'];
const PROP_KINDS: PropKind[] = [
  'table',
  'chair',
  'bed',
  'bookshelf',
  'crate',
  'lantern',
  'boat',
  'wheel',
];

function ColorChip({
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

export const ProceduralGeneratorControls: React.FC<ProceduralGeneratorControlsProps> = ({
  selectedType,
  seed,
  onRandomizeSeed,
  onApplyDefaultSize,
  terrainOpts,
  onChangeTerrain,
  buildingOpts,
  onChangeBuilding,
  spiralOpts,
  onChangeSpiral,
  bridgeOpts,
  onChangeBridge,
  natureOpts,
  onChangeNature,
  conduitOpts,
  onChangeConduit,
  textOpts,
  onChangeText,
  fenceOpts,
  onChangeFence,
  waterOpts,
  onChangeWater,
  propOpts,
  onChangeProp,
}) => {
  /* ==================== TERRAIN / FLOATING ISLAND ==================== */
  if (selectedType === 'terrain') {
    return (
      <div className="space-y-3 pt-2 border-t border-[var(--vxl-border-subtle)]">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--vxl-text-primary)]">
              Terrain Preset
            </span>
            <button
              type="button"
              onClick={onRandomizeSeed}
              className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
            >
              <Dices className="w-3 h-3" /> #{seed}
            </button>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
            {TERRAIN_MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  const pr = TERRAIN_PRESETS[m];
                  onChangeTerrain({ ...pr.options });
                  onApplyDefaultSize(pr.defaultSize);
                }}
                className={`h-7 px-1.5 rounded text-[11px] font-medium truncate cursor-pointer ${
                  terrainOpts.mode === m
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                }`}
              >
                {TERRAIN_PRESETS[m].label.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Noise Scale</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {terrainOpts.noiseScale.toFixed(1)}
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={4}
              step={0.1}
              value={terrainOpts.noiseScale}
              onChange={(e) => onChangeTerrain({ ...terrainOpts, noiseScale: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Steepness</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {terrainOpts.steepness.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.2}
              max={2}
              step={0.05}
              value={terrainOpts.steepness}
              onChange={(e) => onChangeTerrain({ ...terrainOpts, steepness: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          {terrainOpts.mode === 'island' ? (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--vxl-text-secondary)]">Underside Taper</span>
                <span className="font-mono text-[var(--vxl-text-primary)]">
                  {terrainOpts.undersideTaper.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.35}
                max={1.6}
                step={0.05}
                value={terrainOpts.undersideTaper}
                onChange={(e) =>
                  onChangeTerrain({ ...terrainOpts, undersideTaper: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--vxl-text-secondary)]">Water / Lava Level</span>
                <span className="font-mono text-[var(--vxl-text-primary)]">
                  {terrainOpts.waterLevel <= 0.01 ? 'Off' : `${Math.round(terrainOpts.waterLevel * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.75}
                step={0.02}
                value={terrainOpts.waterLevel}
                onChange={(e) =>
                  onChangeTerrain({ ...terrainOpts, waterLevel: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>
          )}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Terrace Steps</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {terrainOpts.terracing < 2 ? 'Smooth' : `${terrainOpts.terracing}`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              value={terrainOpts.terracing}
              onChange={(e) => onChangeTerrain({ ...terrainOpts, terracing: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <ColorChip
            label="Top / Grass"
            value={terrainOpts.topColor}
            onChange={(hex) => onChangeTerrain({ ...terrainOpts, topColor: hex })}
          />
          <ColorChip
            label="Subsoil"
            value={terrainOpts.subsoilColor}
            onChange={(hex) => onChangeTerrain({ ...terrainOpts, subsoilColor: hex })}
          />
          <ColorChip
            label="Stone"
            value={terrainOpts.stoneColor}
            onChange={(hex) => onChangeTerrain({ ...terrainOpts, stoneColor: hex })}
          />
          <ColorChip
            label="Liquid"
            value={terrainOpts.waterColor}
            onChange={(hex) => onChangeTerrain({ ...terrainOpts, waterColor: hex })}
          />
        </div>
      </div>
    );
  }

  /* ==================== BUILDING / COTTAGE / TOWER ==================== */
  if (selectedType === 'building') {
    return (
      <div className="space-y-3 pt-2 border-t border-[var(--vxl-border-subtle)]">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--vxl-text-primary)]">
              Architecture Style
            </span>
            <button
              type="button"
              onClick={onRandomizeSeed}
              className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
            >
              <Dices className="w-3 h-3" /> #{seed}
            </button>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
            {BUILDING_STYLES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  const pr = BUILDING_PRESETS[st];
                  onChangeBuilding({ ...pr.options });
                  onApplyDefaultSize(pr.defaultSize);
                }}
                className={`h-7 px-1.5 rounded text-[11px] font-medium truncate cursor-pointer ${
                  buildingOpts.style === st
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                }`}
              >
                {BUILDING_PRESETS[st].label.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Floors</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">{buildingOpts.floors}</span>
            </div>
            <input
              type="range"
              min={1}
              max={8}
              value={buildingOpts.floors}
              onChange={(e) => onChangeBuilding({ ...buildingOpts, floors: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Roof Height</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {Math.round(buildingOpts.roofHeightRatio * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.12}
              max={0.55}
              step={0.02}
              value={buildingOpts.roofHeightRatio}
              onChange={(e) =>
                onChangeBuilding({ ...buildingOpts, roofHeightRatio: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Roof Overhang</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {buildingOpts.roofOverhang} vox
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={4}
              value={buildingOpts.roofOverhang}
              onChange={(e) =>
                onChangeBuilding({ ...buildingOpts, roofOverhang: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Window Spacing</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {buildingOpts.windowSpacing}
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={8}
              value={buildingOpts.windowSpacing}
              onChange={(e) =>
                onChangeBuilding({ ...buildingOpts, windowSpacing: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'lit', label: 'Lit Glass' },
              { id: 'dark', label: 'Dark Glass' },
              { id: 'open', label: 'Open Cutout' },
            ] as Array<{ id: BuildingWindowMode; label: string }>
          ).map((wm) => (
            <button
              key={wm.id}
              type="button"
              onClick={() => onChangeBuilding({ ...buildingOpts, windowMode: wm.id })}
              className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                buildingOpts.windowMode === wm.id
                  ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                  : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
              }`}
            >
              {wm.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-xs cursor-pointer">
            <span>Front Doorway</span>
            <input
              type="checkbox"
              checked={buildingOpts.addDoor}
              onChange={(e) => onChangeBuilding({ ...buildingOpts, addDoor: e.target.checked })}
              className="accent-[var(--vxl-accent)]"
            />
          </label>
          <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-xs cursor-pointer">
            <span>Chimney & Smoke</span>
            <input
              type="checkbox"
              checked={buildingOpts.addChimney}
              onChange={(e) => onChangeBuilding({ ...buildingOpts, addChimney: e.target.checked })}
              className="accent-[var(--vxl-accent)]"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <ColorChip
            label="Walls"
            value={buildingOpts.wallColor}
            onChange={(hex) => onChangeBuilding({ ...buildingOpts, wallColor: hex })}
          />
          <ColorChip
            label="Roof"
            value={buildingOpts.roofColor}
            onChange={(hex) => onChangeBuilding({ ...buildingOpts, roofColor: hex })}
          />
          <ColorChip
            label="Trim"
            value={buildingOpts.trimColor}
            onChange={(hex) => onChangeBuilding({ ...buildingOpts, trimColor: hex })}
          />
          <ColorChip
            label="Windows"
            value={buildingOpts.windowColor}
            onChange={(hex) => onChangeBuilding({ ...buildingOpts, windowColor: hex })}
          />
        </div>
      </div>
    );
  }

  /* ==================== SPIRAL STAIRCASE ==================== */
  if (selectedType === 'spiral_stairs') {
    return (
      <div className="space-y-3 pt-2 border-t border-[var(--vxl-border-subtle)]">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Full Turns</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {spiralOpts.turns.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={6}
              step={0.25}
              value={spiralOpts.turns}
              onChange={(e) => onChangeSpiral({ ...spiralOpts, turns: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Center Pillar</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {spiralOpts.pillarRadius === 0 ? 'Open' : `r=${spiralOpts.pillarRadius.toFixed(1)}`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={6}
              step={0.5}
              value={spiralOpts.pillarRadius}
              onChange={(e) =>
                onChangeSpiral({ ...spiralOpts, pillarRadius: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Railing Height</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {spiralOpts.railingHeight === 0 ? 'None' : `${spiralOpts.railingHeight} vox`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={8}
              value={spiralOpts.railingHeight}
              onChange={(e) =>
                onChangeSpiral({ ...spiralOpts, railingHeight: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Step Thickness</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {spiralOpts.stepThickness}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={4}
              value={spiralOpts.stepThickness}
              onChange={(e) =>
                onChangeSpiral({ ...spiralOpts, stepThickness: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>
        </div>

        <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-xs cursor-pointer">
          <span>Clockwise Spiral Direction</span>
          <input
            type="checkbox"
            checked={spiralOpts.clockwise}
            onChange={(e) => onChangeSpiral({ ...spiralOpts, clockwise: e.target.checked })}
            className="accent-[var(--vxl-accent)]"
          />
        </label>

        <div className="grid grid-cols-3 gap-2">
          <ColorChip
            label="Steps"
            value={spiralOpts.stepColor}
            onChange={(hex) => onChangeSpiral({ ...spiralOpts, stepColor: hex })}
          />
          <ColorChip
            label="Pillar"
            value={spiralOpts.pillarColor}
            onChange={(hex) => onChangeSpiral({ ...spiralOpts, pillarColor: hex })}
          />
          <ColorChip
            label="Railing"
            value={spiralOpts.railingColor}
            onChange={(hex) => onChangeSpiral({ ...spiralOpts, railingColor: hex })}
          />
        </div>
      </div>
    );
  }

  /* ==================== ARCHED & SUSPENSION BRIDGE ==================== */
  if (selectedType === 'bridge') {
    return (
      <div className="space-y-3 pt-2 border-t border-[var(--vxl-border-subtle)]">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[var(--vxl-text-primary)] block">
            Bridge Style
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
            {BRIDGE_STYLES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  const pr = BRIDGE_PRESETS[st];
                  onChangeBridge({ ...pr.options });
                  onApplyDefaultSize(pr.defaultSize);
                }}
                className={`h-7 px-1.5 rounded text-[11px] font-medium truncate cursor-pointer ${
                  bridgeOpts.style === st
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                }`}
              >
                {BRIDGE_PRESETS[st].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">
                {bridgeOpts.style === 'rope_suspension' ? 'Cable Sag' : 'Arch Height'}
              </span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {Math.round(bridgeOpts.archHeight * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={0.95}
              step={0.05}
              value={bridgeOpts.archHeight}
              onChange={(e) => onChangeBridge({ ...bridgeOpts, archHeight: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Pillars / Towers</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {bridgeOpts.pillarCount}
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={8}
              value={bridgeOpts.pillarCount}
              onChange={(e) => onChangeBridge({ ...bridgeOpts, pillarCount: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Railing / Truss H</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {bridgeOpts.railingHeight}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={6}
              value={bridgeOpts.railingHeight}
              onChange={(e) =>
                onChangeBridge({ ...bridgeOpts, railingHeight: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Deck Thickness</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {bridgeOpts.deckThickness}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={4}
              value={bridgeOpts.deckThickness}
              onChange={(e) =>
                onChangeBridge({ ...bridgeOpts, deckThickness: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <ColorChip
            label="Deck"
            value={bridgeOpts.deckColor}
            onChange={(hex) => onChangeBridge({ ...bridgeOpts, deckColor: hex })}
          />
          <ColorChip
            label="Pillars"
            value={bridgeOpts.pillarColor}
            onChange={(hex) => onChangeBridge({ ...bridgeOpts, pillarColor: hex })}
          />
          <ColorChip
            label={bridgeOpts.style === 'aqueduct' ? 'Water' : 'Accent'}
            value={bridgeOpts.accentColor}
            onChange={(hex) => onChangeBridge({ ...bridgeOpts, accentColor: hex })}
          />
        </div>
      </div>
    );
  }

  /* ==================== CRYSTAL / CLOUD / BUSH ==================== */
  if (selectedType === 'nature') {
    return (
      <div className="space-y-3 pt-2 border-t border-[var(--vxl-border-subtle)]">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--vxl-text-primary)]">
              Organic Cluster Type
            </span>
            <button
              type="button"
              onClick={onRandomizeSeed}
              className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
            >
              <Dices className="w-3 h-3" /> #{seed}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {NATURE_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  const pr = NATURE_PRESETS[k];
                  onChangeNature({ ...pr.options });
                  onApplyDefaultSize(pr.defaultSize);
                }}
                className={`h-7 px-2 rounded text-[11px] font-medium cursor-pointer ${
                  natureOpts.kind === k
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                }`}
              >
                {NATURE_PRESETS[k].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">
                {natureOpts.kind === 'crystal' ? 'Shards' : 'Puffs'}
              </span>
              <span className="font-mono text-[var(--vxl-text-primary)]">{natureOpts.count}</span>
            </div>
            <input
              type="range"
              min={1}
              max={18}
              value={natureOpts.count}
              onChange={(e) => onChangeNature({ ...natureOpts, count: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Spread</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {natureOpts.spread.toFixed(1)}×
              </span>
            </div>
            <input
              type="range"
              min={0.3}
              max={1.8}
              step={0.1}
              value={natureOpts.spread}
              onChange={(e) => onChangeNature({ ...natureOpts, spread: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">
                {natureOpts.kind === 'bush' ? 'Flowers' : 'Base Detail'}
              </span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {Math.round(natureOpts.detailDensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={natureOpts.detailDensity}
              onChange={(e) =>
                onChangeNature({ ...natureOpts, detailDensity: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <ColorChip
            label="Base"
            value={natureOpts.baseColor}
            onChange={(hex) => onChangeNature({ ...natureOpts, baseColor: hex })}
          />
          <ColorChip
            label="Top / Glow"
            value={natureOpts.tipColor}
            onChange={(hex) => onChangeNature({ ...natureOpts, tipColor: hex })}
          />
          <ColorChip
            label={natureOpts.kind === 'bush' ? 'Flowers' : 'Rock Base'}
            value={natureOpts.accentColor}
            onChange={(hex) => onChangeNature({ ...natureOpts, accentColor: hex })}
          />
        </div>
      </div>
    );
  }

  /* ==================== CABLES, CHAINS & PIPES ==================== */
  if (selectedType === 'conduit') {
    return (
      <div className="space-y-3 pt-2 border-t border-[var(--vxl-border-subtle)]">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[var(--vxl-text-primary)] block">
            Conduit Type
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {CONDUIT_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  const pr = CONDUIT_PRESETS[k];
                  onChangeConduit({ ...pr.options });
                  onApplyDefaultSize(pr.defaultSize);
                }}
                className={`h-7 px-2 rounded text-[11px] font-medium cursor-pointer ${
                  conduitOpts.kind === k
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                }`}
              >
                {CONDUIT_PRESETS[k].label}
              </button>
            ))}
          </div>
        </div>

        {conduitOpts.kind === 'pipe' && (
          <div className="space-y-1">
            <span className="text-[11px] text-[var(--vxl-text-muted)] block">Pipe Route</span>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { id: 'span', label: 'Straight' },
                  { id: 'l_bend', label: 'L-Bend' },
                  { id: 'u_loop', label: 'U-Loop' },
                  { id: 'zigzag', label: '3D Zigzag' },
                ] as Array<{ id: ConduitLayout; label: string }>
              ).map((ly) => (
                <button
                  key={ly.id}
                  type="button"
                  onClick={() => onChangeConduit({ ...conduitOpts, layout: ly.id })}
                  className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                    conduitOpts.layout === ly.id
                      ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                      : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                  }`}
                >
                  {ly.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Thickness</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {conduitOpts.radius.toFixed(1)}
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={6}
              step={0.1}
              value={conduitOpts.radius}
              onChange={(e) => onChangeConduit({ ...conduitOpts, radius: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          {conduitOpts.kind !== 'pipe' && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--vxl-text-secondary)]">Gravity Sag</span>
                <span className="font-mono text-[var(--vxl-text-primary)]">
                  {Math.round(conduitOpts.sag * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={conduitOpts.sag}
                onChange={(e) => onChangeConduit({ ...conduitOpts, sag: Number(e.target.value) })}
                className="w-full"
              />
            </div>
          )}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">
                {conduitOpts.kind === 'pipe' ? 'Flange Gap' : 'Link Size'}
              </span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {conduitOpts.interval}
              </span>
            </div>
            <input
              type="range"
              min={3}
              max={14}
              value={conduitOpts.interval}
              onChange={(e) =>
                onChangeConduit({ ...conduitOpts, interval: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <ColorChip
            label="Primary"
            value={conduitOpts.primaryColor}
            onChange={(hex) => onChangeConduit({ ...conduitOpts, primaryColor: hex })}
          />
          <ColorChip
            label="Flange / Accent"
            value={conduitOpts.accentColor}
            onChange={(hex) => onChangeConduit({ ...conduitOpts, accentColor: hex })}
          />
        </div>
      </div>
    );
  }

  /* ==================== 3D VOXEL TEXT & IMAGE EXTRUDER ==================== */
  if (selectedType === 'text') {
    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        if (!dataUrl) return;
        cacheImageDataUrlForVoxelizer(dataUrl, () => {
          // Force preview re-evaluation once decoded
          onChangeText({ ...textOpts, sourceMode: 'image', imageDataUrl: dataUrl });
        });
      };
      reader.readAsDataURL(file);
    };

    return (
      <div className="space-y-3 pt-2 border-t border-[var(--vxl-border-subtle)]">
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'text', label: '3D Voxel Text' },
              { id: 'image', label: 'Image / Sprite to Voxel' },
            ] as Array<{ id: TextSourceMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeText({ ...textOpts, sourceMode: m.id })}
              className={`h-7 px-2 rounded text-[11px] font-medium cursor-pointer ${
                textOpts.sourceMode === m.id
                  ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                  : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {textOpts.sourceMode === 'text' ? (
          <div className="space-y-2">
            <div className="space-y-1">
              <span className="text-[11px] text-[var(--vxl-text-muted)] block">Text</span>
              <input
                type="text"
                value={textOpts.text}
                onChange={(e) => onChangeText({ ...textOpts, text: e.target.value })}
                placeholder="VXL"
                className="w-full h-8 px-2.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-xs text-[var(--vxl-text-primary)] focus:outline-none focus:border-[var(--vxl-accent)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--vxl-text-muted)] block">Font Family</span>
                <select
                  value={textOpts.fontFamily}
                  onChange={(e) => onChangeText({ ...textOpts, fontFamily: e.target.value })}
                  className="w-full h-7 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px] text-[var(--vxl-text-primary)]"
                >
                  <option value="Inter, system-ui, sans-serif">Sans-Serif</option>
                  <option value="Georgia, serif">Serif</option>
                  <option value="monospace">Monospace</option>
                  <option value="Impact, sans-serif">Impact</option>
                </select>
              </label>
              <label className="flex items-center justify-between p-2 mt-4 h-7 rounded bg-[var(--vxl-bg-control)] text-[11px] cursor-pointer">
                <span>Bold Weight</span>
                <input
                  type="checkbox"
                  checked={textOpts.bold}
                  onChange={(e) => onChangeText({ ...textOpts, bold: e.target.checked })}
                  className="accent-[var(--vxl-accent)]"
                />
              </label>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <label className="w-full h-9 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-dashed border-[var(--vxl-border-strong)] text-xs text-[var(--vxl-text-primary)] flex items-center justify-center gap-2 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{textOpts.imageDataUrl ? 'Replace PNG / JPG Image' : 'Upload PNG / JPG Sprite'}</span>
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--vxl-text-secondary)]">Alpha Threshold</span>
                <span className="font-mono text-[var(--vxl-text-primary)]">
                  {Math.round(textOpts.imageThreshold * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.05}
                value={textOpts.imageThreshold}
                onChange={(e) =>
                  onChangeText({ ...textOpts, imageThreshold: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'extrude', label: 'Solid Extrude' },
              { id: 'heightmap', label: 'Luminance Heightmap' },
            ] as Array<{ id: TextExtrudeMode; label: string }>
          ).map((em) => (
            <button
              key={em.id}
              type="button"
              onClick={() => onChangeText({ ...textOpts, extrudeMode: em.id })}
              className={`h-7 rounded text-[11px] font-medium cursor-pointer ${
                textOpts.extrudeMode === em.id
                  ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                  : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
              }`}
            >
              {em.label}
            </button>
          ))}
        </div>

        <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-xs cursor-pointer">
          <span>Bevel Front Face</span>
          <input
            type="checkbox"
            checked={textOpts.bevelFront}
            onChange={(e) => onChangeText({ ...textOpts, bevelFront: e.target.checked })}
            className="accent-[var(--vxl-accent)]"
          />
        </label>

        {textOpts.sourceMode === 'text' && (
          <div className="grid grid-cols-2 gap-2">
            <ColorChip
              label="Front Face"
              value={textOpts.frontColor}
              onChange={(hex) => onChangeText({ ...textOpts, frontColor: hex })}
            />
            <ColorChip
              label="Extrude Sides"
              value={textOpts.sideColor}
              onChange={(hex) => onChangeText({ ...textOpts, sideColor: hex })}
            />
          </div>
        )}
      </div>
    );
  }

  /* ==================== FENCES, WALLS, HEDGES & PATHS ==================== */
  if (selectedType === 'fence') {
    return (
      <div className="space-y-3 pt-2 border-t border-[var(--vxl-border-subtle)]">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--vxl-text-primary)]">
              Fence / Wall Preset
            </span>
            <button
              type="button"
              onClick={onRandomizeSeed}
              className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
            >
              <Dices className="w-3 h-3" /> #{seed}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
            {FENCE_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  const pr = FENCE_PRESETS[k];
                  onChangeFence({ ...pr.options });
                  onApplyDefaultSize(pr.defaultSize);
                }}
                className={`h-7 px-1.5 rounded text-[11px] font-medium truncate cursor-pointer ${
                  fenceOpts.kind === k
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                }`}
              >
                {FENCE_PRESETS[k].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Post Spacing</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {fenceOpts.postSpacing}
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={12}
              value={fenceOpts.postSpacing}
              onChange={(e) =>
                onChangeFence({ ...fenceOpts, postSpacing: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Center Gate Gap</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {fenceOpts.gateGap === 0 ? 'None' : `${fenceOpts.gateGap} vox`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              value={fenceOpts.gateGap}
              onChange={(e) => onChangeFence({ ...fenceOpts, gateGap: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        </div>

        <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-xs cursor-pointer">
          <span>Add Post Caps / Battlements</span>
          <input
            type="checkbox"
            checked={fenceOpts.addCaps}
            onChange={(e) => onChangeFence({ ...fenceOpts, addCaps: e.target.checked })}
            className="accent-[var(--vxl-accent)]"
          />
        </label>

        <div className="grid grid-cols-3 gap-2">
          <ColorChip
            label="Primary"
            value={fenceOpts.primaryColor}
            onChange={(hex) => onChangeFence({ ...fenceOpts, primaryColor: hex })}
          />
          <ColorChip
            label="Secondary"
            value={fenceOpts.secondaryColor}
            onChange={(hex) => onChangeFence({ ...fenceOpts, secondaryColor: hex })}
          />
          <ColorChip
            label="Accent"
            value={fenceOpts.accentColor}
            onChange={(hex) => onChangeFence({ ...fenceOpts, accentColor: hex })}
          />
        </div>
      </div>
    );
  }

  /* ==================== WATERFALLS, RIVERS, CAMPFIRE & SMOKE ==================== */
  if (selectedType === 'water') {
    return (
      <div className="space-y-3 pt-2 border-t border-[var(--vxl-border-subtle)]">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--vxl-text-primary)]">
              Water & Effect Type
            </span>
            <button
              type="button"
              onClick={onRandomizeSeed}
              className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
            >
              <Dices className="w-3 h-3" /> #{seed}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
            {WATER_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  const pr = WATER_PRESETS[k];
                  onChangeWater({ ...pr.options });
                  onApplyDefaultSize(pr.defaultSize);
                }}
                className={`h-7 px-1.5 rounded text-[11px] font-medium truncate cursor-pointer ${
                  waterOpts.kind === k
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                }`}
              >
                {WATER_PRESETS[k].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">Flow / Width</span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {Math.round(waterOpts.flowWidth * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={1}
              step={0.05}
              value={waterOpts.flowWidth}
              onChange={(e) => onChangeWater({ ...waterOpts, flowWidth: Number(e.target.value) })}
              className="w-full"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--vxl-text-secondary)]">
                {waterOpts.kind === 'campfire' ? 'Ember / Smoke' : 'Foam / Plume'}
              </span>
              <span className="font-mono text-[var(--vxl-text-primary)]">
                {Math.round(waterOpts.foamAmount * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={waterOpts.foamAmount}
              onChange={(e) => onChangeWater({ ...waterOpts, foamAmount: Number(e.target.value) })}
              className="w-full"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <ColorChip
            label="Primary"
            value={waterOpts.primaryColor}
            onChange={(hex) => onChangeWater({ ...waterOpts, primaryColor: hex })}
          />
          <ColorChip
            label="Secondary"
            value={waterOpts.secondaryColor}
            onChange={(hex) => onChangeWater({ ...waterOpts, secondaryColor: hex })}
          />
          <ColorChip
            label="Accent"
            value={waterOpts.accentColor}
            onChange={(hex) => onChangeWater({ ...waterOpts, accentColor: hex })}
          />
        </div>
      </div>
    );
  }

  /* ==================== EVERYDAY PROPS ==================== */
  if (selectedType === 'prop') {
    return (
      <div className="space-y-3 pt-2 border-t border-[var(--vxl-border-subtle)]">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[var(--vxl-text-primary)] block">
            Prop Preset
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
            {PROP_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  const pr = PROP_PRESETS[k];
                  onChangeProp({ ...pr.options });
                  onApplyDefaultSize(pr.defaultSize);
                }}
                className={`h-7 px-1.5 rounded text-[11px] font-medium truncate cursor-pointer ${
                  propOpts.kind === k
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                }`}
              >
                {PROP_PRESETS[k].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <ColorChip
            label="Primary"
            value={propOpts.primaryColor}
            onChange={(hex) => onChangeProp({ ...propOpts, primaryColor: hex })}
          />
          <ColorChip
            label="Secondary"
            value={propOpts.secondaryColor}
            onChange={(hex) => onChangeProp({ ...propOpts, secondaryColor: hex })}
          />
          <ColorChip
            label="Accent"
            value={propOpts.accentColor}
            onChange={(hex) => onChangeProp({ ...propOpts, accentColor: hex })}
          />
        </div>
      </div>
    );
  }

  return null;
};
