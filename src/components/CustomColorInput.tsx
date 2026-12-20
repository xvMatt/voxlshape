import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pipette } from 'lucide-react';

export interface CustomColorChangeEvent {
  target: { value: string };
  currentTarget: { value: string };
}

export interface CustomColorInputProps {
  value: string;
  onChange?: (e: CustomColorChangeEvent) => void;
  onValueChange?: (hex: string) => void;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
}

const RECENT_STORAGE_KEY = 'voxlshape_recent_colors_v1';
const MAX_RECENT = 8;
const PRESET_SWATCHES = [
  '#ffffff',
  '#cbd5e1',
  '#64748b',
  '#1e293b',
  '#0f172a',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#06b6d4',
  '#3b82f6',
  '#a855f7',
];

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function normalizeHex(raw: string): string | null {
  const s = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[0]}${s[0]}${s[1]}${s[1]}${s[2]}${s[2]}`.toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(s)) {
    return `#${s}`.toLowerCase();
  }
  if (/^[0-9a-fA-F]{8}$/.test(s)) {
    return `#${s.slice(0, 6)}`.toLowerCase();
  }
  return null;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = normalizeHex(hex) || '#000000';
  const v = parseInt(n.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toH = (x: number) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let rn = 0;
  let gn = 0;
  let bn = 0;
  if (h < 60) [rn, gn, bn] = [c, x, 0];
  else if (h < 120) [rn, gn, bn] = [x, c, 0];
  else if (h < 180) [rn, gn, bn] = [0, c, x];
  else if (h < 240) [rn, gn, bn] = [0, x, c];
  else if (h < 300) [rn, gn, bn] = [x, 0, c];
  else [rn, gn, bn] = [c, 0, x];
  return [Math.round((rn + m) * 255), Math.round((gn + m) * 255), Math.round((bn + m) * 255)];
}

