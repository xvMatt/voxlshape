import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Focus,
  Grid3x3,
  Box,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { LightingPreset, ViewportSettings } from '../types/voxel';
import { CameraPreset } from './VoxelViewport';

interface MenuDropdownProps {
  label: React.ReactNode;
  align?: 'left' | 'center' | 'right';
  active?: boolean;
  className?: string;
  menuClassName?: string;
  children: (close: () => void) => React.ReactNode;
}

export function MenuDropdown({
  label,
  align = 'left',
  active = false,
  className = '',
  menuClassName = 'w-60',
  children,
}: MenuDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const alignClass =
    align === 'right'
      ? 'right-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'left-0';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`h-7 px-2.5 rounded-md text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
          open || active
            ? 'bg-[var(--vxl-bg-hover)] text-[var(--vxl-text-primary)]'
            : 'text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)]'
        } ${className}`}
      >
        {label}
        <ChevronDown
          className={`w-3 h-3 opacity-60 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className={`vxl-menu-surface absolute top-full mt-1.5 ${alignClass} ${menuClassName} z-50 p-1.5 rounded-lg bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border)] shadow-2xl flex flex-col gap-0.5`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

interface MenuItemProps {
  icon?: React.ComponentType<{ className?: string }>;
  label: string;
  hint?: string;
  checked?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export function MenuItem({
  icon: Icon,
  label,
  hint,
  checked,
  disabled = false,
  onClick,
}: MenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className="w-full h-8 px-2.5 rounded-md flex items-center gap-2.5 text-left text-xs text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
    >
      <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0 text-[var(--vxl-text-muted)]">
        {checked ? <Check className="w-3.5 h-3.5 text-[var(--vxl-accent)]" /> : Icon ? <Icon className="w-3.5 h-3.5" /> : null}
      </span>
      <span className="flex-1 truncate">{label}</span>
      {hint && (
        <span className="text-[10px] font-mono text-[var(--vxl-text-muted)] shrink-0">
          {hint}
        </span>
      )}
    </button>
  );
}

export function MenuDivider() {
  return <div className="my-1 h-px bg-[var(--vxl-border-subtle)]" role="separator" />;
}

export function MenuSectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
      {children}
    </div>
  );
}

interface ViewSettingsPopoverProps {
  viewportSettings: ViewportSettings;
  showLightingAndDisplay: boolean;
  onUpdateSettings: (updater: (prev: ViewportSettings) => ViewportSettings) => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onFrameAll: () => void;
}

const CAMERA_PRESETS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'iso', label: 'Iso' },
  { id: 'diorama', label: 'Diorama' },
  { id: 'front', label: 'Front' },
  { id: 'right', label: 'Side' },
  { id: 'top', label: 'Top' },
];

const LIGHTING_OPTIONS: Array<{ id: LightingPreset; label: string }> = [
  { id: 'studio', label: 'Studio Dark' },
  { id: 'daylight', label: 'Daylight' },
  { id: 'dusk', label: 'Warm Dusk' },
  { id: 'blueprint', label: 'Blueprint' },
];

export function ViewSettingsPopover({
  viewportSettings,
  showLightingAndDisplay,
  onUpdateSettings,
  onSelectCameraPreset,
  onFrameAll,
}: ViewSettingsPopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title="Camera, Display & Lighting"
        className={`vxl-view-trigger h-8 px-2.5 rounded-md border flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
          open
            ? 'bg-[var(--vxl-bg-elevated)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
            : 'bg-[var(--vxl-bg-surface)]/95 hover:bg-[var(--vxl-bg-elevated)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)]'
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">View</span>
      </button>

      {open && (
        <div className="vxl-menu-surface absolute right-0 top-full mt-1.5 w-64 p-3 rounded-lg bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border)] shadow-2xl z-30 space-y-3">
          {/* Camera Angles */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
                Camera
              </span>
              <button
                type="button"
                onClick={() => {
                  onFrameAll();
                  setOpen(false);
                }}
                className="text-[11px] font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center gap-1 cursor-pointer"
              >
                <Focus className="w-3 h-3" />
                Frame (F)
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {CAMERA_PRESETS.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => {
                    onSelectCameraPreset(cam.id);
                    setOpen(false);
                  }}
                  className="h-7 rounded-md bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[11px] text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] transition-colors cursor-pointer"
                >
                  {cam.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings((s) => ({ ...s, orthoCamera: !s.orthoCamera }))
                }
                className={`h-7 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                  viewportSettings.orthoCamera
                    ? 'bg-[var(--vxl-accent)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-secondary)]'
                }`}
              >
                {viewportSettings.orthoCamera ? 'Ortho' : 'Persp'}
              </button>
            </div>
          </div>

          <div className="h-px bg-[var(--vxl-border-subtle)]" />

          {/* Display Toggles */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
              Display
            </span>
            <div className={`grid gap-1 ${showLightingAndDisplay ? 'grid-cols-3' : 'grid-cols-1'}`}>
              <button
                type="button"
                onClick={() => onUpdateSettings((s) => ({ ...s, showGrid: !s.showGrid }))}
                className={`h-7 px-2 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  viewportSettings.showGrid
                    ? 'bg-[var(--vxl-bg-active)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
                    : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                }`}
              >
                <Grid3x3 className="w-3 h-3" />
                Grid
              </button>
              {showLightingAndDisplay && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings((s) => ({ ...s, showVoxelEdges: !s.showVoxelEdges }))
                    }
                    className={`h-7 px-2 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      viewportSettings.showVoxelEdges
                        ? 'bg-[var(--vxl-bg-active)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
                        : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                    }`}
                  >
                    <Box className="w-3 h-3" />
                    Edges
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings((s) => ({
                        ...s,
                        ambientOcclusion: !s.ambientOcclusion,
                      }))
                    }
                    className={`h-7 px-2 rounded-md border text-[11px] font-medium flex items-center justify-center transition-colors cursor-pointer ${
                      viewportSettings.ambientOcclusion
                        ? 'bg-[var(--vxl-bg-active)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-primary)]'
                        : 'bg-[var(--vxl-bg-base)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
                    }`}
                  >
                    AO
                  </button>
                </>
              )}
            </div>
          </div>

          {showLightingAndDisplay && (
            <>
              <div className="h-px bg-[var(--vxl-border-subtle)]" />
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--vxl-text-muted)]">
                  <Sun className="w-3 h-3" />
                  <span>Lighting</span>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {LIGHTING_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings((s) => ({ ...s, lighting: opt.id }))}
                      className={`h-7 px-2 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                        viewportSettings.lighting === opt.id
                          ? 'bg-[var(--vxl-accent)] border-[var(--vxl-accent-border)] text-[var(--vxl-text-on-accent)]'
                          : 'bg-[var(--vxl-bg-base)] hover:bg-[var(--vxl-bg-hover)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
