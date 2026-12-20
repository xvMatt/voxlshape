import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { Vec3, VoxelMaterial, VoxelShape } from '../types/voxel';
import {
  BRICK_SIZE,
  PackedVoxelVolume,
  packSceneToVoxelVolume,
  raycastPackedVolume,
} from '../engine/voxelVolumePacker';
import { PathTracerSettings } from './RenderInspectorPanel';

export interface PathTracedRenderHandle {
  savePng: () => string | null;
  resetSamples: () => void;
  getCameraState: () => { position: Vec3; target: Vec3 } | null;
  loadHdriFile: (file: File) => Promise<boolean>;
  clearHdri: () => void;
  exportTurntable: (
    frames: number,
    sppPerFrame: number,
    onProgress?: (frame: number, total: number) => void
  ) => Promise<string | null>;
}

interface PathTracedRenderViewportProps {
  shapes: VoxelShape[];
  modelMaterials?: VoxelMaterial[];
  settings: PathTracerSettings;
  paused: boolean;
  initialCamera: { position: Vec3; target: Vec3 } | null;
  onSamplesChange: (spp: number) => void;
  onVolumeInfo: (info: {
    dims: [number, number, number];
    cellSize: number;
    downsampled: boolean;
    filledCells: number;
  }) => void;
  onFocusDistancePick: (dist: number) => void;
}

