import {
  AnimationInterpolation,
  AnimationKeyframe,
  AnimationTrack,
  ShapeGroup,
  Vec3,
  VoxelAnimationClip,
  VoxelShape,
} from '../types/voxel';
import { generateId } from './voxelMath';

export interface EvaluatedTransform {
  position?: Vec3;
  rotation?: Vec3;
  scale?: Vec3;
  visible?: boolean;
}

export interface EvaluatedPose {
  shapes: Map<string, EvaluatedTransform>;
  groups: Map<string, EvaluatedTransform>;
}

function easeValue(t: number, mode: AnimationInterpolation): number {
  if (mode === 'step') return 0;
  if (mode === 'easeInOut') {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }
  return t;
}

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function evaluateTrack(track: AnimationTrack, time: number): EvaluatedTransform | null {
  const kfs = track.keyframes;
  if (!kfs || kfs.length === 0) return null;

  // Single keyframe or before first
  if (kfs.length === 1 || time <= kfs[0].time) {
    const k = kfs[0];
    return {
      position: k.position,
      rotation: k.rotation,
      scale: k.scale,
      visible: k.visible,
    };
  }

  // After last keyframe
  const last = kfs[kfs.length - 1];
  if (time >= last.time) {
    return {
      position: last.position,
      rotation: last.rotation,
      scale: last.scale,
      visible: last.visible,
    };
  }

  // Find bounding keyframes (tracks are kept sorted by time)
  let prev = kfs[0];
  let next = last;
  for (let i = 0; i < kfs.length - 1; i++) {
    if (time >= kfs[i].time && time <= kfs[i + 1].time) {
      prev = kfs[i];
      next = kfs[i + 1];
      break;
    }
  }

  const span = Math.max(0.00001, next.time - prev.time);
  const rawT = Math.max(0, Math.min(1, (time - prev.time) / span));
  const interp = prev.interp ?? 'linear';
  const t = easeValue(rawT, interp);

  const out: EvaluatedTransform = {};
  if (prev.position && next.position) {
    out.position = lerpVec3(prev.position, next.position, t);
  } else {
    out.position = prev.position ?? next.position;
  }

  if (prev.rotation && next.rotation) {
    out.rotation = lerpVec3(prev.rotation, next.rotation, t);
  } else {
    out.rotation = prev.rotation ?? next.rotation;
  }

  if (prev.scale && next.scale) {
    out.scale = lerpVec3(prev.scale, next.scale, t);
  } else {
    out.scale = prev.scale ?? next.scale;
  }

  out.visible = prev.visible !== undefined ? prev.visible : next.visible;
  return out;
}

/**
 * Evaluate an animation clip at timestamp `t` (seconds) into a reusable EvaluatedPose.
 * Zero React allocations on hot playback loops when target maps are passed in.
 */
export function evaluateAnimationClip(
  clip: VoxelAnimationClip,
  time: number,
  outPose?: EvaluatedPose
): EvaluatedPose {
  const pose: EvaluatedPose = outPose ?? {
    shapes: new Map(),
    groups: new Map(),
  };
  pose.shapes.clear();
  pose.groups.clear();

  const dur = Math.max(0.01, clip.duration);
  const t = clip.loop ? ((time % dur) + dur) % dur : Math.max(0, Math.min(dur, time));

  for (let i = 0; i < clip.tracks.length; i++) {
    const track = clip.tracks[i];
    const evalT = evaluateTrack(track, t);
    if (!evalT) continue;
    if (track.targetType === 'group') {
      pose.groups.set(track.targetId, evalT);
    } else {
      pose.shapes.set(track.targetId, evalT);
    }
  }

  return pose;
}

export function upsertKeyframe(
  clip: VoxelAnimationClip,
  targetType: 'shape' | 'group',
  targetId: string,
  keyframe: AnimationKeyframe
): VoxelAnimationClip {
  const tracks = clip.tracks.map((tr) => ({ ...tr, keyframes: [...tr.keyframes] }));
  let track = tracks.find((tr) => tr.targetType === targetType && tr.targetId === targetId);
  if (!track) {
    track = {
      id: generateId('trk'),
      targetType,
      targetId,
      keyframes: [],
    };
    tracks.push(track);
  }

  const roundedTime = Math.round(keyframe.time * 1000) / 1000;
  const existingIdx = track.keyframes.findIndex((k) => Math.abs(k.time - roundedTime) < 0.015);
  const normalized: AnimationKeyframe = { ...keyframe, time: roundedTime };
  if (existingIdx >= 0) {
    track.keyframes[existingIdx] = normalized;
  } else {
    track.keyframes.push(normalized);
    track.keyframes.sort((a, b) => a.time - b.time);
  }

  return {
    ...clip,
    duration: Math.max(clip.duration, roundedTime),
    tracks,
  };
}

