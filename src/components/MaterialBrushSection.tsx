import React, { useState } from 'react';
import { Plus, Trash2, RotateCcw, Sparkles, Droplets, SlidersHorizontal, ChevronDown, ChevronRight } from 'lucide-react';
import { BrushPaintTarget, VoxelMaterial } from '../types/voxel';
import { BUILTIN_VOXEL_MATERIALS, getAllAvailableMaterials } from '../engine/voxelMaterials';

interface MaterialBrushSectionProps {
  modelMaterials?: VoxelMaterial[];
  paintTarget: BrushPaintTarget;
  activeMaterialId: string | null;
  hasSelectedShape: boolean;
  onChangePaintTarget: (target: BrushPaintTarget) => void;
  onSelectMaterial: (id: string | null) => void;
  onCreateMaterial: (base?: Partial<VoxelMaterial>) => VoxelMaterial;
  onUpdateMaterial: (id: string, patch: Partial<VoxelMaterial>) => void;
  onDeleteMaterial: (id: string) => void;
  onApplyMaterialToSelected: (id: string | null) => void;
}

const BUILTIN_ID_SET = new Set(BUILTIN_VOXEL_MATERIALS.map((m) => m.id));

function materialPreviewGradient(mat: VoxelMaterial): string {
  const sheen = Math.round((1 - mat.roughness) * 75 + mat.metalness * 25);
  const alpha = mat.opacity < 0.99 ? Math.max(0.28, mat.opacity) : 1;
  if (mat.emissionStrength > 0.05 || mat.finish === 'emissive') {
    return `radial-gradient(circle at 35% 30%, rgba(255,255,210,1) 0%, rgba(251,191,36,${alpha}) 55%, rgba(180,83,9,1) 100%)`;
  }
  if (mat.opacity < 0.95 || mat.finish === 'glass') {
    return `linear-gradient(135deg, rgba(224,242,254,${Math.min(0.95, alpha + 0.35)}) 0%, rgba(125,211,252,${alpha}) 48%, rgba(56,189,248,${Math.max(0.22, alpha - 0.1)}) 100%)`;
  }
  if (mat.metalness > 0.5) {
    return `linear-gradient(135deg, rgba(248,250,252,1) 0%, rgba(148,163,184,1) 42%, rgba(71,85,105,1) 70%, rgba(226,232,240,1) 100%)`;
  }
  return `radial-gradient(circle at 30% 28%, rgba(255,255,255,${sheen / 140}) 0%, rgba(148,163,184,0.85) 55%, rgba(71,85,105,0.95) 100%)`;
}