const FULLSCREEN_VERT = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Shared drift-free Amanatides-Woo DDA with 4x4x4 coarse brickmap empty-space skipping
const SHARED_TRACE_GLSL = /* glsl */ `
uniform sampler3D uVolume;
uniform sampler3D uBrickMap;
uniform sampler2D uMatLut;

uniform vec3 uVolOrigin;
uniform ivec3 uVolDims;
uniform ivec3 uBrickDims;
uniform float uCellSize;

uniform int uGroundEnabled;
uniform float uGroundY;
uniform vec3 uGroundColor;
uniform float uGroundRoughness;
uniform float uGroundReflectivity;

vec3 srgbToLinear(vec3 c) {
  c = max(c, vec3(0.0));
  vec3 lo = c / 12.92;
  vec3 hi = pow(max((c + 0.055) / 1.055, vec3(0.0001)), vec3(2.4));
  return mix(lo, hi, step(vec3(0.04045), c));
}

vec3 safeNormalize(vec3 v, vec3 fallback) {
  float lenSq = dot(v, v);
  return lenSq > 1e-10 ? v * inversesqrt(lenSq) : fallback;
}

vec3 dominantAxisNormal(vec3 d) {
  vec3 a = abs(d);
  if (a.x >= a.y && a.x >= a.z) return vec3(d.x >= 0.0 ? 1.0 : -1.0, 0.0, 0.0);
  if (a.y >= a.z) return vec3(0.0, d.y >= 0.0 ? 1.0 : -1.0, 0.0);
  return vec3(0.0, 0.0, d.z >= 0.0 ? 1.0 : -1.0);
}

struct HitInfo {
  bool hit;
  bool isGround;
  float t;
  vec3 normal;
  vec3 albedo;
  float roughness;
  float metalness;
  float opacity;
  float emission;
  float clearcoat;
  float ior;
  int matSlot;
  ivec3 cell;
  int hitAxis;
};

bool brickOccupied(ivec3 cell) {
  ivec3 b = cell >> 2;
  if (b.x < 0 || b.y < 0 || b.z < 0 || b.x >= uBrickDims.x || b.y >= uBrickDims.y || b.z >= uBrickDims.z) {
    return false;
  }
  return texelFetch(uBrickMap, b, 0).r > 0.5;
}

HitInfo traceScene(vec3 ro, vec3 rd, int ignoreMatSlot, bool insideGlass) {
  HitInfo info;
  info.hit = false;
  info.isGround = false;
  info.t = 1e9;
  info.normal = vec3(0.0, 1.0, 0.0);
  info.albedo = vec3(0.0);
  info.roughness = 0.8;
  info.metalness = 0.0;
  info.opacity = 1.0;
  info.emission = 0.0;
  info.clearcoat = 0.0;
  info.ior = 1.5;
  info.matSlot = 0;
  info.cell = ivec3(0);
  info.hitAxis = -1;

  // Test infinite ground plane first (uGroundColor is already linear from THREE.Color)
  if (uGroundEnabled == 1 && !insideGlass && rd.y < -1e-5) {
    float tg = (uGroundY - ro.y) / rd.y;
    if (tg > 0.001 && tg < info.t) {
      info.hit = true;
      info.isGround = true;
      info.t = tg;
      info.normal = vec3(0.0, 1.0, 0.0);
      info.albedo = max(uGroundColor, vec3(0.0));
      info.roughness = uGroundRoughness;
      info.metalness = 0.0;
      info.clearcoat = uGroundReflectivity;
      info.opacity = 1.0;
      info.emission = 0.0;
      info.ior = 1.45;
    }
  }

  vec3 gRo = (ro - uVolOrigin) / uCellSize;
  vec3 fDims = vec3(uVolDims);

  const float AXIS_EPS = 1e-7;
  const float INF_T = 1e20;
  float tEnter = 0.0;
  float tExit = INF_T;
  int enterAxis = -1;

  if (abs(rd.x) > AXIS_EPS) {
    float inv = 1.0 / rd.x;
    float ta = (0.0 - gRo.x) * inv;
    float tb = (fDims.x - gRo.x) * inv;
    float t0 = min(ta, tb);
    float t1 = max(ta, tb);
    if (t0 > tEnter) { tEnter = t0; enterAxis = 0; }
    tExit = min(tExit, t1);
  } else if (gRo.x < 0.0 || gRo.x > fDims.x) {
    tExit = -1.0;
  }

  if (abs(rd.y) > AXIS_EPS) {
    float inv = 1.0 / rd.y;
    float ta = (0.0 - gRo.y) * inv;
    float tb = (fDims.y - gRo.y) * inv;
    float t0 = min(ta, tb);
    float t1 = max(ta, tb);
    if (t0 > tEnter) { tEnter = t0; enterAxis = 1; }
    tExit = min(tExit, t1);
  } else if (gRo.y < 0.0 || gRo.y > fDims.y) {
    tExit = -1.0;
  }

  if (abs(rd.z) > AXIS_EPS) {
    float inv = 1.0 / rd.z;
    float ta = (0.0 - gRo.z) * inv;
    float tb = (fDims.z - gRo.z) * inv;
    float t0 = min(ta, tb);
    float t1 = max(ta, tb);
    if (t0 > tEnter) { tEnter = t0; enterAxis = 2; }
    tExit = min(tExit, t1);
  } else if (gRo.z < 0.0 || gRo.z > fDims.z) {
    tExit = -1.0;
  }

  if (tEnter <= tExit && tExit > 0.0) {
    vec3 p = clamp(gRo + rd * tEnter, vec3(0.0), fDims - vec3(1e-4));
    ivec3 cell = clamp(ivec3(floor(p)), ivec3(0), uVolDims - ivec3(1));

    ivec3 stepDir = ivec3(
      rd.x >= 0.0 ? 1 : -1,
      rd.y >= 0.0 ? 1 : -1,
      rd.z >= 0.0 ? 1 : -1
    );

    vec3 nextBound = vec3(cell) + vec3(
      stepDir.x > 0 ? 1.0 : 0.0,
      stepDir.y > 0 ? 1.0 : 0.0,
      stepDir.z > 0 ? 1.0 : 0.0
    );

    vec3 tMax = vec3(
      abs(rd.x) > AXIS_EPS ? max(0.0, (nextBound.x - p.x) / rd.x) : INF_T,
      abs(rd.y) > AXIS_EPS ? max(0.0, (nextBound.y - p.y) / rd.y) : INF_T,
      abs(rd.z) > AXIS_EPS ? max(0.0, (nextBound.z - p.z) / rd.z) : INF_T
    );
    vec3 tDelta = vec3(
      abs(rd.x) > AXIS_EPS ? abs(1.0 / rd.x) : INF_T,
      abs(rd.y) > AXIS_EPS ? abs(1.0 / rd.y) : INF_T,
      abs(rd.z) > AXIS_EPS ? abs(1.0 / rd.z) : INF_T
    );

    int lastAxis = enterAxis;
    vec3 lastNormal = vec3(0.0);
    if (enterAxis == 0) lastNormal = vec3(-float(stepDir.x), 0.0, 0.0);
    else if (enterAxis == 1) lastNormal = vec3(0.0, -float(stepDir.y), 0.0);
    else if (enterAxis == 2) lastNormal = vec3(0.0, 0.0, -float(stepDir.z));

    int maxSteps = uVolDims.x + uVolDims.y + uVolDims.z + 24;
    float curT = tEnter;

    for (int i = 0; i < 820; i++) {
      if (i >= maxSteps) break;
      if (curT * uCellSize > info.t) break;
      if (cell.x < 0 || cell.y < 0 || cell.z < 0 || cell.x >= uVolDims.x || cell.y >= uVolDims.y || cell.z >= uVolDims.z) {
        break;
      }

      // Coarse 4x4x4 empty-brick skip (zero visual loss, huge speedup in open air)
      if (!insideGlass && !brickOccupied(cell)) {
        ivec3 b = cell >> 2;
        vec3 bBound = vec3(
          stepDir.x > 0 ? float((b.x + 1) * ${BRICK_SIZE}) : float(b.x * ${BRICK_SIZE}),
          stepDir.y > 0 ? float((b.y + 1) * ${BRICK_SIZE}) : float(b.y * ${BRICK_SIZE}),
          stepDir.z > 0 ? float((b.z + 1) * ${BRICK_SIZE}) : float(b.z * ${BRICK_SIZE})
        );
        float tx = abs(rd.x) > AXIS_EPS ? (bBound.x - gRo.x) / rd.x : INF_T;
        float ty = abs(rd.y) > AXIS_EPS ? (bBound.y - gRo.y) / rd.y : INF_T;
        float tz = abs(rd.z) > AXIS_EPS ? (bBound.z - gRo.z) / rd.z : INF_T;
        float tExitBrick = min(tx, min(ty, tz));
        if (tExitBrick > curT + 1e-4) {
          int exitAxis = 2;
          if (tx <= ty && tx <= tz) exitAxis = 0;
          else if (ty <= tz) exitAxis = 1;
          curT = tExitBrick;
          if (exitAxis == 0) {
            cell.x = stepDir.x > 0 ? (b.x + 1) * ${BRICK_SIZE} : b.x * ${BRICK_SIZE} - 1;
            lastAxis = 0;
            lastNormal = vec3(-float(stepDir.x), 0.0, 0.0);
          } else if (exitAxis == 1) {
            cell.y = stepDir.y > 0 ? (b.y + 1) * ${BRICK_SIZE} : b.y * ${BRICK_SIZE} - 1;
            lastAxis = 1;
            lastNormal = vec3(0.0, -float(stepDir.y), 0.0);
          } else {
            cell.z = stepDir.z > 0 ? (b.z + 1) * ${BRICK_SIZE} : b.z * ${BRICK_SIZE} - 1;
            lastAxis = 2;
            lastNormal = vec3(0.0, 0.0, -float(stepDir.z));
          }
          vec3 np = gRo + rd * curT;
          // Re-anchor voxel cell & tMax cleanly along the non-exit axes
          if (exitAxis != 0) cell.x = clamp(int(floor(np.x)), 0, uVolDims.x - 1);
          if (exitAxis != 1) cell.y = clamp(int(floor(np.y)), 0, uVolDims.y - 1);
          if (exitAxis != 2) cell.z = clamp(int(floor(np.z)), 0, uVolDims.z - 1);
          vec3 nb = vec3(cell) + vec3(
            stepDir.x > 0 ? 1.0 : 0.0,
            stepDir.y > 0 ? 1.0 : 0.0,
            stepDir.z > 0 ? 1.0 : 0.0
          );
          tMax = vec3(
            abs(rd.x) > AXIS_EPS ? max(0.0, (nb.x - gRo.x) / rd.x - tEnter) : INF_T,
            abs(rd.y) > AXIS_EPS ? max(0.0, (nb.y - gRo.y) / rd.y - tEnter) : INF_T,
            abs(rd.z) > AXIS_EPS ? max(0.0, (nb.z - gRo.z) / rd.z - tEnter) : INF_T
          );
          continue;
        }
      }

      vec4 vox = texelFetch(uVolume, cell, 0);
      int slot = int(floor(vox.a * 255.0 + 0.5));
      bool hitSolid = slot > 0 && (insideGlass ? (slot != ignoreMatSlot) : true);
      if (insideGlass && slot == 0) {
        float exactT = curT;
        if (lastAxis == 0 && abs(rd.x) > AXIS_EPS) {
          exactT = (float(cell.x) + (lastNormal.x > 0.0 ? 1.0 : 0.0) - gRo.x) / rd.x;
        } else if (lastAxis == 1 && abs(rd.y) > AXIS_EPS) {
          exactT = (float(cell.y) + (lastNormal.y > 0.0 ? 1.0 : 0.0) - gRo.y) / rd.y;
        } else if (lastAxis == 2 && abs(rd.z) > AXIS_EPS) {
          exactT = (float(cell.z) + (lastNormal.z > 0.0 ? 1.0 : 0.0) - gRo.z) / rd.z;
        }
        info.hit = true;
        info.isGround = false;
        info.t = max(0.0, exactT) * uCellSize;
        info.normal = lastAxis >= 0 ? lastNormal : dominantAxisNormal(-rd);
        info.matSlot = 0;
        info.opacity = 1.0;
        info.cell = cell;
        info.hitAxis = lastAxis;
        break;
      }

      if (hitSolid) {
        float exactT = curT;
        if (lastAxis == 0 && abs(rd.x) > AXIS_EPS) {
          exactT = (float(cell.x) + (lastNormal.x > 0.0 ? 1.0 : 0.0) - gRo.x) / rd.x;
        } else if (lastAxis == 1 && abs(rd.y) > AXIS_EPS) {
          exactT = (float(cell.y) + (lastNormal.y > 0.0 ? 1.0 : 0.0) - gRo.y) / rd.y;
        } else if (lastAxis == 2 && abs(rd.z) > AXIS_EPS) {
          exactT = (float(cell.z) + (lastNormal.z > 0.0 ? 1.0 : 0.0) - gRo.z) / rd.z;
        }
        vec4 m0 = texelFetch(uMatLut, ivec2(slot, 0), 0);
        vec4 m1 = texelFetch(uMatLut, ivec2(slot, 1), 0);
        info.hit = true;
        info.isGround = false;
        info.t = max(0.0, exactT) * uCellSize;
        info.normal = lastAxis >= 0 ? lastNormal : dominantAxisNormal(-rd);
        info.albedo = srgbToLinear(vox.rgb);
        info.roughness = max(0.02, m0.r);
        info.metalness = m0.g;
        info.opacity = m0.b;
        info.emission = m0.a * 4.0;
        info.clearcoat = m1.r;
        info.ior = 1.0 + m1.g * 1.5;
        info.matSlot = slot;
        info.cell = cell;
        info.hitAxis = lastAxis;
        break;
      }

      if (tMax.x < tMax.y) {
        if (tMax.x < tMax.z) {
          curT = tEnter + tMax.x;
          tMax.x += tDelta.x;
          cell.x += stepDir.x;
          lastAxis = 0;
          lastNormal = vec3(-float(stepDir.x), 0.0, 0.0);
        } else {
          curT = tEnter + tMax.z;
          tMax.z += tDelta.z;
          cell.z += stepDir.z;
          lastAxis = 2;
          lastNormal = vec3(0.0, 0.0, -float(stepDir.z));
        }
      } else {
        if (tMax.y < tMax.z) {
          curT = tEnter + tMax.y;
          tMax.y += tDelta.y;
          cell.y += stepDir.y;
          lastAxis = 1;
          lastNormal = vec3(0.0, -float(stepDir.y), 0.0);
        } else {
          curT = tEnter + tMax.z;
          tMax.z += tDelta.z;
          cell.z += stepDir.z;
          lastAxis = 2;
          lastNormal = vec3(0.0, 0.0, -float(stepDir.z));
        }
      }
    }
  }

  return info;
}
`;

