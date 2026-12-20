import React, { useRef, useState } from 'react';
import { CustomColorInput } from './CustomColorInput';
import {
  X,
  RotateCcw,
  Dices,
  Download,
  Upload,
  Copy,
  Check,
  Palette,
  Type,
  Sliders,
  FileJson,
  Sun,
  Moon,
} from 'lucide-react';
import { StudioTheme } from '../types/theme';
import {
  DEFAULT_THEME,
  generateRandomTheme,
  MONO_FONT_OPTIONS,
  THEME_PRESETS,
  UI_FONT_OPTIONS,
} from '../engine/themeEngine';

interface ThemeStudioModalProps {
  isOpen: boolean;
  theme: StudioTheme;
  onChangeTheme: (next: StudioTheme) => void;
  onExportThemeFile: (theme: StudioTheme) => void;
  onClose: () => void;
}

type ThemeTab = 'presets' | 'colors' | 'typography' | 'io';

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

const ColorField: React.FC<ColorFieldProps> = ({ label, value, onChange }) => {
  return (
    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)]">
      <span className="text-xs text-[var(--vxl-text-secondary)] truncate">{label}</span>
      <div className="flex items-center gap-1.5 shrink-0">
        <input
          type="text"
          value={value}
          onChange={(e) => {
            const v = e.target.value;
            if (/^#[0-9a-fA-F]{0,6}$/.test(v)) onChange(v);
          }}
          className="w-[70px] h-6 px-1.5 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] uppercase focus:outline-none focus:border-[var(--vxl-accent)]"
        />
        <CustomColorInput
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#4f86f7'}
          onChange={(e) => onChange(e.target.value)}
          className="w-6 h-6 rounded border border-[var(--vxl-border-strong)] cursor-pointer shrink-0"
        />
      </div>
    </div>
  );
};

