import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Pencil,
  Eraser,
  Pipette,
  PaintBucket,
  ChevronLeft,
  ChevronRight,
  Layers,
  Check,
} from 'lucide-react';
import { SliceAxis, VoxelShape } from '../types/voxel';
import { parseVoxelKey, voxelKey } from '../engine/voxelMath';

interface SlicePainterModalProps {
  isOpen: boolean;
  shape: VoxelShape | null;
  activeColor: string;
  initialAxis: SliceAxis;
  initialLayer: number;
  onPickColor: (hex: string) => void;
  onClose: () => void;
  onApplyLayerVoxels: (shapeId: string, nextVoxels: Record<string, string>, label: string) => void;
}

type SliceTool = 'draw' | 'erase' | 'fill' | 'pick';

export const SlicePainterModal: React.FC<SlicePainterModalProps> = ({
  isOpen,
  shape,
  activeColor,
  initialAxis,
  initialLayer,
  onPickColor,
  onClose,
  onApplyLayerVoxels,
}) => {
  const [axis, setAxis] = useState<SliceAxis>(initialAxis);
  const [layer, setLayer] = useState<number>(initialLayer);
  const [tool, setTool] = useState<SliceTool>('draw');
  const [showGhost, setShowGhost] = useState(true);
  const [gridSize, setGridSize] = useState(24);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const isPaintingRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isOpen || !shape) return;
    setDraft({ ...shape.voxels });
    setAxis(initialAxis);
    let minA = Infinity,
      maxA = -Infinity,
      maxSpan = 16;
    for (const k of Object.keys(shape.voxels)) {
      const [x, y, z] = parseVoxelKey(k);
      const v = initialAxis === 'x' ? x : initialAxis === 'z' ? z : y;
      if (v < minA) minA = v;
      if (v > maxA) maxA = v;
      maxSpan = Math.max(maxSpan, Math.abs(x) + 4, Math.abs(y) + 4, Math.abs(z) + 4);
    }
    if (Number.isFinite(minA)) {
      setLayer(Math.max(minA, Math.min(maxA, Math.round(initialLayer) || minA)));
    } else {
      setLayer(0);
    }
    setGridSize(Math.max(16, Math.min(48, Math.ceil(maxSpan / 4) * 4)));
  }, [isOpen, shape?.id]);

  // Compute grid origin cleanly centered on shape bounds in the 2D slice plane
  const origin = useMemo(() => {
    if (!shape) return { minU: 0, minV: 0 };
    let minU = Infinity,
      maxU = -Infinity,
      minV = Infinity,
      maxV = -Infinity;
    for (const k of Object.keys(draft)) {
      const [x, y, z] = parseVoxelKey(k);
      const u = axis === 'x' ? z : x;
      const v = axis === 'y' ? z : y;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    if (!Number.isFinite(minU)) {
      return { minU: -Math.floor(gridSize / 2), minV: -Math.floor(gridSize / 2) };
    }
    const cu = Math.floor((minU + maxU) * 0.5);
    const cv = Math.floor((minV + maxV) * 0.5);
    return {
      minU: cu - Math.floor(gridSize / 2),
      minV: cv - Math.floor(gridSize / 2),
    };
  }, [shape?.id, draft, axis, gridSize]);

  const toVoxelKey3D = (u: number, v: number, l: number): string => {
    if (axis === 'x') return voxelKey(l, v, u);
    if (axis === 'z') return voxelKey(u, v, l);
    return voxelKey(u, l, v);
  };

  // Render crisp 2D pixel grid with ghost underlay of layer-1
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !isOpen) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const px = canvas.width;
    const cell = px / gridSize;
    ctx.clearRect(0, 0, px, px);
    ctx.fillStyle = '#0f1218';
    ctx.fillRect(0, 0, px, px);

    for (let row = 0; row < gridSize; row++) {
      const v = origin.minV + (gridSize - 1 - row);
      for (let col = 0; col < gridSize; col++) {
        const u = origin.minU + col;
        const x = col * cell;
        const y = row * cell;

        // Checkerboard subtle backdrop
        if ((row + col) % 2 === 1) {
          ctx.fillStyle = 'rgba(255,255,255,0.025)';
          ctx.fillRect(x, y, cell, cell);
        }

        // Ghost layer (layer - 1)
        if (showGhost) {
          const gk = toVoxelKey3D(u, v, layer - 1);
          const gc = draft[gk];
          if (gc) {
            ctx.save();
            ctx.globalAlpha = 0.24;
            ctx.fillStyle = gc;
            ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
            ctx.restore();
          }
        }

        // Active layer pixel
        const ak = toVoxelKey3D(u, v, layer);
        const ac = draft[ak];
        if (ac) {
          ctx.fillStyle = ac;
          ctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
        }
      }
    }

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= gridSize; i++) {
      const p = Math.round(i * cell) + 0.5;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, px);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(px, p);
      ctx.stroke();
    }
  }, [isOpen, draft, axis, layer, showGhost, gridSize, origin]);

  const applyAtCell = (u: number, v: number) => {
    const k = toVoxelKey3D(u, v, layer);
    if (tool === 'pick') {
      const c = draft[k];
      if (c) {
        onPickColor(c);
        setTool('draw');
      }
      return;
    }
    if (tool === 'fill') {
      const targetColor = draft[k] || null;
      if (targetColor === activeColor.toLowerCase()) return;
      const next = { ...draft };
      const visited = new Set<string>();
      const queue: Array<[number, number]> = [[u, v]];
      let count = 0;
      while (queue.length > 0 && count < 4096) {
        const [cu, cv] = queue.shift()!;
        if (
          cu < origin.minU ||
          cu >= origin.minU + gridSize ||
          cv < origin.minV ||
          cv >= origin.minV + gridSize
        ) {
          continue;
        }
        const ck = toVoxelKey3D(cu, cv, layer);
        if (visited.has(ck)) continue;
        visited.add(ck);
        const curCol = next[ck] || null;
        if (curCol !== targetColor) continue;
        next[ck] = activeColor;
        count++;
        queue.push([cu + 1, cv], [cu - 1, cv], [cu, cv + 1], [cu, cv - 1]);
      }
      setDraft(next);
      return;
    }
    setDraft((prev) => {
      const next = { ...prev };
      if (tool === 'erase') {
        if (next[k] === undefined) return prev;
        delete next[k];
      } else {
        if (next[k] === activeColor) return prev;
        next[k] = activeColor;
      }
      return next;
    });
  };

  const cellFromEvent = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const fx = (e.clientX - rect.left) / rect.width;
    const fy = (e.clientY - rect.top) / rect.height;
    const col = Math.floor(fx * gridSize);
    const row = Math.floor(fy * gridSize);
    if (col < 0 || col >= gridSize || row < 0 || row >= gridSize) return null;
    return [origin.minU + col, origin.minV + (gridSize - 1 - row)];
  };

  if (!isOpen || !shape) return null;

  const axisLabel = axis === 'x' ? 'X (Side)' : axis === 'z' ? 'Z (Front)' : 'Y (Top-Down)';
  const layerVoxelCount = Object.keys(draft).filter((k) => {
    const [x, y, z] = parseVoxelKey(k);
    return (axis === 'x' ? x : axis === 'z' ? z : y) === layer;
  }).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-strong)] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Layers className="w-4 h-4 text-[var(--vxl-accent-soft)] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--vxl-text-primary)] truncate">
                2D Slice Painter — {shape.name}
              </h2>
              <p className="text-[11px] text-[var(--vxl-text-muted)]">
                Paint pixel-by-pixel on {axisLabel} layer {layer} ({layerVoxelCount} voxels)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col sm:flex-row gap-4 overflow-y-auto flex-1">
          {/* Interactive 2D Pixel Grid */}
          <div className="flex-1 flex flex-col items-center gap-2">
            <canvas
              ref={canvasRef}
              width={480}
              height={480}
              onPointerDown={(e) => {
                e.preventDefault();
                isPaintingRef.current = true;
                const c = cellFromEvent(e);
                if (c) applyAtCell(c[0], c[1]);
              }}
              onPointerMove={(e) => {
                if (!isPaintingRef.current || tool === 'fill' || tool === 'pick') return;
                const c = cellFromEvent(e);
                if (c) applyAtCell(c[0], c[1]);
              }}
              onPointerUp={() => {
                isPaintingRef.current = false;
              }}
              onPointerLeave={() => {
                isPaintingRef.current = false;
              }}
              className="w-full max-w-[440px] aspect-square rounded-lg border border-[var(--vxl-border)] cursor-crosshair touch-none select-none"
            />
          </div>

          {/* Controls Sidebar */}
          <div className="w-full sm:w-56 space-y-4 shrink-0">
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-[var(--vxl-text-muted)] uppercase tracking-wider">
                Tool
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'draw', label: 'Draw', icon: Pencil },
                    { id: 'erase', label: 'Erase', icon: Eraser },
                    { id: 'fill', label: 'Fill', icon: PaintBucket },
                    { id: 'pick', label: 'Pick', icon: Pipette },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTool(t.id)}
                      className={`h-8 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                        tool === t.id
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
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-[var(--vxl-text-muted)] uppercase tracking-wider">
                Slice Axis
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(['y', 'x', 'z'] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setAxis(a)}
                    className={`h-7 rounded text-xs font-mono uppercase cursor-pointer ${
                      axis === a
                        ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                        : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-bg-hover)]'
                    }`}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[var(--vxl-text-muted)] uppercase tracking-wider">
                  Layer
                </span>
                <span className="text-xs font-mono text-[var(--vxl-text-primary)]">{layer}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setLayer((l) => l - 1)}
                  className="h-8 w-8 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  value={layer}
                  onChange={(e) => setLayer(parseInt(e.target.value, 10) || 0)}
                  className="flex-1 h-8 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-center text-xs font-mono text-[var(--vxl-text-primary)] focus:outline-none focus:border-[var(--vxl-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setLayer((l) => l + 1)}
                  className="h-8 w-8 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[var(--vxl-text-muted)]">Grid Resolution</span>
                <span className="text-xs font-mono">{gridSize}×{gridSize}</span>
              </div>
              <input
                type="range"
                min={12}
                max={48}
                step={4}
                value={gridSize}
                onChange={(e) => setGridSize(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <label className="flex items-center justify-between text-xs text-[var(--vxl-text-secondary)] cursor-pointer select-none">
              <span>Ghost underlay (layer {layer - 1})</span>
              <input
                type="checkbox"
                checked={showGhost}
                onChange={(e) => setShowGhost(e.target.checked)}
                className="accent-[var(--vxl-accent)] w-4 h-4"
              />
            </label>

            <div className="flex items-center gap-2 px-2.5 py-2 rounded-md bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
              <span
                className="w-5 h-5 rounded border border-[var(--vxl-border-strong)] shrink-0"
                style={{ backgroundColor: activeColor }}
              />
              <span className="text-xs font-mono text-[var(--vxl-text-secondary)]">
                {activeColor.toUpperCase()}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)]">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-secondary)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApplyLayerVoxels(shape.id, draft, '2D Slice Edit');
              onClose();
            }}
            className="h-8 px-4 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Apply Slices
          </button>
        </div>
      </div>
    </div>
  );
};