// Single-pass normal + depth guide buffer for edge-preserving denoising
const GUIDE_FRAG = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;

out vec4 fragColor;

uniform vec2 uResolution;
uniform vec3 uCamPos;
uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uFovTan;

${SHARED_TRACE_GLSL}

void main() {
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec3 rd = safeNormalize(
    uCamForward + uCamRight * (ndc.x * aspect * uFovTan) + uCamUp * (ndc.y * uFovTan),
    uCamForward
  );
  HitInfo hit = traceScene(uCamPos, rd, 0, false);
  if (!hit.hit) {
    fragColor = vec4(0.0, 0.0, 0.0, 1e6);
  } else {
    fragColor = vec4(hit.normal, hit.t);
  }
}
`;

const PATHTRACE_FRAG = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uPrevAccum;
uniform sampler2D uHdriMap;
uniform int uUseHdri;
uniform float uHdriIntensity;
uniform float uHdriRotation;

uniform vec2 uResolution;
uniform vec3 uCamPos;
uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uFovTan;
uniform float uAperture;
uniform float uFocusDist;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunSoftness;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform float uSkyIntensity;
uniform float uEmissiveBoost;
uniform int uBounces;
uniform float uFogDensity;

uniform int uSampleIndex;
uniform float uSeed;

${SHARED_TRACE_GLSL}

uint rngState;
uint pcgHash(uint v) {
  uint state = v * 747796405u + 2891336453u;
  uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}
void rngInit(vec2 pixel, int sampleIdx, float seed) {
  uvec2 p = uvec2(pixel);
  uint s = uint(mod(max(seed, 0.0), 65536.0));
  rngState = pcgHash(p.x ^ pcgHash(p.y ^ pcgHash(uint(sampleIdx) * 1664525u + s * 1013904223u)));
}
float rand() {
  rngState = rngState * 747796405u + 2891336453u;
  uint word = ((rngState >> ((rngState >> 28u) + 4u)) ^ rngState) * 277803737u;
  word = (word >> 22u) ^ word;
  return float(word) / 4294967295.0;
}

vec3 sampleSky(vec3 dir, bool includeSunDisk) {
  vec3 col;
  if (uUseHdri == 1) {
    float phi = atan(dir.z, dir.x) + uHdriRotation;
    float u = fract(phi / 6.28318530718 + 0.5);
    float v = clamp(acos(clamp(dir.y, -1.0, 1.0)) / 3.14159265359, 0.001, 0.999);
    col = texture(uHdriMap, vec2(u, 1.0 - v)).rgb * uHdriIntensity;
  } else {
    float horizonGlow = pow(max(1.0 - clamp(abs(dir.y), 0.0, 1.0), 1e-5), 4.0);
    vec3 grad = mix(uSkyHorizon, uSkyTop, pow(max(clamp(dir.y, 0.0, 1.0), 1e-5), 0.55));
    if (dir.y < 0.0) {
      grad = mix(uSkyHorizon * 0.55, uSkyHorizon * 0.22, clamp(-dir.y * 2.0, 0.0, 1.0));
    }
    col = grad * uSkyIntensity + uSunColor * horizonGlow * 0.04 * uSkyIntensity;
  }
  if (includeSunDisk) {
    float sd = max(0.0, dot(dir, uSunDir));
    float sunDisk = smoothstep(1.0 - max(0.0005, uSunSoftness * 0.045), 1.0, sd);
    col += uSunColor * sunDisk * 2.5;
  }
  return max(col, vec3(0.0));
}

void buildOrthonormalBasis(vec3 n, out vec3 t, out vec3 b) {
  vec3 up = abs(n.y) < 0.999 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  t = safeNormalize(cross(up, n), vec3(1.0, 0.0, 0.0));
  b = cross(n, t);
}

vec3 sampleCosineHemisphere(vec3 n) {
  float r1 = rand();
  float r2 = rand();
  float phi = 6.28318530718 * r1;
  float sq = sqrt(r2);
  vec3 localDir = vec3(cos(phi) * sq, sin(phi) * sq, sqrt(max(0.0, 1.0 - r2)));
  vec3 t, b;
  buildOrthonormalBasis(n, t, b);
  return safeNormalize(t * localDir.x + b * localDir.y + n * localDir.z, n);
}

vec3 sampleCone(vec3 dir, float radius) {
  if (radius <= 1e-5) return safeNormalize(dir, vec3(0.0, 1.0, 0.0));
  vec3 t, b;
  buildOrthonormalBasis(dir, t, b);
  float r = radius * sqrt(rand());
  float a = 6.28318530718 * rand();
  return safeNormalize(dir + (t * cos(a) + b * sin(a)) * r, dir);
}

vec3 faceOffsetOrigin(HitInfo hit, vec3 hitPos, vec3 n, float intoCell) {
  if (hit.isGround) {
    return hitPos + vec3(0.0, max(0.002, 0.003 * uCellSize), 0.0);
  }
  if (hit.hitAxis < 0) {
    return hitPos + n * max(0.004, 0.004 * uCellSize);
  }
  vec3 gHit = (hitPos - uVolOrigin) / uCellSize;
  vec3 gPos = clamp(gHit, vec3(hit.cell) + vec3(0.002), vec3(hit.cell) + vec3(0.998));
  if (hit.hitAxis == 0) {
    float f = n.x > 0.0 ? (intoCell < 0.0 ? 1.002 : 0.998) : (intoCell < 0.0 ? -0.002 : 0.002);
    gPos.x = float(hit.cell.x) + f;
  } else if (hit.hitAxis == 1) {
    float f = n.y > 0.0 ? (intoCell < 0.0 ? 1.002 : 0.998) : (intoCell < 0.0 ? -0.002 : 0.002);
    gPos.y = float(hit.cell.y) + f;
  } else {
    float f = n.z > 0.0 ? (intoCell < 0.0 ? 1.002 : 0.998) : (intoCell < 0.0 ? -0.002 : 0.002);
    gPos.z = float(hit.cell.z) + f;
  }
  return uVolOrigin + gPos * uCellSize;
}

bool traceShadow(vec3 ro, vec3 rd) {
  HitInfo sh = traceScene(ro, rd, 0, false);
  if (!sh.hit) return false;
  if (!sh.isGround && sh.opacity < 0.85) {
    return rand() < (sh.opacity * 0.4);
  }
  return true;
}

float schlickFresnel(float cosTheta, float ior) {
  float r0 = (1.0 - ior) / (1.0 + ior);
  r0 = r0 * r0;
  return r0 + (1.0 - r0) * pow(max(1.0 - clamp(cosTheta, 0.0, 1.0), 1e-5), 5.0);
}

void main() {
  rngInit(gl_FragCoord.xy, uSampleIndex, uSeed);

  vec2 jitter = vec2(rand() - 0.5, rand() - 0.5);
  vec2 ndc = ((gl_FragCoord.xy + jitter) / uResolution) * 2.0 - 1.0;
  float aspect = uResolution.x / max(1.0, uResolution.y);

  vec3 rd = safeNormalize(
    uCamForward + uCamRight * (ndc.x * aspect * uFovTan) + uCamUp * (ndc.y * uFovTan),
    uCamForward
  );
  vec3 ro = uCamPos;

  if (uAperture > 0.001) {
    vec3 focusPt = ro + rd * uFocusDist;
    float a = rand() * 6.28318530718;
    float r = sqrt(rand()) * uAperture;
    vec3 lensOffset = (uCamRight * cos(a) + uCamUp * sin(a)) * r;
    ro += lensOffset;
    rd = safeNormalize(focusPt - ro, rd);
  }

  vec3 radiance = vec3(0.0);
  vec3 throughput = vec3(1.0);
  bool insideGlass = false;
  int currentGlassSlot = 0;
  bool allowSunDisk = true;

  for (int bounce = 0; bounce < 5; bounce++) {
    if (bounce > uBounces) break;

    HitInfo hit = traceScene(ro, rd, currentGlassSlot, insideGlass);
    if (!hit.hit) {
      vec3 skyCol = sampleSky(rd, allowSunDisk);
      if (bounce >= 1) {
        float skyLuma = dot(skyCol, vec3(0.2126, 0.7152, 0.0722));
        if (skyLuma > 6.0) skyCol *= 6.0 / skyLuma;
      }
      radiance += throughput * skyCol;
      break;
    }

    vec3 hitPos = ro + rd * hit.t;

    if (uFogDensity > 0.0 && bounce == 0) {
      float fogF = 1.0 - exp(-hit.t * uFogDensity);
      radiance += throughput * sampleSky(rd, false) * fogF * 0.55;
      throughput *= (1.0 - fogF * 0.55);
    }

    if (insideGlass && hit.matSlot == 0) {
      vec3 n = hit.normal;
      float cosI = clamp(dot(-rd, n), 0.0, 1.0);
      float F = schlickFresnel(cosI, 1.5);
      vec3 refr = refract(rd, n, 1.5);
      if (dot(refr, refr) < 1e-6 || rand() < F) {
        rd = reflect(rd, n);
        ro = faceOffsetOrigin(hit, hitPos, n, -1.0);
      } else {
        rd = safeNormalize(refr, rd);
        ro = faceOffsetOrigin(hit, hitPos, n, 1.0);
        insideGlass = false;
        currentGlassSlot = 0;
      }
      allowSunDisk = true;
      continue;
    }

    if (hit.emission > 0.02) {
      float emitScale = bounce == 0 ? uEmissiveBoost : min(uEmissiveBoost, 2.5);
      radiance += throughput * hit.albedo * hit.emission * emitScale;
    }

    if (!hit.isGround && hit.opacity < 0.92 && hit.metalness < 0.3) {
      vec3 n = dot(rd, hit.normal) < 0.0 ? hit.normal : -hit.normal;
      float cosI = clamp(dot(-rd, n), 0.0, 1.0);
      float eta = 1.0 / hit.ior;
      float F = schlickFresnel(cosI, hit.ior);
      vec3 refr = refract(rd, n, eta);
      vec3 glassOutOrigin = faceOffsetOrigin(hit, hitPos, n, -1.0);

      vec3 sunDirJ = sampleCone(uSunDir, uSunSoftness);
      if (dot(n, sunDirJ) > 0.0 && !traceShadow(glassOutOrigin, sunDirJ)) {
        vec3 h = safeNormalize(sunDirJ - rd, n);
        float spec = pow(max(1e-5, dot(n, h)), mix(256.0, 12.0, hit.roughness));
        radiance += throughput * uSunColor * spec * 1.4;
      }

      if (dot(refr, refr) < 1e-6 || rand() < F) {
        vec3 reflBase = reflect(rd, n);
        vec3 reflDirJ = sampleCone(reflBase, hit.roughness * 0.25);
        rd = dot(reflDirJ, n) > 0.0 ? reflDirJ : reflBase;
        ro = glassOutOrigin;
      } else {
        vec3 refrBase = safeNormalize(refr, rd);
        vec3 refrDirJ = sampleCone(refrBase, hit.roughness * 0.18);
        rd = dot(refrDirJ, n) < 0.0 ? refrDirJ : refrBase;
        ro = faceOffsetOrigin(hit, hitPos, n, 1.0);
        throughput *= mix(vec3(1.0), hit.albedo, 0.35 + (1.0 - hit.opacity) * 0.2);
        insideGlass = true;
        currentGlassSlot = hit.matSlot;
      }
      allowSunDisk = hit.roughness < 0.08;
      continue;
    }

    vec3 n = hit.normal;
    vec3 outOrigin = faceOffsetOrigin(hit, hitPos, n, -1.0);
    float specProb = clamp(mix(0.04, 1.0, hit.metalness) + hit.clearcoat * 0.35, 0.0, 1.0);
    float cosTheta = clamp(dot(-rd, n), 0.0, 1.0);
    float fresnel = schlickFresnel(cosTheta, mix(hit.ior, 2.5, hit.metalness));

    vec3 sunSampleDir = sampleCone(uSunDir, uSunSoftness);
    float nDotL = max(0.0, dot(n, sunSampleDir));
    if (nDotL > 0.0 && max(uSunColor.r, max(uSunColor.g, uSunColor.b)) > 0.01) {
      if (!traceShadow(outOrigin, sunSampleDir)) {
        vec3 diffuseCol = hit.albedo * (1.0 - hit.metalness * 0.9);
        vec3 h = safeNormalize(sunSampleDir - rd, n);
        float shininess = mix(220.0, 6.0, hit.roughness * hit.roughness);
        float specTerm = pow(max(1e-5, dot(n, h)), shininess) * (specProb + 0.15) * 0.45;
        vec3 specTint = mix(vec3(1.0), hit.albedo, hit.metalness);
        vec3 directContrib = throughput * uSunColor * (diffuseCol * 0.3183 + specTint * specTerm) * nDotL;
        if (bounce >= 1) {
          float dl = dot(directContrib, vec3(0.2126, 0.7152, 0.0722));
          if (dl > 5.0) directContrib *= 5.0 / dl;
        }
        radiance += directContrib;
      }
    }

    float roughSpecDamp = 1.0 - hit.roughness * 0.45;
    vec3 F = mix(vec3(fresnel) * (0.4 + hit.clearcoat * 0.6) * roughSpecDamp, hit.albedo, hit.metalness);
    float specW = max(F.r, max(F.g, F.b));
    float diffW = max(hit.albedo.r, max(hit.albedo.g, hit.albedo.b)) * (1.0 - hit.metalness);
    float pSpec = (specW + diffW) > 1e-4 ? clamp(specW / (specW + diffW), 0.0, 0.95) : 0.0;
    if (hit.metalness > 0.95) pSpec = 1.0;

    if (rand() < pSpec) {
      vec3 reflDir = reflect(rd, n);
      float coneR = hit.roughness * hit.roughness * 0.85;
      rd = sampleCone(reflDir, coneR);
      if (dot(rd, n) <= 0.0) {
        rd = sampleCosineHemisphere(n);
        throughput *= hit.albedo * (1.0 - hit.metalness);
        allowSunDisk = false;
      } else {
        throughput *= F / max(pSpec, 0.05);
        allowSunDisk = coneR < 0.05;
      }
    } else {
      float pDiff = max(1.0 - pSpec, 0.05);
      rd = sampleCosineHemisphere(n);
      throughput *= hit.albedo * (1.0 - hit.metalness) * (1.0 - F) / pDiff;
      allowSunDisk = false;
    }
    ro = outOrigin;

    if (bounce >= 2) {
      float p = clamp(max(throughput.r, max(throughput.g, throughput.b)), 0.12, 0.95);
      if (rand() > p) break;
      throughput /= p;
    }
  }

  float luma = dot(radiance, vec3(0.2126, 0.7152, 0.0722));
  if (luma > 8.0) radiance *= 8.0 / luma;

  vec3 safeRad = radiance;
  if (any(isnan(safeRad)) || any(isinf(safeRad))) safeRad = vec3(0.0);
  safeRad = max(safeRad, vec3(0.0));

  vec3 accum;
  if (uSampleIndex == 0) {
    accum = safeRad;
  } else {
    ivec2 px = clamp(ivec2(gl_FragCoord.xy), ivec2(0), textureSize(uPrevAccum, 0) - ivec2(1));
    vec3 prev = texelFetch(uPrevAccum, px, 0).rgb;
    if (any(isnan(prev)) || any(isinf(prev))) prev = safeRad;
    float weight = 1.0 / float(uSampleIndex + 1);
    accum = mix(prev, safeRad, weight);
  }
  fragColor = vec4(accum, 1.0);
}
`;

