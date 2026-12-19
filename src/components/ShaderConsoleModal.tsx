import React, { useState } from 'react';
import { X, Play, Code2, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import {
  VOXEL_SCRIPT_PRESETS,
  VoxelScriptPreset,
  runVoxelScript,
} from '../engine/voxelScriptEngine';
import { VoxelShape } from '../types/voxel';

interface ShaderConsoleModalProps {
  isOpen: boolean;
  selectedShape: VoxelShape | null;
  selectedCount: number;
  subSelectionKeys?: string[];
  onClose: () => void;
  onApplyResult: (
    shapeId: string,
    nextVoxels: Record<string, string>,
    nextVoxelMaterials: Record<string, string> | undefined,
    label: string
  ) => void;
}

export const ShaderConsoleModal: React.FC<ShaderConsoleModalProps> = ({
  isOpen,
  selectedShape,
  selectedCount,
  subSelectionKeys,
  onClose,
  onApplyResult,
}) => {
  const [activePreset, setActivePreset] = useState<VoxelScriptPreset>(VOXEL_SCRIPT_PRESETS[0]);
  const [code, setCode] = useState(VOXEL_SCRIPT_PRESETS[0].code);
  const [mode, setMode] = useState<'per_voxel' | 'generate'>(VOXEL_SCRIPT_PRESETS[0].mode);
  const [argValues, setArgValues] = useState<Record<string, number>>(() => {
    const out: Record<string, number> = {};
    for (const a of VOXEL_SCRIPT_PRESETS[0].args) out[a.name] = a.defaultValue;
    return out;
  });
  const [useSubSel, setUseSubSel] = useState(true);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  if (!isOpen) return null;

  const selectPreset = (preset: VoxelScriptPreset) => {
    setActivePreset(preset);
    setCode(preset.code);
    setMode(preset.mode);
    const nextArgs: Record<string, number> = {};
    for (const a of preset.args) nextArgs[a.name] = a.defaultValue;
    setArgValues(nextArgs);
    setStatus(null);
  };

  const handleRun = () => {
    if (!selectedShape) {
      setStatus({ ok: false, text: 'Select a shape first to run a voxel script.' });
      return;
    }
    const subset =
      mode === 'per_voxel' && useSubSel && subSelectionKeys && subSelectionKeys.length > 0
        ? subSelectionKeys
        : undefined;
    const res = runVoxelScript(
      code,
      mode,
      selectedShape.voxels,
      selectedShape.voxelMaterials,
      argValues,
      subset
    );
    if (res.error) {
      setStatus({ ok: false, text: res.error });
      return;
    }
    onApplyResult(
      selectedShape.id,
      res.nextVoxels,
      res.nextVoxelMaterials,
      `Script: ${activePreset.name}`
    );
    setStatus({
      ok: true,
      text: `Updated ${res.changedCount.toLocaleString()} voxel ops in ${res.elapsedMs}ms (undoable).`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-strong)] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)]">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[var(--vxl-accent-soft)]" />
            <h2 className="text-sm font-semibold text-[var(--vxl-text-primary)]">
              Voxel Shader / Script Console (.xs-style)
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

        <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden">
          {/* Preset List */}
          <aside className="md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-base)] p-2.5 overflow-y-auto space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)] px-1.5 pb-1">
              Shader Presets
            </div>
            {VOXEL_SCRIPT_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPreset(p)}
                className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                  activePreset.id === p.id
                    ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
                    : 'bg-transparent border-transparent hover:bg-[var(--vxl-bg-hover)] text-[var(--vxl-text-secondary)]'
                }`}
              >
                <div className="text-xs font-medium">{p.name}</div>
                <div className="text-[10px] text-[var(--vxl-text-muted)] line-clamp-2">
                  {p.description}
                </div>
              </button>
            ))}
          </aside>

          {/* Editor & Controls */}
          <div className="flex-1 flex flex-col p-4 gap-3 overflow-y-auto text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[var(--vxl-text-muted)]">Mode:</span>
                <div className="flex p-0.5 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                  {(['per_voxel', 'generate'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                        mode === m
                          ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                          : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                      }`}
                    >
                      {m === 'per_voxel' ? 'Per-Voxel Pass' : 'Generate Shape'}
                    </button>
                  ))}
                </div>
                {mode === 'per_voxel' && subSelectionKeys && subSelectionKeys.length > 0 && (
                  <label className="flex items-center gap-1.5 text-[11px] text-[var(--vxl-text-secondary)] cursor-pointer ml-2">
                    <input
                      type="checkbox"
                      checked={useSubSel}
                      onChange={(e) => setUseSubSel(e.target.checked)}
                      className="accent-[var(--vxl-accent)]"
                    />
                    Only selected ({subSelectionKeys.length.toLocaleString()} vox)
                  </label>
                )}
              </div>
              <div className="text-[11px] text-[var(--vxl-text-muted)]">
                Target:{' '}
                <strong className="text-[var(--vxl-text-primary)]">
                  {selectedShape ? selectedShape.name : selectedCount > 0 ? 'Multiple' : 'None'}
                </strong>
              </div>
            </div>

            {/* Dynamic Preset Sliders */}
            {activePreset.args.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
                {activePreset.args.map((a) => (
                  <div key={a.name} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--vxl-text-muted)]">
                        {a.label} <code className="text-[10px] opacity-70">(args.{a.name})</code>
                      </span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {argValues[a.name] ?? a.defaultValue}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={a.min}
                      max={a.max}
                      step={a.step}
                      value={argValues[a.name] ?? a.defaultValue}
                      onChange={(e) =>
                        setArgValues((prev) => ({ ...prev, [a.name]: Number(e.target.value) }))
                      }
                      className="w-full"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Code Editor */}
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="flex-1 min-h-[190px] w-full p-3 rounded-lg bg-[#0d1016] border border-[var(--vxl-border-strong)] font-mono text-[12px] leading-relaxed text-[#dbeafe] focus:outline-none focus:border-[var(--vxl-accent)] resize-none"
              aria-label="Voxel script code editor"
            />

            {/* API Cheatsheet */}
            <div className="text-[10px] font-mono text-[var(--vxl-text-muted)] leading-relaxed bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] rounded-md px-2.5 py-2">
              Vars: <span className="text-[var(--vxl-text-secondary)]">x, y, z, hex, mat, nx, ny, nz, r, g, b, w, h, d, args</span>
              {' · '}
              Fns: <span className="text-[var(--vxl-text-secondary)]">get(x,y,z), set(x,y,z,hex), erase(x,y,z), setMat(x,y,z,&apos;glass&apos;|&apos;chrome&apos;|&apos;neon_glow&apos;), noise(x,y,z), hash(x,y,z), mixHex(a,b,t), hslToHex(h,s,l)</span>
            </div>

            {status && (
              <div
                className={`flex items-center gap-2 px-3 py-2 rounded-md text-[11px] border ${
                  status.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/30 text-red-300'
                }`}
              >
                {status.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{status.text}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => selectPreset(activePreset)}
                className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Code
              </button>
              <button
                type="button"
                disabled={!selectedShape}
                onClick={handleRun}
                className="h-8 px-4 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] disabled:opacity-40 text-[var(--vxl-text-on-accent)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Run Script on Shape
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