export const MaterialBrushSection: React.FC<MaterialBrushSectionProps> = ({
  modelMaterials,
  paintTarget,
  activeMaterialId,
  hasSelectedShape,
  onChangePaintTarget,
  onSelectMaterial,
  onCreateMaterial,
  onUpdateMaterial,
  onDeleteMaterial,
  onApplyMaterialToSelected,
}) => {
  const [expanded, setExpanded] = useState(true);
  const allMaterials = getAllAvailableMaterials(modelMaterials);
  const activeMat = activeMaterialId
    ? allMaterials.find((m) => m.id === activeMaterialId) ?? null
    : null;
  const isCustomActive = Boolean(activeMat && !BUILTIN_ID_SET.has(activeMat.id));

  const handleDuplicateOrCreate = () => {
    const created = onCreateMaterial(activeMat ?? { name: 'Custom Finish', roughness: 0.35, metalness: 0.2, opacity: 1, emissionStrength: 0 });
    onSelectMaterial(created.id);
    if (paintTarget === 'color') {
      onChangePaintTarget('material');
    }
  };

  return (
    <div className="pt-3 border-t border-[var(--vxl-border-subtle)] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1.5 text-xs font-semibold text-[var(--vxl-text-primary)] cursor-pointer"
        >
          {expanded ? <ChevronDown className="w-3.5 h-3.5 text-[var(--vxl-text-muted)]" /> : <ChevronRight className="w-3.5 h-3.5 text-[var(--vxl-text-muted)]" />}
          <Sparkles className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
          Surface Materials
        </button>
        <button
          type="button"
          onClick={handleDuplicateOrCreate}
          title="Create a custom PBR material"
          className="h-6 px-2 rounded bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[10px] font-medium text-[var(--vxl-text-primary)] flex items-center gap-1 hover:border-[var(--vxl-accent)] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3 h-3" />
          Custom
        </button>
      </div>

      {expanded && (
        <div className="space-y-2.5">
          {/* Paint Target Toggle */}
          <div className="space-y-1">
            <span className="text-[10px] text-[var(--vxl-text-muted)]">Brush Paints</span>
            <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-md bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
              {(
                [
                  { id: 'color', label: 'Color' },
                  { id: 'material', label: 'Material' },
                  { id: 'both', label: 'Both' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangePaintTarget(opt.id)}
                  className={`h-6 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    paintTarget === opt.id
                      ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                      : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Material Swatch Grid */}
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => onSelectMaterial(null)}
              className={`h-7 px-2 rounded border text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap truncate ${
                activeMaterialId === null
                  ? 'border-[var(--vxl-accent)] bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                  : 'border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-base)] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)]'
              }`}
              title="Reset painted voxels back to the shape's base finish"
            >
              <RotateCcw className="w-3 h-3 shrink-0 text-[var(--vxl-text-muted)]" />
              <span className="truncate">Shape Default</span>
            </button>
            {allMaterials.map((mat) => {
              const selected = activeMaterialId === mat.id;
              return (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => {
                    onSelectMaterial(mat.id);
                    if (paintTarget === 'color') {
                      onChangePaintTarget('material');
                    }
                  }}
                  title={`${mat.name} — R:${mat.roughness.toFixed(2)} M:${mat.metalness.toFixed(2)} O:${mat.opacity.toFixed(2)}${mat.emissionStrength > 0 ? ` E:${mat.emissionStrength.toFixed(1)}` : ''}`}
                  className={`h-7 px-2 rounded border text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap truncate ${
                    selected
                      ? 'border-[var(--vxl-accent)] bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                      : 'border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-base)] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)]'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-white/25 shrink-0"
                    style={{ background: materialPreviewGradient(mat) }}
                  />
                  <span className="truncate">{mat.name}</span>
                </button>
              );
            })}
          </div>

          {/* Active Material Properties Editor */}
          {activeMat && (
            <div className="p-2.5 rounded-md bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                {isCustomActive ? (
                  <input
                    type="text"
                    value={activeMat.name}
                    onChange={(e) => onUpdateMaterial(activeMat.id, { name: e.target.value })}
                    className="flex-1 min-w-0 h-6 px-1.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] text-[11px] font-medium text-[var(--vxl-text-primary)]"
                    aria-label="Material name"
                  />
                ) : (
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--vxl-text-primary)] truncate">
                    <SlidersHorizontal className="w-3 h-3 text-[var(--vxl-text-muted)] shrink-0" />
                    <span className="truncate">{activeMat.name}</span>
                    <span className="text-[9px] text-[var(--vxl-text-muted)] font-normal">(preset)</span>
                  </div>
                )}
                {isCustomActive ? (
                  <button
                    type="button"
                    onClick={() => onDeleteMaterial(activeMat.id)}
                    title="Delete custom material"
                    className="p-1 rounded text-[var(--vxl-text-muted)] hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleDuplicateOrCreate}
                    className="text-[10px] text-[var(--vxl-accent-soft)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Customize
                  </button>
                )}
              </div>

              {(
                [
                  { key: 'roughness', label: 'Roughness', min: 0, max: 1, step: 0.01, val: activeMat.roughness },
                  { key: 'metalness', label: 'Metalness', min: 0, max: 1, step: 0.01, val: activeMat.metalness },
                  { key: 'opacity', label: 'Opacity', min: 0.05, max: 1, step: 0.01, val: activeMat.opacity },
                  { key: 'emissionStrength', label: 'Emission', min: 0, max: 4, step: 0.05, val: activeMat.emissionStrength },
                  { key: 'clearcoat', label: 'Clearcoat', min: 0, max: 1, step: 0.01, val: activeMat.clearcoat ?? 0 },
                  { key: 'ior', label: 'Glass IOR', min: 1, max: 2.5, step: 0.02, val: activeMat.ior ?? 1.5 },
                  { key: 'bumpStrength', label: 'Bevel Bump', min: 0, max: 1, step: 0.01, val: activeMat.bumpStrength ?? 0.7 },
                ] as const
              ).map((s) => (
                <div key={s.key} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[var(--vxl-text-muted)]">{s.label}</span>
                    <span className="font-mono text-[var(--vxl-text-secondary)]">{s.val.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    disabled={!isCustomActive}
                    value={s.val}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      onUpdateMaterial(activeMat.id, {
                        [s.key]: v,
                        ...(s.key === 'opacity' && v < 0.99 ? { finish: 'glass' } : {}),
                        ...(s.key === 'emissionStrength' && v > 0.05 ? { finish: 'emissive' } : {}),
                      });
                    }}
                    className="w-full h-1.5 accent-[var(--vxl-accent)] disabled:opacity-55 cursor-pointer"
                  />
                </div>
              ))}
              {!isCustomActive && (
                <p className="text-[10px] text-[var(--vxl-text-muted)] leading-snug">
                  Click <strong className="text-[var(--vxl-text-secondary)]">Customize</strong> to clone & edit sliders. Exports natively to Godot 4 (<code className="font-mono">.vxls</code> & <code className="font-mono">.glb</code>).
                </p>
              )}
            </div>
          )}

          {/* Apply across selected shape */}
          <button
            type="button"
            disabled={!hasSelectedShape}
            onClick={() => onApplyMaterialToSelected(activeMaterialId)}
            className="w-full h-7 px-2.5 rounded-md bg-[var(--vxl-bg-hover)] disabled:opacity-40 disabled:cursor-not-allowed border border-[var(--vxl-border-subtle)] text-[11px] font-medium text-[var(--vxl-text-primary)] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Droplets className="w-3 h-3 text-[var(--vxl-accent-soft)]" />
            {activeMaterialId === null ? 'Clear Per-Voxel Materials' : 'Apply Material to Selected'}
          </button>
        </div>
      )}
    </div>
  );
};