export function deleteKeyframe(
  clip: VoxelAnimationClip,
  trackId: string,
  time: number
): VoxelAnimationClip {
  const tracks = clip.tracks
    .map((tr) => {
      if (tr.id !== trackId) return tr;
      return {
        ...tr,
        keyframes: tr.keyframes.filter((k) => Math.abs(k.time - time) >= 0.015),
      };
    })
    .filter((tr) => tr.keyframes.length > 0);
  return { ...clip, tracks };
}

export function createPresetAnimationClip(
  preset: 'turntable' | 'hover' | 'bounce' | 'flipbook',
  shapes: VoxelShape[],
  targetShapeIds: string[],
  targetGroupId?: string | null,
  groups?: ShapeGroup[]
): VoxelAnimationClip {
  const primaryShapes = targetShapeIds.length > 0
    ? shapes.filter((s) => targetShapeIds.includes(s.id))
    : shapes.slice(0, 1);

  if (preset === 'flipbook') {
    const frameShapes = primaryShapes.length >= 2 ? primaryShapes : shapes;
    const step = 0.25;
    const dur = Math.max(0.5, frameShapes.length * step);
    const tracks: AnimationTrack[] = frameShapes.map((s, idx) => {
      const kfs: AnimationKeyframe[] = [];
      for (let i = 0; i < frameShapes.length; i++) {
        kfs.push({
          time: Math.round(i * step * 1000) / 1000,
          visible: i === idx,
          interp: 'step',
        });
      }
      return {
        id: generateId('trk'),
        targetType: 'shape',
        targetId: s.id,
        keyframes: kfs,
      };
    });
    return {
      id: generateId('anim'),
      name: 'Frame Flipbook',
      duration: dur,
      fps: 24,
      loop: true,
      tracks,
    };
  }

  const tracks: AnimationTrack[] = [];
  const targets: Array<{ type: 'shape' | 'group'; id: string; pos: Vec3; rot: Vec3; scale: Vec3 }> = [];

  if (targetGroupId && groups) {
    const g = groups.find((gr) => gr.id === targetGroupId);
    if (g) {
      targets.push({
        type: 'group',
        id: g.id,
        pos: [0, 0, 0],
        rot: [0, 0, 0],
        scale: [1, 1, 1],
      });
    }
  } else {
    for (const s of primaryShapes) {
      targets.push({
        type: 'shape',
        id: s.id,
        pos: [...s.position],
        rot: [...s.rotation],
        scale: [...s.scale],
      });
    }
  }

  for (const tgt of targets) {
    if (preset === 'turntable') {
      tracks.push({
        id: generateId('trk'),
        targetType: tgt.type,
        targetId: tgt.id,
        keyframes: [
          { time: 0, position: tgt.pos, rotation: tgt.rot, scale: tgt.scale, visible: true, interp: 'linear' },
          {
            time: 4,
            position: tgt.pos,
            rotation: [tgt.rot[0], tgt.rot[1] + Math.PI * 2, tgt.rot[2]],
            scale: tgt.scale,
            visible: true,
            interp: 'linear',
          },
        ],
      });
    } else if (preset === 'hover') {
      tracks.push({
        id: generateId('trk'),
        targetType: tgt.type,
        targetId: tgt.id,
        keyframes: [
          { time: 0, position: tgt.pos, rotation: tgt.rot, scale: tgt.scale, visible: true, interp: 'easeInOut' },
          {
            time: 1.2,
            position: [tgt.pos[0], tgt.pos[1] + 4, tgt.pos[2]],
            rotation: tgt.rot,
            scale: tgt.scale,
            visible: true,
            interp: 'easeInOut',
          },
          { time: 2.4, position: tgt.pos, rotation: tgt.rot, scale: tgt.scale, visible: true, interp: 'easeInOut' },
        ],
      });
    } else {
      tracks.push({
        id: generateId('trk'),
        targetType: tgt.type,
        targetId: tgt.id,
        keyframes: [
          { time: 0, position: tgt.pos, rotation: tgt.rot, scale: [tgt.scale[0] * 1.12, tgt.scale[1] * 0.86, tgt.scale[2] * 1.12], visible: true, interp: 'easeInOut' },
          { time: 0.45, position: [tgt.pos[0], tgt.pos[1] + 8, tgt.pos[2]], rotation: tgt.rot, scale: [tgt.scale[0] * 0.92, tgt.scale[1] * 1.12, tgt.scale[2] * 0.92], visible: true, interp: 'easeInOut' },
          { time: 0.9, position: tgt.pos, rotation: tgt.rot, scale: [tgt.scale[0] * 1.12, tgt.scale[1] * 0.86, tgt.scale[2] * 1.12], visible: true, interp: 'easeInOut' },
        ],
      });
    }
  }

  return {
    id: generateId('anim'),
    name: preset === 'turntable' ? 'Turntable Spin' : preset === 'hover' ? 'Hover Float' : 'Squash Bounce',
    duration: preset === 'turntable' ? 4 : preset === 'hover' ? 2.4 : 0.9,
    fps: 24,
    loop: true,
    tracks,
  };
}
