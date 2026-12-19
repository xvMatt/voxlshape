import React, { useState } from 'react';
import { X, Scissors, Image as ImageIcon, Eye, EyeOff, Trash2, Upload } from 'lucide-react';
import { BlueprintAxis, ReferenceBlueprint, SliceSettings } from '../types/voxel';

interface SliceBlueprintsModalProps {
  isOpen: boolean;
  slice: SliceSettings;
  blueprints: ReferenceBlueprint[];
  onClose: () => void;
  onChangeSlice: (next: SliceSettings) => void;
  onAddBlueprint: (bp: ReferenceBlueprint) => void;
  onUpdateBlueprint: (id: string, patch: Partial<ReferenceBlueprint>) => void;
  onDeleteBlueprint: (id: string) => void;
}

export const SliceBlueprintsModal: React.FC<SliceBlueprintsModalProps> = ({
  isOpen,
  slice,
  blueprints,
  onClose,
  onChangeSlice,
  onAddBlueprint,
  onUpdateBlueprint,
  onDeleteBlueprint,
}) => {
  const [tab, setTab] = useState<'slice' | 'blueprints'>('slice');

  if (!isOpen) return null;

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      onAddBlueprint({
        id: `bp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name.replace(/\.[^.]+$/, ''),
        axis: 'front',
        dataUrl,
        opacity: 0.45,
        scale: 24,
        offsetX: 0,
        offsetY: 0,
        offsetZ: 0,
        visible: true,
      });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed top-14 right-4 z-40 w-[320px] max-w-[calc(100vw-2rem)] bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-strong)] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[80dvh]">
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)]">
        <div className="flex items-center gap-1 p-0.5 rounded-md bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
          <button
            type="button"
            onClick={() => setTab('slice')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 cursor-pointer ${
              tab === 'slice'
                ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
            }`}
          >
            <Scissors className="w-3 h-3" />
            Slice Mode
          </button>
          <button
            type="button"
            onClick={() => setTab('blueprints')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 cursor-pointer ${
              tab === 'blueprints'
                ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
            }`}
          >
            <ImageIcon className="w-3 h-3" />
            Blueprints ({blueprints.length})
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3.5 overflow-y-auto space-y-3">
        {tab === 'slice' ? (
          <>
            <label className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] text-xs font-medium text-[var(--vxl-text-primary)] cursor-pointer">
              <span>Enable Cross-Section Slice</span>
              <input
                type="checkbox"
                checked={slice.enabled}
                onChange={(e) => onChangeSlice({ ...slice, enabled: e.target.checked })}
                className="accent-[var(--vxl-accent)] w-4 h-4"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-[11px] text-[var(--vxl-text-muted)] block">Cut Axis</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['x', 'y', 'z'] as const).map((ax) => (
                  <button
                    key={ax}
                    type="button"
                    onClick={() => onChangeSlice({ ...slice, axis: ax })}
                    className={`h-7 rounded text-xs font-mono uppercase cursor-pointer ${
                      slice.axis === ax
                        ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                        : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                    }`}
                  >
                    {ax}-Axis
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--vxl-text-secondary)]">Plane Position</span>
                <input
                  type="number"
                  step={1}
                  value={slice.position}
                  onChange={(e) =>
                    onChangeSlice({ ...slice, position: parseInt(e.target.value, 10) || 0 })
                  }
                  className="w-16 h-6 px-1.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-right font-mono text-[11px] text-[var(--vxl-text-primary)]"
                />
              </div>
              <input
                type="range"
                min={-64}
                max={64}
                step={1}
                value={slice.position}
                onChange={(e) => onChangeSlice({ ...slice, position: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <label className="flex items-center justify-between p-2 rounded bg-[var(--vxl-bg-control)] text-xs text-[var(--vxl-text-secondary)] cursor-pointer">
              <span>Invert Kept Side</span>
              <input
                type="checkbox"
                checked={slice.invert}
                onChange={(e) => onChangeSlice({ ...slice, invert: e.target.checked })}
                className="accent-[var(--vxl-accent)] w-4 h-4"
              />
            </label>

            <p className="text-[11px] text-[var(--vxl-text-muted)] leading-relaxed">
              Slice Mode hides half your model non-destructively so you can inspect and sculpt interiors.
            </p>
          </>
        ) : (
          <>
            <label className="w-full h-9 px-3 rounded-lg bg-[var(--vxl-accent-tint)] hover:bg-[var(--vxl-accent)] border border-[var(--vxl-accent-border)] text-xs font-medium text-[var(--vxl-accent-soft)] hover:text-[var(--vxl-text-on-accent)] flex items-center justify-center gap-2 transition-colors cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Add Reference Image</span>
              <input type="file" accept="image/*" onChange={handleUpload} className="hidden" />
            </label>

            {blueprints.length === 0 ? (
              <p className="text-xs text-[var(--vxl-text-muted)] text-center py-4 leading-relaxed">
                Import front, side, or top concept art to sculpt accurately against translucent viewport guides.
              </p>
            ) : (
              <div className="space-y-2.5">
                {blueprints.map((bp) => (
                  <div
                    key={bp.id}
                    className="p-2.5 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--vxl-text-primary)] truncate">
                        {bp.name}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateBlueprint(bp.id, { visible: !bp.visible })}
                          className="p-1 rounded text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] cursor-pointer"
                        >
                          {bp.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteBlueprint(bp.id)}
                          className="p-1 rounded text-[var(--vxl-text-muted)] hover:text-[var(--vxl-danger)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1">
                      {(['front', 'side', 'top'] as BlueprintAxis[]).map((ax) => (
                        <button
                          key={ax}
                          type="button"
                          onClick={() => onUpdateBlueprint(bp.id, { axis: ax })}
                          className={`h-6 rounded text-[10px] font-medium uppercase cursor-pointer ${
                            bp.axis === ax
                              ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)] border border-[var(--vxl-accent)]'
                              : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-muted)]'
                          }`}
                        >
                          {ax}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[10px]">
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[var(--vxl-text-muted)]">
                          <span>Opacity</span>
                          <span className="font-mono">{Math.round(bp.opacity * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.05}
                          value={bp.opacity}
                          onChange={(e) =>
                            onUpdateBlueprint(bp.id, { opacity: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[var(--vxl-text-muted)]">
                          <span>Height</span>
                          <span className="font-mono">{bp.scale}</span>
                        </div>
                        <input
                          type="range"
                          min={4}
                          max={120}
                          step={1}
                          value={bp.scale}
                          onChange={(e) =>
                            onUpdateBlueprint(bp.id, { scale: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1 text-[10px]">
                      {(
                        [
                          { label: 'X', key: 'offsetX' },
                          { label: 'Y', key: 'offsetY' },
                          { label: 'Z', key: 'offsetZ' },
                        ] as const
                      ).map((ax) => (
                        <label
                          key={ax.key}
                          className="flex items-center gap-1 px-1.5 h-6 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)]"
                        >
                          <span className="text-[var(--vxl-text-muted)]">{ax.label}</span>
                          <input
                            type="number"
                            value={bp[ax.key]}
                            onChange={(e) =>
                              onUpdateBlueprint(bp.id, {
                                [ax.key]: parseInt(e.target.value, 10) || 0,
                              })
                            }
                            className="w-full bg-transparent text-right font-mono text-[var(--vxl-text-primary)] focus:outline-none"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
