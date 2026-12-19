import React, { useEffect, useMemo, useState } from 'react';
import { Search, Command, Keyboard, RotateCcw, X } from 'lucide-react';

export interface CommandItem {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  keywords?: string;
  run: () => void;
}

export type KeybindActionId =
  | 'tool_select'
  | 'tool_add'
  | 'tool_erase'
  | 'tool_paint'
  | 'tool_noise'
  | 'tool_spray'
  | 'tool_shade'
  | 'tool_bucket'
  | 'tool_extrude'
  | 'tool_box_drag'
  | 'tool_eyedropper'
  | 'frame_view'
  | 'drop_floor'
  | 'open_modifiers'
  | 'open_slice';

export const DEFAULT_KEYBINDS: Record<KeybindActionId, string> = {
  tool_select: 'v',
  tool_add: 'b',
  tool_erase: 'e',
  tool_paint: 'p',
  tool_noise: 'n',
  tool_spray: 'a',
  tool_shade: 'd',
  tool_bucket: 'k',
  tool_extrude: 'x',
  tool_box_drag: 'u',
  tool_eyedropper: 'i',
  frame_view: 'f',
  drop_floor: 'l',
  open_modifiers: 'm',
  open_slice: 'j',
};

export const KEYBIND_LABELS: Record<KeybindActionId, string> = {
  tool_select: 'Select / Transform Tool',
  tool_add: 'Add Voxel Brush',
  tool_erase: 'Erase Voxel Brush',
  tool_paint: 'Solid Paint Brush',
  tool_noise: 'Noise Texture Brush',
  tool_spray: 'Spray Brush',
  tool_shade: 'Shade Lighten/Darken',
  tool_bucket: 'Flood Fill Bucket',
  tool_extrude: 'Face Extrude Tool',
  tool_box_drag: 'Box Drag Fill',
  tool_eyedropper: 'Eyedropper Color Picker',
  frame_view: 'Frame Camera on Model',
  drop_floor: 'Drop Shape(s) to Floor',
  open_modifiers: 'Open Procedural Modifiers',
  open_slice: 'Toggle Slice & Blueprints',
};

interface CommandPaletteModalProps {
  isOpen: boolean;
  commands: CommandItem[];
  keybinds: Record<KeybindActionId, string>;
  onChangeKeybind: (action: KeybindActionId, key: string) => void;
  onResetKeybinds: () => void;
  onClose: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  commands,
  keybinds,
  onChangeKeybind,
  onResetKeybinds,
  onClose,
}) => {
  const [tab, setTab] = useState<'commands' | 'keybinds'>('commands');
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recordingAction, setRecordingAction] = useState<KeybindActionId | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      setRecordingAction(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!recordingAction) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingAction(null);
        return;
      }
      const k = e.key.toLowerCase();
      if (k.length === 1 && /[a-z0-9]/.test(k)) {
        onChangeKeybind(recordingAction, k);
        setRecordingAction(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recordingAction, onChangeKeybind]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.keywords || '').toLowerCase().includes(q)
    );
  }, [commands, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/65 p-3"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[var(--vxl-bg-elevated)] border border-[var(--vxl-border-strong)] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[76dvh]">
        {/* Header tabs */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)]">
          <div className="flex items-center gap-1 p-0.5 rounded-md bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]">
            <button
              type="button"
              onClick={() => setTab('commands')}
              className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                tab === 'commands'
                  ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                  : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
              }`}
            >
              <Command className="w-3.5 h-3.5" />
              Command Palette
            </button>
            <button
              type="button"
              onClick={() => setTab('keybinds')}
              className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                tab === 'keybinds'
                  ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                  : 'text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)]'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              Keybinds
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[var(--vxl-text-muted)] hover:text-[var(--vxl-text-primary)] hover:bg-[var(--vxl-hover-overlay)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {tab === 'commands' ? (
          <>
            <div className="flex items-center gap-2 px-3.5 py-2.5 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-base)]">
              <Search className="w-4 h-4 text-[var(--vxl-text-muted)] shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveIndex((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && filtered[activeIndex]) {
                    e.preventDefault();
                    filtered[activeIndex].run();
                    onClose();
                  } else if (e.key === 'Escape') {
                    onClose();
                  }
                }}
                placeholder="Search tools, generators, modifiers, exports, cameras…"
                className="flex-1 bg-transparent text-xs text-[var(--vxl-text-primary)] placeholder:text-[var(--vxl-text-muted)] focus:outline-none"
              />
              <span className="text-[10px] font-mono text-[var(--vxl-text-muted)] px-1.5 py-0.5 rounded border border-[var(--vxl-border-subtle)]">
                ESC
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
              {filtered.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--vxl-text-muted)]">
                  No matching commands.
                </div>
              ) : (
                filtered.map((cmd, idx) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      cmd.run();
                      onClose();
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                      idx === activeIndex
                        ? 'bg-[var(--vxl-accent-tint)] text-[var(--vxl-text-primary)]'
                        : 'text-[var(--vxl-text-secondary)] hover:bg-[var(--vxl-hover-overlay)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{cmd.label}</div>
                      <div className="text-[10px] text-[var(--vxl-text-muted)]">{cmd.category}</div>
                    </div>
                    {cmd.shortcut && (
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border-subtle)] text-[var(--vxl-text-muted)] shrink-0">
                        {cmd.shortcut}
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
            <div className="flex items-center justify-between pb-1">
              <p className="text-[11px] text-[var(--vxl-text-muted)]">
                Click any shortcut pill and press a letter or number key to rebind.
              </p>
              <button
                type="button"
                onClick={onResetKeybinds}
                className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[10px] text-[var(--vxl-text-secondary)] flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>
            {(Object.keys(KEYBIND_LABELS) as KeybindActionId[]).map((actionId) => {
              const isRecording = recordingAction === actionId;
              return (
                <div
                  key={actionId}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)]"
                >
                  <span className="text-xs text-[var(--vxl-text-primary)]">
                    {KEYBIND_LABELS[actionId]}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRecordingAction(isRecording ? null : actionId)}
                    className={`min-w-[54px] h-6 px-2 rounded font-mono text-[11px] uppercase cursor-pointer border transition-colors ${
                      isRecording
                        ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)] border-[var(--vxl-accent)]'
                        : 'bg-[var(--vxl-bg-control)] text-[var(--vxl-text-primary)] border-[var(--vxl-border)] hover:border-[var(--vxl-accent)]'
                    }`}
                  >
                    {isRecording ? 'Press…' : keybinds[actionId]}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