function loadRecentColors(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((x) => (typeof x === 'string' ? normalizeHex(x) : null))
      .filter((x): x is string => Boolean(x))
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

function pushRecentColor(hex: string): string[] {
  const norm = normalizeHex(hex);
  if (!norm) return loadRecentColors();
  const next = [norm, ...loadRecentColors().filter((c) => c !== norm)].slice(0, MAX_RECENT);
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export const CustomColorInput: React.FC<CustomColorInputProps> = ({
  value,
  onChange,
  onValueChange,
  className = '',
  style,
  title,
  disabled = false,
  id,
  'aria-label': ariaLabel,
}) => {
  const safeHex = normalizeHex(value) || '#3b82f6';
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number; ready: boolean }>({
    left: 0,
    top: 0,
    ready: false,
  });
  const [hsv, setHsv] = useState<[number, number, number]>(() => rgbToHsv(...hexToRgb(safeHex)));
  const [hexDraft, setHexDraft] = useState(safeHex);
  const [recent, setRecent] = useState<string[]>([]);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const svRef = useRef<HTMLDivElement | null>(null);
  const hueRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string>(safeHex);
  const draggingRef = useRef<'sv' | 'hue' | null>(null);

  const supportsEyeDropper =
    typeof window !== 'undefined' && typeof (window as { EyeDropper?: unknown }).EyeDropper === 'function';

  // Keep local HSV/HEX synced when external value changes while not actively dragging
  useEffect(() => {
    if (safeHex !== lastEmittedRef.current) {
      const rgb = hexToRgb(safeHex);
      const nextHsv = rgbToHsv(rgb[0], rgb[1], rgb[2]);
      // Preserve hue when color is desaturated/black to avoid handle jumping
      setHsv((prev) => [nextHsv[1] < 0.01 || nextHsv[2] < 0.01 ? prev[0] : nextHsv[0], nextHsv[1], nextHsv[2]]);
      setHexDraft(safeHex);
      lastEmittedRef.current = safeHex;
    }
  }, [safeHex]);

  const emitHex = useCallback(
    (nextHex: string) => {
      const norm = normalizeHex(nextHex);
      if (!norm) return;
      lastEmittedRef.current = norm;
      setHexDraft(norm);
      if (onChange) {
        onChange({ target: { value: norm }, currentTarget: { value: norm } });
      }
      if (onValueChange) {
        onValueChange(norm);
      }
    },
    [onChange, onValueChange]
  );

  const commitRecentOnClose = useCallback(() => {
    setRecent(pushRecentColor(lastEmittedRef.current));
  }, []);

  const closePopover = useCallback(() => {
    commitRecentOnClose();
    setOpen(false);
  }, [commitRecentOnClose]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = 240;
    const popH = popoverRef.current?.offsetHeight || 286;
    const gap = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = rect.left;
    if (left + popW > vw - 8) left = Math.max(8, vw - popW - 8);
    if (left < 8) left = 8;

    let top = rect.bottom + gap;
    if (top + popH > vh - 8) {
      const above = rect.top - popH - gap;
      top = above >= 8 ? above : Math.max(8, vh - popH - 8);
    }
    setCoords({ left, top, ready: true });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(raf);
  }, [open, updatePosition, recent.length]);

  useEffect(() => {
    if (!open) return;
    setRecent(loadRecentColors());
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      closePopover();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closePopover();
      }
    };
    const onScrollOrResize = () => updatePosition();

    window.addEventListener('mousedown', onPointerDown, true);
    window.addEventListener('touchstart', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown, true);
      window.removeEventListener('touchstart', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open, closePopover, updatePosition]);

  const applySvFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const box = svRef.current?.getBoundingClientRect();
      if (!box || box.width <= 0 || box.height <= 0) return;
      const s = clamp((clientX - box.left) / box.width, 0, 1);
      const v = clamp(1 - (clientY - box.top) / box.height, 0, 1);
      setHsv((prev) => {
        const next: [number, number, number] = [prev[0], s, v];
        const [r, g, b] = hsvToRgb(next[0], next[1], next[2]);
        emitHex(rgbToHex(r, g, b));
        return next;
      });
    },
    [emitHex]
  );

  const applyHueFromClient = useCallback(
    (clientX: number) => {
      const box = hueRef.current?.getBoundingClientRect();
      if (!box || box.width <= 0) return;
      const h = clamp(((clientX - box.left) / box.width) * 360, 0, 359.99);
      setHsv((prev) => {
        const next: [number, number, number] = [h, prev[1], prev[2]];
        const [r, g, b] = hsvToRgb(next[0], next[1], next[2]);
        emitHex(rgbToHex(r, g, b));
        return next;
      });
    },
    [emitHex]
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (draggingRef.current === 'sv') applySvFromClient(e.clientX, e.clientY);
      else if (draggingRef.current === 'hue') applyHueFromClient(e.clientX);
    };
    const onUp = () => {
      draggingRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [applySvFromClient, applyHueFromClient]);

  const handleEyeDropper = async () => {
    try {
      const EyeDropperCtor = (window as unknown as {
        EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
      }).EyeDropper;
      if (!EyeDropperCtor) return;
      const result = await new EyeDropperCtor().open();
      const norm = normalizeHex(result.sRGBHex);
      if (norm) {
        const [r, g, b] = hexToRgb(norm);
        setHsv(rgbToHsv(r, g, b));
        emitHex(norm);
        setRecent(pushRecentColor(norm));
      }
    } catch {
      // user cancelled eyedropper
    }
  };

  const applyPreset = (hex: string) => {
    const norm = normalizeHex(hex);
    if (!norm) return;
    const [r, g, b] = hexToRgb(norm);
    const nextHsv = rgbToHsv(r, g, b);
    setHsv((prev) => [nextHsv[1] < 0.01 || nextHsv[2] < 0.01 ? prev[0] : nextHsv[0], nextHsv[1], nextHsv[2]]);
    emitHex(norm);
    setRecent(pushRecentColor(norm));
  };

  const [curH, curS, curV] = hsv;
  const [curR, curG, curB] = hexToRgb(safeHex);
  const pureHueHex = rgbToHex(...hsvToRgb(curH, 1, 1));

  // If the caller passed `sr-only`, render a visually hidden button that keeps label-triggered opening working
  const isSrOnly = /\bsr-only\b/.test(className);

  const handleRgbChange = (channel: 0 | 1 | 2, rawVal: string) => {
    const parsed = clamp(parseInt(rawVal || '0', 10) || 0, 0, 255);
    const nextRgb: [number, number, number] = [curR, curG, curB];
    nextRgb[channel] = parsed;
    const nextHex = rgbToHex(nextRgb[0], nextRgb[1], nextRgb[2]);
    const nextHsv = rgbToHsv(nextRgb[0], nextRgb[1], nextRgb[2]);
    setHsv((prev) => [nextHsv[1] < 0.01 || nextHsv[2] < 0.01 ? prev[0] : nextHsv[0], nextHsv[1], nextHsv[2]]);
    emitHex(nextHex);
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        title={title || safeHex.toUpperCase()}
        aria-label={ariaLabel || title || `Pick color (${safeHex.toUpperCase()})`}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (disabled) return;
          if (open) {
            closePopover();
          } else {
            const [r, g, b] = hexToRgb(safeHex);
            setHsv(rgbToHsv(r, g, b));
            setHexDraft(safeHex);
            setOpen(true);
          }
        }}
        className={`inline-block align-middle rounded border border-[var(--vxl-border-strong)] shadow-inner cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
        style={isSrOnly ? style : { backgroundColor: safeHex, ...style }}
      />

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              width: '240px',
              visibility: coords.ready ? 'visible' : 'hidden',
              zIndex: 1200,
            }}
            className="rounded-xl bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-strong)] shadow-2xl p-3 space-y-2.5 select-none"
          >
            {/* 2D Saturation / Value square */}
            <div
              ref={svRef}
              onPointerDown={(e) => {
                e.preventDefault();
                draggingRef.current = 'sv';
                applySvFromClient(e.clientX, e.clientY);
              }}
              style={{
                backgroundColor: pureHueHex,
                backgroundImage:
                  'linear-gradient(to top, #000000, rgba(0,0,0,0)), linear-gradient(to right, #ffffff, rgba(255,255,255,0))',
                height: '132px',
              }}
              className="relative w-full rounded-lg border border-black/30 cursor-crosshair touch-none overflow-hidden"
            >
              <div
                style={{
                  left: `${curS * 100}%`,
                  top: `${(1 - curV) * 100}%`,
                  backgroundColor: safeHex,
                  transform: 'translate(-50%, -50%)',
                }}
                className="pointer-events-none absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
              />
            </div>

            {/* Hue bar */}
            <div
              ref={hueRef}
              onPointerDown={(e) => {
                e.preventDefault();
                draggingRef.current = 'hue';
                applyHueFromClient(e.clientX);
              }}
              style={{
                background:
                  'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
                height: '12px',
              }}
              className="relative w-full rounded-full border border-black/30 cursor-ew-resize touch-none"
            >
              <div
                style={{
                  left: `${(curH / 360) * 100}%`,
                  backgroundColor: pureHueHex,
                  transform: 'translate(-50%, -50%)',
                  top: '50%',
                }}
                className="pointer-events-none absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.55)]"
              />
            </div>

            {/* Preview + Hex + Optional Eyedropper */}
            <div className="flex items-center gap-1.5">
              <div
                style={{ backgroundColor: safeHex }}
                className="w-7 h-7 rounded-md border border-[var(--vxl-border-strong)] shrink-0 shadow-inner"
              />
              <input
                type="text"
                value={hexDraft.toUpperCase()}
                spellCheck={false}
                onChange={(e) => {
                  const val = e.target.value;
                  setHexDraft(val);
                  const norm = normalizeHex(val);
                  if (norm) {
                    const [r, g, b] = hexToRgb(norm);
                    const nextHsv = rgbToHsv(r, g, b);
                    setHsv((prev) => [
                      nextHsv[1] < 0.01 || nextHsv[2] < 0.01 ? prev[0] : nextHsv[0],
                      nextHsv[1],
                      nextHsv[2],
                    ]);
                    emitHex(norm);
                  }
                }}
                onBlur={() => setHexDraft(safeHex)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                className="flex-1 min-w-0 h-7 px-2 rounded-md bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] focus:border-[var(--vxl-accent-border)] focus:outline-none text-[11px] font-mono text-[var(--vxl-text-primary)] tabular-nums"
              />
              {supportsEyeDropper && (
                <button
                  type="button"
                  onClick={handleEyeDropper}
                  title="Pick color from screen"
                  className="w-7 h-7 rounded-md bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-hover-overlay-strong)] border border-[var(--vxl-border-subtle)] flex items-center justify-center text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] cursor-pointer shrink-0 transition-colors"
                >
                  <Pipette className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* RGB numeric row */}
            <div className="grid grid-cols-3 gap-1.5">
              {(['R', 'G', 'B'] as const).map((label, idx) => {
                const channelVal = idx === 0 ? curR : idx === 1 ? curG : curB;
                return (
                  <label key={label} className="flex flex-col items-center gap-0.5">
                    <input
                      type="number"
                      min={0}
                      max={255}
                      value={channelVal}
                      onChange={(e) => handleRgbChange(idx as 0 | 1 | 2, e.target.value)}
                      className="w-full h-6 px-1 text-center rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] focus:border-[var(--vxl-accent-border)] focus:outline-none text-[10px] font-mono text-[var(--vxl-text-primary)] tabular-nums"
                    />
                    <span className="text-[9px] uppercase tracking-wider text-[var(--vxl-text-muted)]">
                      {label}
                    </span>
                  </label>
                );
              })}
            </div>

            {/* Preset swatches */}
            <div className="grid grid-cols-6 gap-1 pt-0.5">
              {PRESET_SWATCHES.map((swatch) => {
                const active = swatch === safeHex;
                return (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => applyPreset(swatch)}
                    title={swatch.toUpperCase()}
                    style={{ backgroundColor: swatch }}
                    className={`h-5 rounded cursor-pointer border transition-transform hover:scale-105 ${
                      active
                        ? 'border-white ring-1 ring-[var(--vxl-accent)]'
                        : 'border-black/30'
                    }`}
                  />
                );
              })}
            </div>

            {/* Recent colors */}
            {recent.length > 0 && (
              <div className="space-y-1 pt-0.5 border-t border-[var(--vxl-border-subtle)]">
                <div className="text-[9px] uppercase tracking-wider text-[var(--vxl-text-muted)]">
                  Recent
                </div>
                <div className="grid grid-cols-8 gap-1">
                  {recent.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => applyPreset(swatch)}
                      title={swatch.toUpperCase()}
                      style={{ backgroundColor: swatch }}
                      className={`h-4 rounded cursor-pointer border ${
                        swatch === safeHex
                          ? 'border-white ring-1 ring-[var(--vxl-accent)]'
                          : 'border-black/30'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