export const ThemeStudioModal: React.FC<ThemeStudioModalProps> = ({
  isOpen,
  theme,
  onChangeTheme,
  onExportThemeFile,
  onClose,
}) => {
  const [tab, setTab] = useState<ThemeTab>('presets');
  const [customSansDraft, setCustomSansDraft] = useState(theme.fontSans);
  const [customMonoDraft, setCustomMonoDraft] = useState(theme.fontMono);
  const [jsonDraft, setJsonDraft] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const update = (patch: Partial<StudioTheme>) => {
    onChangeTheme({ ...theme, ...patch, id: 'custom' });
  };

  const handleOpenIoTab = () => {
    setJsonDraft(JSON.stringify(theme, null, 2));
    setJsonError(null);
    setTab('io');
  };

  const handleApplyJson = () => {
    try {
      const parsed = JSON.parse(jsonDraft);
      if (!parsed || typeof parsed !== 'object') {
        setJsonError('Theme JSON must be an object.');
        return;
      }
      const merged: StudioTheme = { ...DEFAULT_THEME, ...parsed };
      onChangeTheme(merged);
      setCustomSansDraft(merged.fontSans);
      setCustomMonoDraft(merged.fontMono);
      setJsonError(null);
    } catch {
      setJsonError('Invalid JSON syntax. Check brackets and quotes.');
    }
  };

  const handleCopyJson = () => {
    const str = JSON.stringify(theme, null, 2);
    setJsonDraft(str);
    navigator.clipboard?.writeText(str).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const merged: StudioTheme = { ...DEFAULT_THEME, ...parsed };
      onChangeTheme(merged);
      setCustomSansDraft(merged.fontSans);
      setCustomMonoDraft(merged.fontMono);
      setJsonDraft(JSON.stringify(merged, null, 2));
      setJsonError(null);
    } catch {
      setJsonError('Could not read theme file. Make sure it is valid JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-strong)] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)] shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--vxl-text-primary)]">
              Appearance & Theme Studio
            </h2>
            <p className="text-xs text-[var(--vxl-text-muted)] mt-0.5 hidden sm:block">
              Customize every color, font, border, corner radius, and 3D viewport backdrop live
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = generateRandomTheme(false);
                onChangeTheme(next);
                setCustomSansDraft(next.fontSans);
                setCustomMonoDraft(next.fontMono);
              }}
              title="Generate random dark theme"
              className="h-8 px-2.5 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Moon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Random Dark</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = generateRandomTheme(true);
                onChangeTheme(next);
                setCustomSansDraft(next.fontSans);
                setCustomMonoDraft(next.fontMono);
              }}
              title="Generate random light theme"
              className="h-8 px-2.5 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sun className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Random Light</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-md text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="px-4 sm:px-5 pt-3 pb-2 bg-[var(--vxl-bg-surface)] border-b border-[var(--vxl-border-subtle)] shrink-0">
          <div className="grid grid-cols-4 gap-1 p-1 bg-[var(--vxl-bg-base)] rounded-lg border border-[var(--vxl-border-subtle)]">
            <button
              type="button"
              onClick={() => setTab('presets')}
              className={`h-8 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'presets'
                  ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                  : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
              }`}
            >
              <Palette className="w-3.5 h-3.5 shrink-0" />
              <span>Presets</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('colors')}
              className={`h-8 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'colors'
                  ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                  : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span>All Colors</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomSansDraft(theme.fontSans);
                setCustomMonoDraft(theme.fontMono);
                setTab('typography');
              }}
              className={`h-8 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'typography'
                  ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                  : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
              }`}
            >
              <Type className="w-3.5 h-3.5 shrink-0" />
              <span>Fonts & UI</span>
            </button>
            <button
              type="button"
              onClick={handleOpenIoTab}
              className={`h-8 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'io'
                  ? 'bg-[var(--vxl-bg-active)] text-[var(--vxl-text-primary)]'
                  : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
              }`}
            >
              <FileJson className="w-3.5 h-3.5 shrink-0" />
              <span>Share JSON</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {tab === 'presets' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {THEME_PRESETS.map((preset) => {
                const active = theme.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onChangeTheme({ ...preset });
                      setCustomSansDraft(preset.fontSans);
                      setCustomMonoDraft(preset.fontMono);
                    }}
                    className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer space-y-2.5 ${
                      active
                        ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent)]'
                        : 'bg-[var(--vxl-bg-surface)] border-[var(--vxl-border)] hover:border-[var(--vxl-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                        {preset.name}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--vxl-text-muted)]">
                        {preset.isLight ? 'Light' : 'Dark'} · {preset.fontSans}
                      </span>
                    </div>
                    {/* Live palette bar preview */}
                    <div className="flex items-center gap-1.5">
                      {[
                        preset.bgBase,
                        preset.bgSurface,
                        preset.bgControl,
                        preset.accent,
                        preset.textPrimary,
                        preset.viewportBg,
                      ].map((hex, i) => (
                        <span
                          key={i}
                          className="h-5 flex-1 rounded-sm border border-black/20"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'colors' && (
            <div className="space-y-5">
              {/* Surfaces */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                  Workspace Surfaces
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <ColorField
                    label="App Canvas Base"
                    value={theme.bgBase}
                    onChange={(v) => update({ bgBase: v })}
                  />
                  <ColorField
                    label="Panels & Toolbars"
                    value={theme.bgSurface}
                    onChange={(v) => update({ bgSurface: v })}
                  />
                  <ColorField
                    label="Modals & Floating Cards"
                    value={theme.bgElevated}
                    onChange={(v) => update({ bgElevated: v })}
                  />
                  <ColorField
                    label="Inputs & Buttons"
                    value={theme.bgControl}
                    onChange={(v) => update({ bgControl: v })}
                  />
                  <ColorField
                    label="Button Hover Surface"
                    value={theme.bgHover}
                    onChange={(v) => update({ bgHover: v })}
                  />
                  <ColorField
                    label="Active Tab / Selection"
                    value={theme.bgActive}
                    onChange={(v) => update({ bgActive: v })}
                  />
                </div>
              </section>

              {/* Typography Colors */}
              <section className="space-y-2 pt-3 border-t border-[var(--vxl-border-subtle)]">
                <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                  Text & Iconography
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <ColorField
                    label="Primary Text"
                    value={theme.textPrimary}
                    onChange={(v) => update({ textPrimary: v })}
                  />
                  <ColorField
                    label="Secondary Labels"
                    value={theme.textSecondary}
                    onChange={(v) => update({ textSecondary: v })}
                  />
                  <ColorField
                    label="Muted Hints & Metadata"
                    value={theme.textMuted}
                    onChange={(v) => update({ textMuted: v })}
                  />
                  <ColorField
                    label="Text on Accent Buttons"
                    value={theme.textOnAccent}
                    onChange={(v) => update({ textOnAccent: v })}
                  />
                </div>
              </section>

              {/* Accents & Borders */}
              <section className="space-y-2 pt-3 border-t border-[var(--vxl-border-subtle)]">
                <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                  Accents, Borders & Actions
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <ColorField
                    label="Primary Accent"
                    value={theme.accent}
                    onChange={(v) => update({ accent: v })}
                  />
                  <ColorField
                    label="Accent Hover"
                    value={theme.accentHover}
                    onChange={(v) => update({ accentHover: v })}
                  />
                  <ColorField
                    label="Soft Accent Tint"
                    value={theme.accentSoft}
                    onChange={(v) => update({ accentSoft: v })}
                  />
                  <ColorField
                    label="Danger / Delete"
                    value={theme.danger}
                    onChange={(v) => update({ danger: v })}
                  />
                  <ColorField
                    label="Border Line Color"
                    value={theme.borderColor}
                    onChange={(v) => update({ borderColor: v })}
                  />
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)]">
                    <span className="text-xs text-[var(--vxl-text-secondary)]">Border Strength</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={0.6}
                        step={0.01}
                        value={theme.borderOpacity}
                        onChange={(e) => update({ borderOpacity: Number(e.target.value) })}
                        className="w-24"
                      />
                      <span className="text-[11px] font-mono text-[var(--vxl-text-primary)] w-8 text-right">
                        {Math.round(theme.borderOpacity * 100)}%
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* 3D Viewport Colors */}
              <section className="space-y-2 pt-3 border-t border-[var(--vxl-border-subtle)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                    3D Viewport Backdrop & Grid
                  </h3>
                  <label className="flex items-center gap-2 text-xs text-[var(--vxl-text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={theme.overrideViewport}
                      onChange={(e) => update({ overrideViewport: e.target.checked })}
                      className="accent-[var(--vxl-accent)] w-4 h-4"
                    />
                    Override Lighting Preset Backdrop
                  </label>
                </div>
                <div
                  className={`grid grid-cols-1 sm:grid-cols-3 gap-2 transition-opacity ${
                    theme.overrideViewport ? 'opacity-100' : 'opacity-45'
                  }`}
                >
                  <ColorField
                    label="Viewport BG"
                    value={theme.viewportBg}
                    onChange={(v) => update({ viewportBg: v, overrideViewport: true })}
                  />
                  <ColorField
                    label="Grid Major"
                    value={theme.gridMajor}
                    onChange={(v) => update({ gridMajor: v, overrideViewport: true })}
                  />
                  <ColorField
                    label="Grid Minor"
                    value={theme.gridMinor}
                    onChange={(v) => update({ gridMinor: v, overrideViewport: true })}
                  />
                </div>
              </section>
            </div>
          )}

          {tab === 'typography' && (
            <div className="space-y-5">
              {/* UI Font */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                    Interface Font Family
                  </h3>
                  <span className="text-[11px] text-[var(--vxl-text-muted)]">
                    Pick a preset or enter any Google / system font
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {UI_FONT_OPTIONS.map((f) => {
                    const active = theme.fontSans.toLowerCase() === f.name.toLowerCase();
                    return (
                      <button
                        key={f.name}
                        type="button"
                        onClick={() => {
                          update({ fontSans: f.name });
                          setCustomSansDraft(f.name);
                        }}
                        className={`px-2.5 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent)] text-[var(--vxl-text-primary)]'
                            : 'bg-[var(--vxl-bg-control)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-secondary)] hover:border-[var(--vxl-border-strong)]'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">{f.name}</div>
                        <div className="text-[10px] text-[var(--vxl-text-muted)] truncate">
                          {f.category}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customSansDraft}
                    onChange={(e) => setCustomSansDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customSansDraft.trim()) {
                        update({ fontSans: customSansDraft.trim() });
                      }
                    }}
                    placeholder="Type any Google Font or OS font (e.g. Rubik, Syne, Montserrat)..."
                    className="flex-1 h-8 px-2.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-xs text-[var(--vxl-text-primary)] placeholder:text-[var(--vxl-text-muted)] focus:outline-none focus:border-[var(--vxl-accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (customSansDraft.trim()) update({ fontSans: customSansDraft.trim() });
                    }}
                    className="h-8 px-3 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] cursor-pointer whitespace-nowrap"
                  >
                    Apply Font
                  </button>
                </div>
              </section>

              {/* Mono Font */}
              <section className="space-y-2.5 pt-3 border-t border-[var(--vxl-border-subtle)]">
                <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                  Numbers & Coordinates Font (Monospace)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {MONO_FONT_OPTIONS.map((f) => {
                    const active = theme.fontMono.toLowerCase() === f.name.toLowerCase();
                    return (
                      <button
                        key={f.name}
                        type="button"
                        onClick={() => {
                          update({ fontMono: f.name });
                          setCustomMonoDraft(f.name);
                        }}
                        className={`px-2.5 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent)] text-[var(--vxl-text-primary)]'
                            : 'bg-[var(--vxl-bg-control)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-secondary)] hover:border-[var(--vxl-border-strong)]'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">{f.name}</div>
                        <div className="text-[10px] text-[var(--vxl-text-muted)] truncate">
                          {f.category}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customMonoDraft}
                    onChange={(e) => setCustomMonoDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customMonoDraft.trim()) {
                        update({ fontMono: customMonoDraft.trim() });
                      }
                    }}
                    placeholder="Type any Google Mono Font (e.g. Roboto Mono, Ubuntu Mono)..."
                    className="flex-1 h-8 px-2.5 rounded-md bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-xs text-[var(--vxl-text-primary)] placeholder:text-[var(--vxl-text-muted)] focus:outline-none focus:border-[var(--vxl-accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (customMonoDraft.trim()) update({ fontMono: customMonoDraft.trim() });
                    }}
                    className="h-8 px-3 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] cursor-pointer whitespace-nowrap"
                  >
                    Apply Mono
                  </button>
                </div>
              </section>

              {/* Scale, Tracking & Corner Roundness */}
              <section className="space-y-3 pt-3 border-t border-[var(--vxl-border-subtle)]">
                <h3 className="text-xs font-semibold text-[var(--vxl-text-primary)]">
                  UI Proportions & Geometry
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--vxl-text-secondary)]">Font Scale</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {Math.round(theme.fontScale * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.8}
                      max={1.35}
                      step={0.02}
                      value={theme.fontScale}
                      onChange={(e) => update({ fontScale: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--vxl-text-secondary)]">Letter Spacing</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {theme.letterSpacing >= 0 ? '+' : ''}
                        {theme.letterSpacing.toFixed(2)}em
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-0.04}
                      max={0.1}
                      step={0.005}
                      value={theme.letterSpacing}
                      onChange={(e) => update({ letterSpacing: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--vxl-text-secondary)]">Corner Radius</span>
                      <span className="font-mono text-[var(--vxl-text-primary)]">
                        {theme.radius}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={16}
                      step={1}
                      value={theme.radius}
                      onChange={(e) => update({ radius: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                </div>
              </section>
            </div>
          )}

          {tab === 'io' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onExportThemeFile(theme)}
                  className="h-8 px-3 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Theme (.json)
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import Theme File
                </button>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy JSON'}
                </button>
              </div>

              <textarea
                value={jsonDraft}
                onChange={(e) => setJsonDraft(e.target.value)}
                rows={13}
                spellCheck={false}
                className="w-full p-3 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border)] font-mono text-[11px] text-[var(--vxl-text-primary)] focus:outline-none focus:border-[var(--vxl-accent)]"
              />

              {jsonError && (
                <p className="text-xs text-[var(--vxl-danger)] font-medium">{jsonError}</p>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleApplyJson}
                  className="h-8 px-3.5 rounded-md bg-[var(--vxl-bg-hover)] hover:bg-[var(--vxl-bg-active)] border border-[var(--vxl-border)] text-xs font-semibold text-[var(--vxl-text-primary)] cursor-pointer"
                >
                  Apply Edited JSON
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-t border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)] shrink-0">
          <button
            type="button"
            onClick={() => {
              onChangeTheme({ ...DEFAULT_THEME });
              setCustomSansDraft(DEFAULT_THEME.fontSans);
              setCustomMonoDraft(DEFAULT_THEME.fontMono);
            }}
            className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Default
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = generateRandomTheme(theme.isLight);
                onChangeTheme(next);
                setCustomSansDraft(next.fontSans);
                setCustomMonoDraft(next.fontMono);
              }}
              className="h-8 px-3 rounded-md bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-xs font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center gap-1.5 cursor-pointer"
            >
              <Dices className="w-3.5 h-3.5" />
              Shuffle
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-4 rounded-md bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] text-xs font-semibold text-[var(--vxl-text-on-accent)] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
