import React, { useMemo } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  Repeat,
  Plus,
  Trash2,
  Diamond,
  ChevronDown,
  ChevronUp,
  Film,
  Sparkles,
} from 'lucide-react';
import {
  AnimationInterpolation,
  ShapeGroup,
  VoxelAnimationClip,
  VoxelShape,
} from '../types/voxel';

interface AnimationTimelinePanelProps {
  isOpen: boolean;
  clips: VoxelAnimationClip[];
  activeClipId: string | null;
  currentTime: number;
  isPlaying: boolean;
  shapes: VoxelShape[];
  groups: ShapeGroup[];
  selectedShapeIds: string[];
  selectedGroupId: string | null;
  onToggleOpen: () => void;
  onSelectClip: (clipId: string) => void;
  onCreateClip: (preset: 'empty' | 'turntable' | 'hover' | 'bounce' | 'flipbook') => void;
  onDeleteClip: (clipId: string) => void;
  onUpdateClipMeta: (clipId: string, patch: Partial<Pick<VoxelAnimationClip, 'name' | 'duration' | 'fps' | 'loop'>>) => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onAddKeyframe: (interp?: AnimationInterpolation) => void;
  onDeleteKeyframe: (trackId: string, time: number) => void;
}

export const AnimationTimelinePanel: React.FC<AnimationTimelinePanelProps> = ({
  isOpen,
  clips,
  activeClipId,
  currentTime,
  isPlaying,
  shapes,
  groups,
  selectedShapeIds,
  selectedGroupId,
  onToggleOpen,
  onSelectClip,
  onCreateClip,
  onDeleteClip,
  onUpdateClipMeta,
  onTogglePlay,
  onSeek,
  onAddKeyframe,
  onDeleteKeyframe,
}) => {
  const [newInterp, setNewInterp] = React.useState<AnimationInterpolation>('easeInOut');

  const activeClip = useMemo(
    () => clips.find((c) => c.id === activeClipId) ?? clips[0] ?? null,
    [clips, activeClipId]
  );

  const shapeNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of shapes) m.set(s.id, s.name);
    return m;
  }, [shapes]);

  const groupNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of groups) m.set(g.id, g.name);
    return m;
  }, [groups]);

  if (!isOpen) {
    return (
      <div className="h-7 shrink-0 border-t border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-surface)] px-3 flex items-center justify-between text-[11px] select-none">
        <button
          type="button"
          onClick={onToggleOpen}
          className="flex items-center gap-1.5 text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] cursor-pointer"
        >
          <Film className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
          <span className="font-medium">Timeline</span>
          {clips.length > 0 && (
            <span className="font-mono text-[10px] text-[var(--vxl-text-muted)]">
              ({clips.length} {clips.length === 1 ? 'clip' : 'clips'})
            </span>
          )}
          <ChevronUp className="w-3 h-3 text-[var(--vxl-text-muted)]" />
        </button>
        {activeClip && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTogglePlay}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] text-[var(--vxl-text-primary)] cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <span className="font-mono text-[10px] text-[var(--vxl-text-muted)]">
              {currentTime.toFixed(2)}s / {activeClip.duration.toFixed(2)}s
            </span>
          </div>
        )}
      </div>
    );
  }

  const canKeyframe = selectedShapeIds.length > 0 || Boolean(selectedGroupId);
  const duration = activeClip ? Math.max(0.1, activeClip.duration) : 4;

  return (
    <div className="h-44 shrink-0 border-t border-[var(--vxl-border-strong)] bg-[var(--vxl-bg-surface)] flex flex-col select-none">
      {/* Transport Bar */}
      <div className="h-9 px-3 border-b border-[var(--vxl-border-subtle)] bg-[var(--vxl-bg-base)] flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleOpen}
            className="flex items-center gap-1 text-xs font-semibold text-[var(--vxl-text-primary)] hover:text-[var(--vxl-accent-soft)] cursor-pointer pr-1"
            title="Collapse Timeline"
          >
            <Film className="w-3.5 h-3.5 text-[var(--vxl-accent-soft)]" />
            Timeline
            <ChevronDown className="w-3.5 h-3.5 text-[var(--vxl-text-muted)]" />
          </button>

          <div className="w-px h-4 bg-[var(--vxl-border-subtle)] mx-0.5" />

          <select
            value={activeClip?.id ?? ''}
            onChange={(e) => onSelectClip(e.target.value)}
            className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[11px] text-[var(--vxl-text-primary)] focus:outline-none"
          >
            {clips.length === 0 ? (
              <option value="">No clips yet</option>
            ) : (
              clips.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.duration.toFixed(1)}s)
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            onClick={() => onCreateClip('empty')}
            className="h-6 px-2 rounded bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[11px] flex items-center gap-1 cursor-pointer"
            title="New empty clip"
          >
            <Plus className="w-3 h-3" />
            Clip
          </button>

          <div className="flex items-center gap-0.5">
            {(
              [
                ['turntable', 'Spin'],
                ['hover', 'Hover'],
                ['bounce', 'Bounce'],
                ['flipbook', 'Frames'],
              ] as const
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() => onCreateClip(preset)}
                className="h-6 px-1.5 rounded bg-[var(--vxl-bg-surface)] hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border-subtle)] text-[10px] text-[var(--vxl-text-secondary)] flex items-center gap-0.5 cursor-pointer"
                title={`Create ${label} preset animation`}
              >
                <Sparkles className="w-2.5 h-2.5 text-[var(--vxl-accent-soft)]" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeClip && (
            <>
              <button
                type="button"
                onClick={() => onSeek(0)}
                className="w-6 h-6 rounded flex items-center justify-center bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] cursor-pointer"
                title="Jump to start"
              >
                <SkipBack className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                className={`h-6 px-2.5 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                  isPlaying
                    ? 'bg-[var(--vxl-accent)] text-[var(--vxl-text-on-accent)]'
                    : 'bg-[var(--vxl-bg-control)] hover:bg-[var(--vxl-bg-hover)] text-[var(--vxl-text-primary)]'
                }`}
              >
                {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                onClick={() => onUpdateClipMeta(activeClip.id, { loop: !activeClip.loop })}
                className={`w-6 h-6 rounded flex items-center justify-center border cursor-pointer ${
                  activeClip.loop
                    ? 'bg-[var(--vxl-accent-tint)] border-[var(--vxl-accent-border)] text-[var(--vxl-accent-soft)]'
                    : 'bg-[var(--vxl-bg-control)] border-[var(--vxl-border-subtle)] text-[var(--vxl-text-muted)]'
                }`}
                title="Loop playback"
              >
                <Repeat className="w-3 h-3" />
              </button>

              <span className="font-mono text-[11px] text-[var(--vxl-text-secondary)] px-1">
                {currentTime.toFixed(2)}s
              </span>
              <span className="text-[10px] text-[var(--vxl-text-muted)]">/</span>
              <input
                type="number"
                min={0.2}
                max={60}
                step={0.1}
                value={activeClip.duration}
                onChange={(e) => {
                  const v = Math.max(0.2, Math.min(60, Number(e.target.value) || 1));
                  onUpdateClipMeta(activeClip.id, { duration: v });
                }}
                className="w-12 h-6 px-1 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[10px] font-mono text-center"
                title="Clip duration (seconds)"
              />

              <select
                value={newInterp}
                onChange={(e) => setNewInterp(e.target.value as AnimationInterpolation)}
                className="h-6 px-1.5 rounded bg-[var(--vxl-bg-control)] border border-[var(--vxl-border)] text-[10px]"
                title="Interpolation for new keyframes"
              >
                <option value="linear">Linear</option>
                <option value="easeInOut">Ease</option>
                <option value="step">Step</option>
              </select>

              <button
                type="button"
                disabled={!canKeyframe}
                onClick={() => onAddKeyframe(newInterp)}
                className="h-6 px-2 rounded bg-[var(--vxl-accent)] hover:bg-[var(--vxl-accent-hover)] disabled:opacity-40 text-[var(--vxl-text-on-accent)] text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                title="Record current position, rotation, scale & visibility at playhead"
              >
                <Diamond className="w-3 h-3" />
                Keyframe
              </button>

              <button
                type="button"
                onClick={() => onDeleteClip(activeClip.id)}
                className="w-6 h-6 rounded flex items-center justify-center text-[var(--vxl-text-muted)] hover:text-red-400 hover:bg-[var(--vxl-bg-hover)] cursor-pointer"
                title="Delete clip"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tracks & Scrubber */}
      {!activeClip ? (
        <div className="flex-1 flex items-center justify-center text-xs text-[var(--vxl-text-muted)]">
          Click <strong className="mx-1 text-[var(--vxl-text-primary)]">Spin</strong>,{' '}
          <strong className="mx-1 text-[var(--vxl-text-primary)]">Hover</strong>,{' '}
          <strong className="mx-1 text-[var(--vxl-text-primary)]">Frames</strong>, or{' '}
          <strong className="mx-1 text-[var(--vxl-text-primary)]">+ Clip</strong> to animate shapes and groups (exports natively to .vxls &amp; Godot).
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-3 py-1.5 space-y-1">
          {/* Playhead Scrubber Row */}
          <div className="flex items-center gap-2 pb-1">
            <div className="w-36 shrink-0 text-[10px] font-medium text-[var(--vxl-text-muted)]">
              Playhead ({activeClip.fps} fps)
            </div>
            <div className="flex-1 relative flex items-center">
              <input
                type="range"
                min={0}
                max={duration}
                step={0.01}
                value={Math.min(currentTime, duration)}
                onChange={(e) => onSeek(Number(e.target.value))}
                className="w-full"
              />
            </div>
          </div>

          {activeClip.tracks.length === 0 ? (
            <div className="py-4 text-center text-[11px] text-[var(--vxl-text-muted)]">
              Select a shape or group and click <strong className="text-[var(--vxl-text-primary)]">Keyframe</strong> to add a track.
            </div>
          ) : (
            activeClip.tracks.map((tr) => {
              const label =
                tr.targetType === 'group'
                  ? `📁 ${groupNameById.get(tr.targetId) ?? 'Group'}`
                  : shapeNameById.get(tr.targetId) ?? 'Shape';
              return (
                <div key={tr.id} className="flex items-center gap-2 h-6">
                  <div className="w-36 shrink-0 text-[11px] truncate text-[var(--vxl-text-secondary)]">
                    {label}
                  </div>
                  <div className="flex-1 h-5 rounded bg-[var(--vxl-bg-base)] border border-[var(--vxl-border-subtle)] relative">
                    {/* Playhead line */}
                    <div
                      className="absolute top-0 bottom-0 w-px bg-[var(--vxl-accent)] pointer-events-none"
                      style={{ left: `${Math.min(100, (currentTime / duration) * 100)}%` }}
                    />
                    {tr.keyframes.map((kf) => {
                      const pct = Math.max(0, Math.min(100, (kf.time / duration) * 100));
                      return (
                        <button
                          key={kf.time}
                          type="button"
                          onClick={() => onSeek(kf.time)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            onDeleteKeyframe(tr.id, kf.time);
                          }}
                          title={`${kf.time.toFixed(2)}s (${kf.interp ?? 'linear'}) — Click to jump · Right-click to delete`}
                          style={{ left: `${pct}%` }}
                          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rotate-45 bg-amber-400 hover:bg-amber-300 border border-black/50 cursor-pointer transition-transform hover:scale-125"
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