// Edge-aware normal+depth-guided denoiser + tone mapping display pass
const DISPLAY_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uAccumTex;
uniform sampler2D uGuideTex;
uniform float uExposure;
uniform int uToneMap; // 0=ACES, 1=Reinhard, 2=Linear
uniform int uDenoise;
uniform float uDenoiseStrength;
uniform int uSamples;

vec3 acesFilm(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 linearToSrgb(vec3 c) {
  c = max(c, vec3(0.0));
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

void main() {
  ivec2 texSz = textureSize(uAccumTex, 0);
  ivec2 px = clamp(ivec2(vUv * vec2(texSz)), ivec2(0), texSz - ivec2(1));
  vec3 centerCol = texelFetch(uAccumTex, px, 0).rgb;
  if (any(isnan(centerCol)) || any(isinf(centerCol))) centerCol = vec3(0.0);

  vec3 col = centerCol;
  if (uDenoise == 1 && uDenoiseStrength > 0.01 && uSamples < 256) {
    vec4 centerGuide = texelFetch(uGuideTex, clamp(px, ivec2(0), textureSize(uGuideTex, 0) - ivec2(1)), 0);
    vec3 cN = centerGuide.xyz;
    float cD = centerGuide.w;
    bool isSky = cD > 1e5;

    if (!isSky) {
      // Automatically taper blur radius gently as SPP rises so converged renders stay razor crisp
      float sppFade = clamp(1.0 / sqrt(max(1.0, float(uSamples) * 0.18)), 0.12, 1.0);
      float strength = uDenoiseStrength * sppFade;
      float sigmaC = max(0.08, strength * 0.85);
      float sigmaD = max(0.4, cD * 0.035);
      float wSum = 1.0;
      vec3 acc = centerCol;

      // 5x5 A-Trous-style sparse kernel preserving hard voxel edges via normal + depth guides
      const int OFF[5] = int[5](-2, -1, 0, 1, 2);
      const float KW[5] = float[5](0.12, 0.25, 0.35, 0.25, 0.12);
      for (int iy = 0; iy < 5; iy++) {
        for (int ix = 0; ix < 5; ix++) {
          if (ix == 2 && iy == 2) continue;
          ivec2 q = clamp(px + ivec2(OFF[ix], OFF[iy]), ivec2(0), texSz - ivec2(1));
          vec4 qG = texelFetch(uGuideTex, q, 0);
          if (dot(qG.xyz, cN) < 0.85) continue;
          float dDiff = abs(qG.w - cD);
          if (dDiff > sigmaD * 2.5) continue;
          vec3 qCol = texelFetch(uAccumTex, q, 0).rgb;
          if (any(isnan(qCol)) || any(isinf(qCol))) continue;
          vec3 dc = qCol - centerCol;
          float wCol = exp(-dot(dc, dc) / (2.0 * sigmaC * sigmaC));
          float wDepth = exp(-(dDiff * dDiff) / (2.0 * sigmaD * sigmaD));
          float w = KW[ix] * KW[iy] * wCol * wDepth;
          acc += qCol * w;
          wSum += w;
        }
      }
      col = mix(centerCol, acc / wSum, clamp(strength * 1.15, 0.0, 1.0));
    }
  }

  col = max(col, vec3(0.0)) * uExposure;
  if (uToneMap == 0) {
    col = acesFilm(col);
  } else if (uToneMap == 1) {
    col = col / (col + vec3(1.0));
  } else {
    col = clamp(col, 0.0, 1.0);
  }
  col = linearToSrgb(col);
  fragColor = vec4(col, 1.0);
}
`;

function hexToRgbVec3(hex: string): THREE.Vector3 {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
}

export const PathTracedRenderViewport = forwardRef<PathTracedRenderHandle, PathTracedRenderViewportProps>(
  function PathTracedRenderViewport(props, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const propsRef = useRef(props);
    propsRef.current = props;

    const [ready, setReady] = useState(false);

    const stateRef = useRef<{
      renderer: THREE.WebGLRenderer;
      camera: THREE.PerspectiveCamera;
      controls: OrbitControls;
      volume: PackedVoxelVolume;
      volumeTex: THREE.Data3DTexture;
      brickTex: THREE.Data3DTexture;
      matLutTex: THREE.DataTexture;
      hdriTex: THREE.Texture | null;
      fallbackHdri: THREE.DataTexture;
      rtA: THREE.WebGLRenderTarget;
      rtB: THREE.WebGLRenderTarget;
      guideRT: THREE.WebGLRenderTarget;
      ptMat: THREE.ShaderMaterial;
      guideMat: THREE.ShaderMaterial;
      dispMat: THREE.ShaderMaterial;
      quadScene: THREE.Scene;
      guideScene: THREE.Scene;
      dispScene: THREE.Scene;
      quadCam: THREE.OrthographicCamera;
      fullW: number;
      fullH: number;
      curScale: number;
      spp: number;
      ping: boolean;
      dirty: boolean;
      guideDirty: boolean;
      lastReportedSpp: number;
      interacting: boolean;
      exporting: boolean;
      resetAccum: () => void;
      resizeTargets: (scale: number) => void;
      renderOnePass: (overrideSamples?: number) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      savePng() {
        const st = stateRef.current;
        if (!st) return null;
        st.renderer.setRenderTarget(null);
        st.dispMat.uniforms.uAccumTex.value = st.ping ? st.rtB.texture : st.rtA.texture;
        st.dispMat.uniforms.uGuideTex.value = st.guideRT.texture;
        st.dispMat.uniforms.uSamples.value = st.spp;
        st.renderer.render(st.dispScene, st.quadCam);
        return st.renderer.domElement.toDataURL('image/png');
      },
      resetSamples() {
        stateRef.current?.resetAccum();
      },
      getCameraState() {
        const st = stateRef.current;
        if (!st) return null;
        return {
          position: [
            Number(st.camera.position.x.toFixed(2)),
            Number(st.camera.position.y.toFixed(2)),
            Number(st.camera.position.z.toFixed(2)),
          ],
          target: [
            Number(st.controls.target.x.toFixed(2)),
            Number(st.controls.target.y.toFixed(2)),
            Number(st.controls.target.z.toFixed(2)),
          ],
        };
      },
      async loadHdriFile(file: File): Promise<boolean> {
        const st = stateRef.current;
        if (!st) return false;
        const lower = file.name.toLowerCase();
        const url = URL.createObjectURL(file);
        try {
          let tex: THREE.Texture;
          if (lower.endsWith('.hdr')) {
            const loader = new RGBELoader();
            tex = await loader.loadAsync(url);
          } else {
            const loader = new THREE.TextureLoader();
            tex = await loader.loadAsync(url);
            tex.colorSpace = THREE.SRGBColorSpace;
          }
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.needsUpdate = true;

          st.hdriTex?.dispose();
          st.hdriTex = tex;
          st.ptMat.uniforms.uHdriMap.value = tex;
          st.ptMat.uniforms.uUseHdri.value = 1;
          st.resetAccum();
          return true;
        } catch {
          return false;
        } finally {
          URL.revokeObjectURL(url);
        }
      },
      clearHdri() {
        const st = stateRef.current;
        if (!st) return;
        st.hdriTex?.dispose();
        st.hdriTex = null;
        st.ptMat.uniforms.uHdriMap.value = st.fallbackHdri;
        st.ptMat.uniforms.uUseHdri.value = 0;
        st.resetAccum();
      },
      async exportTurntable(frames: number, sppPerFrame: number, onProgress?: (frame: number, total: number) => void) {
        const st = stateRef.current;
        if (!st || frames < 2) return null;
        st.exporting = true;
        const savedPos = st.camera.position.clone();
        const savedTarget = st.controls.target.clone();
        const offset = savedPos.clone().sub(savedTarget);
        const radiusXZ = Math.hypot(offset.x, offset.z);
        const baseAngle = Math.atan2(offset.x, offset.z);

        const prevScale = st.curScale;
        st.resizeTargets(1.0);

        const fw = Math.min(512, st.fullW);
        const fh = Math.round((fw / Math.max(1, st.fullW)) * st.fullH);
        const sheet = document.createElement('canvas');
        sheet.width = fw * frames;
        sheet.height = fh;
        const ctx = sheet.getContext('2d');
        if (!ctx) {
          st.exporting = false;
          return null;
        }

        const waitFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

        try {
          for (let f = 0; f < frames; f++) {
            onProgress?.(f + 1, frames);
            const ang = baseAngle + (f / frames) * Math.PI * 2;
            st.camera.position.set(
              savedTarget.x + Math.sin(ang) * radiusXZ,
              savedPos.y,
              savedTarget.z + Math.cos(ang) * radiusXZ
            );
            st.camera.lookAt(savedTarget);
            st.resetAccum();
            for (let s = 0; s < sppPerFrame; s++) {
              st.renderOnePass(s);
              if (s % 4 === 3) await waitFrame();
            }
            ctx.drawImage(st.renderer.domElement, f * fw, 0, fw, fh);
          }
          return sheet.toDataURL('image/png');
        } finally {
          st.camera.position.copy(savedPos);
          st.controls.target.copy(savedTarget);
          st.controls.update();
          st.resizeTargets(prevScale);
          st.resetAccum();
          st.exporting = false;
        }
      },
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      const initW = Math.max(2, container.clientWidth);
      const initH = Math.max(2, container.clientHeight);
      const pr = Math.min(window.devicePixelRatio || 1, 1.5);
      renderer.setPixelRatio(pr);
      renderer.setSize(initW, initH);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);

      const gl = renderer.getContext() as WebGL2RenderingContext;
      const hasFloatCB = Boolean(gl.getExtension('EXT_color_buffer_float'));
      const hasHalfFloatCB = Boolean(gl.getExtension('EXT_color_buffer_half_float'));
      const rtType = hasFloatCB
        ? THREE.FloatType
        : hasHalfFloatCB
        ? THREE.HalfFloatType
        : THREE.UnsignedByteType;

      const fullW = Math.max(2, Math.floor(initW * pr));
      const fullH = Math.max(2, Math.floor(initH * pr));
      const rtOpts: THREE.RenderTargetOptions = {
        type: rtType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
        stencilBuffer: false,
      };
      const rtA = new THREE.WebGLRenderTarget(fullW, fullH, rtOpts);
      const rtB = new THREE.WebGLRenderTarget(fullW, fullH, rtOpts);
      const guideRT = new THREE.WebGLRenderTarget(fullW, fullH, rtOpts);

      const volume = packSceneToVoxelVolume(propsRef.current.shapes, propsRef.current.modelMaterials);
      propsRef.current.onVolumeInfo({
        dims: volume.dims,
        cellSize: volume.cellSize,
        downsampled: volume.downsampled,
        filledCells: volume.filledCells,
      });

      const volumeTex = new THREE.Data3DTexture(
        volume.voxelData,
        volume.dims[0],
        volume.dims[1],
        volume.dims[2]
      );
      volumeTex.format = THREE.RGBAFormat;
      volumeTex.type = THREE.UnsignedByteType;
      volumeTex.minFilter = THREE.NearestFilter;
      volumeTex.magFilter = THREE.NearestFilter;
      volumeTex.wrapS = THREE.ClampToEdgeWrapping;
      volumeTex.wrapT = THREE.ClampToEdgeWrapping;
      volumeTex.wrapR = THREE.ClampToEdgeWrapping;
      volumeTex.unpackAlignment = 1;
      volumeTex.needsUpdate = true;

      const brickTex = new THREE.Data3DTexture(
        volume.brickData,
        volume.brickDims[0],
        volume.brickDims[1],
        volume.brickDims[2]
      );
      brickTex.format = THREE.RedFormat;
      brickTex.type = THREE.UnsignedByteType;
      brickTex.minFilter = THREE.NearestFilter;
      brickTex.magFilter = THREE.NearestFilter;
      brickTex.wrapS = THREE.ClampToEdgeWrapping;
      brickTex.wrapT = THREE.ClampToEdgeWrapping;
      brickTex.wrapR = THREE.ClampToEdgeWrapping;
      brickTex.unpackAlignment = 1;
      brickTex.needsUpdate = true;

      const matLutTex = new THREE.DataTexture(volume.materialLut, 256, 2, THREE.RGBAFormat);
      matLutTex.minFilter = THREE.NearestFilter;
      matLutTex.magFilter = THREE.NearestFilter;
      matLutTex.wrapS = THREE.ClampToEdgeWrapping;
      matLutTex.wrapT = THREE.ClampToEdgeWrapping;
      matLutTex.unpackAlignment = 1;
      matLutTex.needsUpdate = true;

      const fallbackHdri = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
      fallbackHdri.needsUpdate = true;

      const camera = new THREE.PerspectiveCamera(propsRef.current.settings.fov, initW / initH, 0.2, 100000);
      if (propsRef.current.initialCamera) {
        camera.position.set(...propsRef.current.initialCamera.position);
      } else {
        camera.position.set(42, 34, 48);
      }

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.09;
      controls.minDistance = 1;
      controls.maxDistance = Infinity;
      if (propsRef.current.initialCamera) {
        controls.target.set(...propsRef.current.initialCamera.target);
      } else {
        controls.target.set(
          volume.origin[0] + volume.dims[0] * volume.cellSize * 0.5,
          volume.origin[1] + volume.dims[1] * volume.cellSize * 0.35,
          volume.origin[2] + volume.dims[2] * volume.cellSize * 0.5
        );
      }
      controls.update();

      const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const quadGeo = new THREE.PlaneGeometry(2, 2);

      const s0 = propsRef.current.settings;
      const sharedUniforms = {
        uVolume: { value: volumeTex },
        uBrickMap: { value: brickTex },
        uMatLut: { value: matLutTex },
        uVolOrigin: { value: new THREE.Vector3(...volume.origin) },
        uVolDims: { value: new THREE.Vector3(...volume.dims) },
        uBrickDims: { value: new THREE.Vector3(...volume.brickDims) },
        uCellSize: { value: volume.cellSize },
        uGroundEnabled: { value: s0.groundEnabled ? 1 : 0 },
        uGroundY: { value: Math.min(0, volume.origin[1]) },
        uGroundColor: { value: hexToRgbVec3(s0.groundColor) },
        uGroundRoughness: { value: s0.groundRoughness },
        uGroundReflectivity: { value: s0.groundReflectivity },
      };

      const guideMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: FULLSCREEN_VERT,
        fragmentShader: GUIDE_FRAG,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          ...sharedUniforms,
          uResolution: { value: new THREE.Vector2(fullW, fullH) },
          uCamPos: { value: new THREE.Vector3() },
          uCamForward: { value: new THREE.Vector3() },
          uCamRight: { value: new THREE.Vector3() },
          uCamUp: { value: new THREE.Vector3() },
          uFovTan: { value: Math.tan(THREE.MathUtils.degToRad(s0.fov * 0.5)) },
        },
      });

      const ptMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: FULLSCREEN_VERT,
        fragmentShader: PATHTRACE_FRAG,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          ...sharedUniforms,
          uPrevAccum: { value: rtA.texture },
          uHdriMap: { value: fallbackHdri },
          uUseHdri: { value: 0 },
          uHdriIntensity: { value: s0.hdriIntensity },
          uHdriRotation: { value: THREE.MathUtils.degToRad(s0.hdriRotation) },
          uResolution: { value: new THREE.Vector2(fullW, fullH) },
          uCamPos: { value: new THREE.Vector3() },
          uCamForward: { value: new THREE.Vector3() },
          uCamRight: { value: new THREE.Vector3() },
          uCamUp: { value: new THREE.Vector3() },
          uFovTan: { value: Math.tan(THREE.MathUtils.degToRad(s0.fov * 0.5)) },
          uAperture: { value: s0.aperture },
          uFocusDist: { value: s0.focusDistance },
          uSunDir: { value: new THREE.Vector3(0.5, 0.75, 0.4).normalize() },
          uSunColor: { value: new THREE.Vector3(4, 3.8, 3.4) },
          uSunSoftness: { value: s0.sunSoftness },
          uSkyTop: { value: hexToRgbVec3(s0.skyTopColor) },
          uSkyHorizon: { value: hexToRgbVec3(s0.skyHorizonColor) },
          uSkyIntensity: { value: s0.skyIntensity },
          uEmissiveBoost: { value: s0.emissiveBoost },
          uBounces: { value: s0.bounces },
          uFogDensity: { value: s0.fogDensity },
          uSampleIndex: { value: 0 },
          uSeed: { value: Math.random() * 1000 },
        },
      });

      const dispMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: FULLSCREEN_VERT,
        fragmentShader: DISPLAY_FRAG,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uAccumTex: { value: rtA.texture },
          uGuideTex: { value: guideRT.texture },
          uExposure: { value: s0.exposure },
          uToneMap: { value: s0.toneMap === 'aces' ? 0 : s0.toneMap === 'reinhard' ? 1 : 2 },
          uDenoise: { value: s0.denoise ? 1 : 0 },
          uDenoiseStrength: { value: s0.denoiseStrength },
          uSamples: { value: 0 },
        },
      });

      const quadScene = new THREE.Scene();
      quadScene.add(new THREE.Mesh(quadGeo, ptMat));
      const guideScene = new THREE.Scene();
      guideScene.add(new THREE.Mesh(quadGeo, guideMat));
      const dispScene = new THREE.Scene();
      dispScene.add(new THREE.Mesh(quadGeo, dispMat));

      const forward = new THREE.Vector3();
      const right = new THREE.Vector3();
      const up = new THREE.Vector3();

      const resizeTargets = (scale: number) => {
        const st = stateRef.current;
        if (!st) return;
        const clamped = Math.max(0.4, Math.min(1.0, scale));
        if (Math.abs(clamped - st.curScale) < 0.01) return;
        st.curScale = clamped;
        const rw = Math.max(2, Math.floor(st.fullW * clamped));
        const rh = Math.max(2, Math.floor(st.fullH * clamped));
        st.rtA.setSize(rw, rh);
        st.rtB.setSize(rw, rh);
        st.guideRT.setSize(rw, rh);
        st.ptMat.uniforms.uResolution.value.set(rw, rh);
        st.guideMat.uniforms.uResolution.value.set(rw, rh);
      };

      const resetAccum = () => {
        const st = stateRef.current;
        if (!st) return;
        st.spp = 0;
        st.dirty = true;
        st.guideDirty = true;
        st.lastReportedSpp = -1;
      };

      const renderOnePass = (overrideSamples?: number) => {
        const st = stateRef.current;
        if (!st) return;
        const cfg = propsRef.current.settings;

        st.camera.getWorldDirection(forward);
        right.crossVectors(forward, st.camera.up).normalize();
        up.crossVectors(right, forward).normalize();

        const fovTan = Math.tan(THREE.MathUtils.degToRad(cfg.fov * 0.5));
        const az = THREE.MathUtils.degToRad(cfg.sunAzimuth);
        const el = THREE.MathUtils.degToRad(cfg.sunElevation);
        const sampleIdx = overrideSamples ?? st.spp;

        const g = st.guideMat.uniforms;
        g.uCamPos.value.copy(st.camera.position);
        g.uCamForward.value.copy(forward);
        g.uCamRight.value.copy(right);
        g.uCamUp.value.copy(up);
        g.uFovTan.value = fovTan;
        g.uGroundEnabled.value = cfg.groundEnabled ? 1 : 0;

        const u = st.ptMat.uniforms;
        u.uCamPos.value.copy(st.camera.position);
        u.uCamForward.value.copy(forward);
        u.uCamRight.value.copy(right);
        u.uCamUp.value.copy(up);
        u.uFovTan.value = fovTan;
        u.uAperture.value = st.interacting ? 0 : cfg.aperture;
        u.uFocusDist.value = cfg.focusDistance;
        u.uSunDir.value
          .set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az))
          .normalize();
        const sunWarm = THREE.MathUtils.clamp(1.0 - el / 1.4, 0, 1);
        u.uSunColor.value.set(
          cfg.sunIntensity * (1.0 + sunWarm * 0.25),
          cfg.sunIntensity * (0.98 - sunWarm * 0.14),
          cfg.sunIntensity * (0.94 - sunWarm * 0.36)
        );
        u.uSunSoftness.value = cfg.sunSoftness;
        u.uSkyTop.value.copy(hexToRgbVec3(cfg.skyTopColor));
        u.uSkyHorizon.value.copy(hexToRgbVec3(cfg.skyHorizonColor));
        u.uSkyIntensity.value = cfg.skyIntensity;
        u.uHdriIntensity.value = cfg.hdriIntensity;
        u.uHdriRotation.value = THREE.MathUtils.degToRad(cfg.hdriRotation);
        u.uEmissiveBoost.value = cfg.emissiveBoost;
        u.uBounces.value = st.interacting ? 1 : cfg.bounces;
        u.uGroundEnabled.value = cfg.groundEnabled ? 1 : 0;
        u.uGroundColor.value.copy(hexToRgbVec3(cfg.groundColor));
        u.uGroundRoughness.value = cfg.groundRoughness;
        u.uGroundReflectivity.value = cfg.groundReflectivity;
        u.uFogDensity.value = cfg.fogDensity;
        u.uSampleIndex.value = sampleIdx;

        if (st.guideDirty || sampleIdx === 0) {
          st.guideDirty = false;
          st.renderer.setRenderTarget(st.guideRT);
          st.renderer.render(st.guideScene, st.quadCam);
        }

        const srcRT = st.ping ? st.rtA : st.rtB;
        const dstRT = st.ping ? st.rtB : st.rtA;
        u.uPrevAccum.value = srcRT.texture;

        st.renderer.setRenderTarget(dstRT);
        st.renderer.render(st.quadScene, st.quadCam);

        st.dispMat.uniforms.uAccumTex.value = dstRT.texture;
        st.dispMat.uniforms.uGuideTex.value = st.guideRT.texture;
        st.dispMat.uniforms.uExposure.value = cfg.exposure;
        st.dispMat.uniforms.uToneMap.value =
          cfg.toneMap === 'aces' ? 0 : cfg.toneMap === 'reinhard' ? 1 : 2;
        st.dispMat.uniforms.uDenoise.value = cfg.denoise ? 1 : 0;
        st.dispMat.uniforms.uDenoiseStrength.value = cfg.denoiseStrength;
        st.dispMat.uniforms.uSamples.value = sampleIdx + 1;

        st.renderer.setRenderTarget(null);
        st.renderer.render(st.dispScene, st.quadCam);

        st.ping = !st.ping;
        st.spp = sampleIdx + 1;
      };

      stateRef.current = {
        renderer,
        camera,
        controls,
        volume,
        volumeTex,
        brickTex,
        matLutTex,
        hdriTex: null,
        fallbackHdri,
        rtA,
        rtB,
        guideRT,
        ptMat,
        guideMat,
        dispMat,
        quadScene,
        guideScene,
        dispScene,
        quadCam,
        fullW,
        fullH,
        curScale: 1.0,
        spp: 0,
        ping: true,
        dirty: true,
        guideDirty: true,
        lastReportedSpp: -1,
        interacting: false,
        exporting: false,
        resetAccum,
        resizeTargets,
        renderOnePass,
      };

      controls.addEventListener('start', () => {
        const st = stateRef.current;
        if (!st || st.exporting) return;
        st.interacting = true;
        st.resizeTargets(propsRef.current.settings.interactiveScale);
        resetAccum();
      });
      controls.addEventListener('change', () => {
        if (stateRef.current?.exporting) return;
        resetAccum();
      });
      controls.addEventListener('end', () => {
        const st = stateRef.current;
        if (!st || st.exporting) return;
        st.interacting = false;
        st.resizeTargets(1.0);
        resetAccum();
      });

      const onPointerDown = (e: PointerEvent) => {
        const st = stateRef.current;
        if (!st || !e.shiftKey) return;
        const rect = renderer.domElement.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        const aspect = rect.width / Math.max(1, rect.height);
        const f = new THREE.Vector3();
        st.camera.getWorldDirection(f);
        const r = new THREE.Vector3().crossVectors(f, st.camera.up).normalize();
        const u = new THREE.Vector3().crossVectors(r, f).normalize();
        const tanHalf = Math.tan(THREE.MathUtils.degToRad(propsRef.current.settings.fov * 0.5));
        const rd = f
          .clone()
          .addScaledVector(r, nx * aspect * tanHalf)
          .addScaledVector(u, ny * tanHalf)
          .normalize();
        const hitDist = raycastPackedVolume(
          st.volume,
          [st.camera.position.x, st.camera.position.y, st.camera.position.z],
          [rd.x, rd.y, rd.z]
        );
        if (hitDist !== null && Number.isFinite(hitDist)) {
          propsRef.current.onFocusDistancePick(Math.max(2, Math.min(220, Math.round(hitDist))));
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);

      const ro = new ResizeObserver((entries) => {
        const st = stateRef.current;
        const rect = entries[0]?.contentRect;
        if (!st || !rect || rect.width < 2 || rect.height < 2) return;
        const w = Math.floor(rect.width);
        const h = Math.floor(rect.height);
        const curPr = Math.min(window.devicePixelRatio || 1, 1.5);
        renderer.setPixelRatio(curPr);
        renderer.setSize(w, h, false);
        st.camera.aspect = w / h;
        st.camera.updateProjectionMatrix();
        st.fullW = Math.max(2, Math.floor(w * curPr));
        st.fullH = Math.max(2, Math.floor(h * curPr));
        const rw = Math.max(2, Math.floor(st.fullW * st.curScale));
        const rh = Math.max(2, Math.floor(st.fullH * st.curScale));
        st.rtA.setSize(rw, rh);
        st.rtB.setSize(rw, rh);
        st.guideRT.setSize(rw, rh);
        st.ptMat.uniforms.uResolution.value.set(rw, rh);
        st.guideMat.uniforms.uResolution.value.set(rw, rh);
        resetAccum();
      });
      ro.observe(container);

      let raf = 0;
      const tick = () => {
        const st = stateRef.current;
        if (!st) return;
        if (!st.exporting) {
          st.controls.update();
          const cfg = propsRef.current.settings;
          const maxSpp = st.interacting ? 1 : cfg.maxSamples;
          const canRender = (!propsRef.current.paused || st.spp === 0) && st.spp < maxSpp;
          if (canRender || st.dirty) {
            st.dirty = false;
            st.renderOnePass();
            if (st.spp === 1 || st.spp === maxSpp || st.spp - st.lastReportedSpp >= 4) {
              st.lastReportedSpp = st.spp;
              propsRef.current.onSamplesChange(st.spp);
            }
          }
        }
        raf = requestAnimationFrame(tick);
      };

      setReady(true);
      raf = requestAnimationFrame(tick);

      return () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        controls.dispose();
        volumeTex.dispose();
        brickTex.dispose();
        matLutTex.dispose();
        stateRef.current?.hdriTex?.dispose();
        fallbackHdri.dispose();
        rtA.dispose();
        rtB.dispose();
        guideRT.dispose();
        ptMat.dispose();
        guideMat.dispose();
        dispMat.dispose();
        quadGeo.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        stateRef.current = null;
      };
    }, []);

    useEffect(() => {
      stateRef.current?.resetAccum();
    }, [
      props.settings.bounces,
      props.settings.sunAzimuth,
      props.settings.sunElevation,
      props.settings.sunSoftness,
      props.settings.sunIntensity,
      props.settings.skyTopColor,
      props.settings.skyHorizonColor,
      props.settings.skyIntensity,
      props.settings.hdriRotation,
      props.settings.hdriIntensity,
      props.settings.emissiveBoost,
      props.settings.fov,
      props.settings.aperture,
      props.settings.focusDistance,
      props.settings.groundEnabled,
      props.settings.groundColor,
      props.settings.groundRoughness,
      props.settings.groundReflectivity,
      props.settings.fogDensity,
    ]);

    // Update display-only settings (tone map, exposure, denoiser) live without resetting samples
    useEffect(() => {
      const st = stateRef.current;
      if (!st) return;
      st.dispMat.uniforms.uExposure.value = props.settings.exposure;
      st.dispMat.uniforms.uToneMap.value =
        props.settings.toneMap === 'aces' ? 0 : props.settings.toneMap === 'reinhard' ? 1 : 2;
      st.dispMat.uniforms.uDenoise.value = props.settings.denoise ? 1 : 0;
      st.dispMat.uniforms.uDenoiseStrength.value = props.settings.denoiseStrength;
      st.dispMat.uniforms.uSamples.value = st.spp;
      st.renderer.setRenderTarget(null);
      st.renderer.render(st.dispScene, st.quadCam);
    }, [
      props.settings.exposure,
      props.settings.toneMap,
      props.settings.denoise,
      props.settings.denoiseStrength,
    ]);

    return (
      <div className="relative w-full h-full bg-[#0b0d12] overflow-hidden select-none">
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
        {!ready && (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-[var(--vxl-text-muted)]">
            Building 3D voxel volume for path tracing…
          </div>
        )}
      </div>
    );
  }
);
