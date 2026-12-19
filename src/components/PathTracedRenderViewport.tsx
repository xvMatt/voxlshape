import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Vec3, VoxelMaterial, VoxelShape } from '../types/voxel';
import {
  PackedVoxelVolume,
  packSceneToVoxelVolume,
  raycastPackedVolume,
} from '../engine/voxelVolumePacker';
import { PathTracerSettings } from './RenderInspectorPanel';

export interface PathTracedRenderHandle {
  savePng: () => string | null;
  resetSamples: () => void;
  getCameraState: () => { position: Vec3; target: Vec3 } | null;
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

const PATHTRACE_FRAG = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;

in vec2 vUv;
out vec4 fragColor;

uniform sampler3D uVolume;
uniform sampler2D uMatLut;
uniform sampler2D uPrevAccum;

uniform vec2 uResolution;
uniform vec3 uVolOrigin;
uniform ivec3 uVolDims;
uniform float uCellSize;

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

uniform int uGroundEnabled;
uniform float uGroundY;
uniform vec3 uGroundColor;
uniform float uGroundRoughness;
uniform float uGroundReflectivity;
uniform float uFogDensity;

uniform int uSampleIndex;
uniform float uSeed;

// Fast 32-bit PCG hash RNG (zero float-precision loss, zero correlation)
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

vec3 srgbToLinear(vec3 c) {
  c = max(c, vec3(0.0));
  vec3 lo = c / 12.92;
  vec3 hi = pow(max((c + 0.055) / 1.055, vec3(0.0001)), vec3(2.4));
  return mix(lo, hi, step(vec3(0.04045), c));
}

vec3 sampleSky(vec3 dir, bool includeSunDisk) {
  float horizonGlow = pow(max(1.0 - clamp(abs(dir.y), 0.0, 1.0), 1e-5), 4.0);
  vec3 grad = mix(uSkyHorizon, uSkyTop, pow(max(clamp(dir.y, 0.0, 1.0), 1e-5), 0.55));
  if (dir.y < 0.0) {
    grad = mix(uSkyHorizon * 0.55, uSkyHorizon * 0.22, clamp(-dir.y * 2.0, 0.0, 1.0));
  }
  vec3 col = grad * uSkyIntensity + uSunColor * horizonGlow * 0.04 * uSkyIntensity;
  // Only include the sharp sun disk on camera / sharp mirror-glass rays so we never double-count NEE direct sun
  if (includeSunDisk) {
    float sd = max(0.0, dot(dir, uSunDir));
    float sunDisk = smoothstep(1.0 - max(0.0005, uSunSoftness * 0.045), 1.0, sd);
    col += uSunColor * sunDisk * 2.5;
  }
  return col;
}

void buildOrthonormalBasis(vec3 n, out vec3 t, out vec3 b) {
  vec3 up = abs(n.y) < 0.999 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  t = normalize(cross(up, n));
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
  return normalize(t * localDir.x + b * localDir.y + n * localDir.z);
}

vec3 sampleCone(vec3 dir, float radius) {
  vec3 t, b;
  buildOrthonormalBasis(dir, t, b);
  float r = radius * sqrt(rand());
  float a = 6.28318530718 * rand();
  return normalize(dir + (t * cos(a) + b * sin(a)) * r);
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
};

vec4 fetchVoxel(ivec3 c) {
  if (c.x < 0 || c.y < 0 || c.z < 0 || c.x >= uVolDims.x || c.y >= uVolDims.y || c.z >= uVolDims.z) {
    return vec4(0.0);
  }
  return texelFetch(uVolume, c, 0);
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

  // Test infinite ground plane first
  if (uGroundEnabled == 1 && !insideGlass && rd.y < -1e-5) {
    float tg = (uGroundY - ro.y) / rd.y;
    if (tg > 0.001 && tg < info.t) {
      info.hit = true;
      info.isGround = true;
      info.t = tg;
      info.normal = vec3(0.0, 1.0, 0.0);
      info.albedo = srgbToLinear(uGroundColor);
      info.roughness = uGroundRoughness;
      info.metalness = 0.0;
      info.clearcoat = uGroundReflectivity;
      info.opacity = 1.0;
      info.emission = 0.0;
      info.ior = 1.45;
    }
  }

  // Convert ray to volume grid space
  vec3 gRo = (ro - uVolOrigin) / uCellSize;
  vec3 gRd = rd;
  vec3 safeRd = vec3(
    abs(gRd.x) > 1e-6 ? gRd.x : (gRd.x >= 0.0 ? 1e-6 : -1e-6),
    abs(gRd.y) > 1e-6 ? gRd.y : (gRd.y >= 0.0 ? 1e-6 : -1e-6),
    abs(gRd.z) > 1e-6 ? gRd.z : (gRd.z >= 0.0 ? 1e-6 : -1e-6)
  );
  vec3 safeInv = 1.0 / safeRd;
  vec3 fDims = vec3(uVolDims);

  vec3 t0 = (vec3(0.0) - gRo) * safeInv;
  vec3 t1 = (fDims - gRo) * safeInv;
  vec3 tMinV = min(t0, t1);
  vec3 tMaxV = max(t0, t1);
  float tEnter = max(0.0, max(tMinV.x, max(tMinV.y, tMinV.z)));
  float tExit = min(tMaxV.x, min(tMaxV.y, tMaxV.z));

  if (tEnter <= tExit && tExit > 0.0) {
    float startT = tEnter + 0.0005;
    vec3 p = gRo + gRd * startT;
    ivec3 cell = clamp(ivec3(floor(p)), ivec3(0), uVolDims - ivec3(1));

    ivec3 stepDir = ivec3(sign(gRd));
    if (stepDir.x == 0) stepDir.x = 1;
    if (stepDir.y == 0) stepDir.y = 1;
    if (stepDir.z == 0) stepDir.z = 1;

    vec3 nextBound = vec3(cell) + vec3(
      gRd.x >= 0.0 ? 1.0 : 0.0,
      gRd.y >= 0.0 ? 1.0 : 0.0,
      gRd.z >= 0.0 ? 1.0 : 0.0
    );
    vec3 tMax = (nextBound - p) * safeInv;
    vec3 tDelta = abs(safeInv);

    // Initial face normal if starting outside AABB
    vec3 lastNormal = vec3(0.0);
    if (tEnter > 0.0) {
      if (tMinV.x >= tMinV.y && tMinV.x >= tMinV.z) lastNormal = vec3(-float(stepDir.x), 0.0, 0.0);
      else if (tMinV.y >= tMinV.z) lastNormal = vec3(0.0, -float(stepDir.y), 0.0);
      else lastNormal = vec3(0.0, 0.0, -float(stepDir.z));
    }

    int maxSteps = uVolDims.x + uVolDims.y + uVolDims.z + 12;
    float curT = startT;

    for (int i = 0; i < 420; i++) {
      if (i >= maxSteps) break;
      if (curT * uCellSize > info.t) break;
      if (cell.x < 0 || cell.y < 0 || cell.z < 0 || cell.x >= uVolDims.x || cell.y >= uVolDims.y || cell.z >= uVolDims.z) {
        break;
      }

      vec4 vox = texelFetch(uVolume, cell, 0);
      int slot = int(floor(vox.a * 255.0 + 0.5));
      bool hitSolid = slot > 0 && (insideGlass ? (slot != ignoreMatSlot) : true);
      if (insideGlass && slot == 0) {
        // Exited glass block into air!
        info.hit = true;
        info.isGround = false;
        info.t = curT * uCellSize;
        info.normal = lastNormal;
        info.matSlot = 0;
        info.opacity = 1.0;
        break;
      }

      if (hitSolid) {
        vec4 m0 = texelFetch(uMatLut, ivec2(slot, 0), 0);
        vec4 m1 = texelFetch(uMatLut, ivec2(slot, 1), 0);
        info.hit = true;
        info.isGround = false;
        info.t = curT * uCellSize;
        info.normal = length(lastNormal) > 0.1 ? lastNormal : -sign(gRd);
        info.albedo = srgbToLinear(vox.rgb);
        info.roughness = max(0.02, m0.r);
        info.metalness = m0.g;
        info.opacity = m0.b;
        info.emission = m0.a * 4.0;
        info.clearcoat = m1.r;
        info.ior = 1.0 + m1.g * 1.5;
        info.matSlot = slot;
        break;
      }

      if (tMax.x < tMax.y) {
        if (tMax.x < tMax.z) {
          curT = startT + tMax.x;
          tMax.x += tDelta.x;
          cell.x += stepDir.x;
          lastNormal = vec3(-float(stepDir.x), 0.0, 0.0);
        } else {
          curT = startT + tMax.z;
          tMax.z += tDelta.z;
          cell.z += stepDir.z;
          lastNormal = vec3(0.0, 0.0, -float(stepDir.z));
        }
      } else {
        if (tMax.y < tMax.z) {
          curT = startT + tMax.y;
          tMax.y += tDelta.y;
          cell.y += stepDir.y;
          lastNormal = vec3(0.0, -float(stepDir.y), 0.0);
        } else {
          curT = startT + tMax.z;
          tMax.z += tDelta.z;
          cell.z += stepDir.z;
          lastNormal = vec3(0.0, 0.0, -float(stepDir.z));
        }
      }
    }
  }

  return info;
}

bool traceShadow(vec3 ro, vec3 rd) {
  HitInfo sh = traceScene(ro, rd, 0, false);
  if (!sh.hit) return false;
  // Semi-transparent glass casts lighter/no hard shadow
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

  // Sub-pixel jitter for crisp anti-aliasing
  vec2 jitter = vec2(rand() - 0.5, rand() - 0.5);
  vec2 ndc = ((gl_FragCoord.xy + jitter) / uResolution) * 2.0 - 1.0;
  float aspect = uResolution.x / max(1.0, uResolution.y);

  vec3 rd = normalize(uCamForward + uCamRight * (ndc.x * aspect * uFovTan) + uCamUp * (ndc.y * uFovTan));
  vec3 ro = uCamPos;

  // Thin-lens Depth of Field
  if (uAperture > 0.001) {
    vec3 focusPt = ro + rd * uFocusDist;
    float a = rand() * 6.28318530718;
    float r = sqrt(rand()) * uAperture;
    vec3 lensOffset = (uCamRight * cos(a) + uCamUp * sin(a)) * r;
    ro += lensOffset;
    rd = normalize(focusPt - ro);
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
      radiance += throughput * sampleSky(rd, allowSunDisk);
      break;
    }

    vec3 hitPos = ro + rd * hit.t;

    // Atmospheric distance fog
    if (uFogDensity > 0.0 && bounce == 0) {
      float fogF = 1.0 - exp(-hit.t * uFogDensity);
      radiance += throughput * sampleSky(rd, false) * fogF * 0.55;
      throughput *= (1.0 - fogF * 0.55);
    }

    // Handle exiting glass block into air
    if (insideGlass && hit.matSlot == 0) {
      vec3 n = hit.normal;
      float cosI = clamp(dot(-rd, n), 0.0, 1.0);
      float F = schlickFresnel(cosI, 1.5);
      vec3 refr = refract(rd, n, 1.5);
      if (length(refr) < 0.001 || rand() < F) {
        rd = reflect(rd, n);
        ro = hitPos + n * 0.008;
      } else {
        rd = normalize(refr);
        ro = hitPos - n * 0.008;
        insideGlass = false;
        currentGlassSlot = 0;
      }
      allowSunDisk = true;
      continue;
    }

    // Emissive contribution (area lights illuminate nearby voxels via GI!)
    if (hit.emission > 0.02) {
      float emitScale = bounce == 0 ? uEmissiveBoost : min(uEmissiveBoost, 2.5);
      radiance += throughput * hit.albedo * hit.emission * emitScale;
    }

    // Physical Glass / Dielectric refraction + Beer-Lambert tint
    if (!hit.isGround && hit.opacity < 0.92 && hit.metalness < 0.3) {
      vec3 n = dot(rd, hit.normal) < 0.0 ? hit.normal : -hit.normal;
      float cosI = clamp(dot(-rd, n), 0.0, 1.0);
      float eta = 1.0 / hit.ior;
      float F = schlickFresnel(cosI, hit.ior);
      vec3 refr = refract(rd, n, eta);

      // Direct specular sun highlight on glass
      vec3 sunDirJ = sampleCone(uSunDir, uSunSoftness);
      if (dot(n, sunDirJ) > 0.0 && !traceShadow(hitPos + n * 0.015, sunDirJ)) {
        vec3 h = normalize(sunDirJ - rd);
        float spec = pow(max(1e-5, dot(n, h)), mix(256.0, 12.0, hit.roughness));
        radiance += throughput * uSunColor * spec * 1.4;
      }

      if (length(refr) < 0.001 || rand() < F) {
        rd = sampleCone(reflect(rd, n), hit.roughness * 0.25);
        ro = hitPos + n * 0.015;
      } else {
        rd = sampleCone(normalize(refr), hit.roughness * 0.18);
        ro = hitPos - n * 0.015;
        throughput *= mix(vec3(1.0), hit.albedo, 0.35 + (1.0 - hit.opacity) * 0.2);
        insideGlass = true;
        currentGlassSlot = hit.matSlot;
      }
      allowSunDisk = hit.roughness < 0.08;
      continue;
    }

    vec3 n = hit.normal;
    float specProb = clamp(mix(0.04, 1.0, hit.metalness) + hit.clearcoat * 0.35, 0.0, 1.0);
    float cosTheta = clamp(dot(-rd, n), 0.0, 1.0);
    float fresnel = schlickFresnel(cosTheta, mix(hit.ior, 2.5, hit.metalness));

    // Direct soft area-sun light (Next-Event Estimation for fast noise-free shadows!)
    vec3 sunSampleDir = sampleCone(uSunDir, uSunSoftness);
    float nDotL = max(0.0, dot(n, sunSampleDir));
    if (nDotL > 0.0 && max(uSunColor.r, max(uSunColor.g, uSunColor.b)) > 0.01) {
      if (!traceShadow(hitPos + n * 0.018, sunSampleDir)) {
        vec3 diffuseCol = hit.albedo * (1.0 - hit.metalness * 0.9);
        vec3 h = normalize(sunSampleDir - rd);
        float shininess = mix(220.0, 6.0, hit.roughness * hit.roughness);
        float specTerm = pow(max(1e-5, dot(n, h)), shininess) * (specProb + 0.15) * 0.45;
        vec3 specTint = mix(vec3(1.0), hit.albedo, hit.metalness);
        radiance += throughput * uSunColor * (diffuseCol * 0.3183 + specTint * specTerm) * nDotL;
      }
    }

    // Energy-conserving unbiased importance sampling for next bounce (eliminates shadow fireflies!)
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
        // Sharp mirrors can still reflect the sun disk crisply; rough surfaces already sampled it via NEE
        allowSunDisk = coneR < 0.05;
      }
    } else {
      float pDiff = max(1.0 - pSpec, 0.05);
      rd = sampleCosineHemisphere(n);
      throughput *= hit.albedo * (1.0 - hit.metalness) * (1.0 - F) / pDiff;
      allowSunDisk = false;
    }
    ro = hitPos + n * 0.018;

    // Russian roulette after bounce 2
    if (bounce >= 2) {
      float p = clamp(max(throughput.r, max(throughput.g, throughput.b)), 0.12, 0.95);
      if (rand() > p) break;
      throughput /= p;
    }
  }

  // Clamp rare indirect fireflies softly to keep progressive convergence silky smooth
  float luma = dot(radiance, vec3(0.2126, 0.7152, 0.0722));
  if (luma > 10.0) radiance *= 10.0 / luma;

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

const DISPLAY_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uAccumTex;
uniform float uExposure;
uniform int uToneMap; // 0=ACES, 1=Reinhard, 2=Linear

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
  ivec2 px = clamp(ivec2(gl_FragCoord.xy), ivec2(0), textureSize(uAccumTex, 0) - ivec2(1));
  vec3 col = texelFetch(uAccumTex, px, 0).rgb;
  if (any(isnan(col)) || any(isinf(col))) col = vec3(0.0);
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
      matLutTex: THREE.DataTexture;
      rtA: THREE.WebGLRenderTarget;
      rtB: THREE.WebGLRenderTarget;
      ptMat: THREE.ShaderMaterial;
      dispMat: THREE.ShaderMaterial;
      quadScene: THREE.Scene;
      dispScene: THREE.Scene;
      quadCam: THREE.OrthographicCamera;
      spp: number;
      ping: boolean;
      dirty: boolean;
      lastReportedSpp: number;
      interacting: boolean;
      resetAccum: () => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      savePng() {
        const st = stateRef.current;
        if (!st) return null;
        st.renderer.setRenderTarget(null);
        st.dispMat.uniforms.uAccumTex.value = st.ping ? st.rtB.texture : st.rtA.texture;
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
    }));

    // Initialize WebGL2 progressive path tracer once on mount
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

      const rw = Math.max(2, Math.floor(initW * pr));
      const rh = Math.max(2, Math.floor(initH * pr));
      const rtOpts: THREE.RenderTargetOptions = {
        type: rtType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
        stencilBuffer: false,
      };
      const rtA = new THREE.WebGLRenderTarget(rw, rh, rtOpts);
      const rtB = new THREE.WebGLRenderTarget(rw, rh, rtOpts);

      // Pack initial scene into RGBA8 3D volume texture + 256x2 material LUT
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
      volumeTex.unpackAlignment = 1;
      volumeTex.needsUpdate = true;

      const matLutTex = new THREE.DataTexture(volume.materialLut, 256, 2, THREE.RGBAFormat);
      matLutTex.minFilter = THREE.NearestFilter;
      matLutTex.magFilter = THREE.NearestFilter;
      matLutTex.unpackAlignment = 1;
      matLutTex.needsUpdate = true;

      // Synced interactive camera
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
          volume.origin[0] + (volume.dims[0] * volume.cellSize) * 0.5,
          volume.origin[1] + (volume.dims[1] * volume.cellSize) * 0.35,
          volume.origin[2] + (volume.dims[2] * volume.cellSize) * 0.5
        );
      }
      controls.update();

      const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const quadGeo = new THREE.PlaneGeometry(2, 2);

      const s0 = propsRef.current.settings;
      const ptMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: FULLSCREEN_VERT,
        fragmentShader: PATHTRACE_FRAG,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uVolume: { value: volumeTex },
          uMatLut: { value: matLutTex },
          uPrevAccum: { value: rtA.texture },
          uResolution: { value: new THREE.Vector2(rw, rh) },
          uVolOrigin: { value: new THREE.Vector3(...volume.origin) },
          uVolDims: { value: new THREE.Vector3(...volume.dims) },
          uCellSize: { value: volume.cellSize },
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
          uGroundEnabled: { value: s0.groundEnabled ? 1 : 0 },
          uGroundY: { value: Math.min(0, volume.origin[1]) },
          uGroundColor: { value: hexToRgbVec3(s0.groundColor) },
          uGroundRoughness: { value: s0.groundRoughness },
          uGroundReflectivity: { value: s0.groundReflectivity },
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
          uExposure: { value: s0.exposure },
          uToneMap: { value: s0.toneMap === 'aces' ? 0 : s0.toneMap === 'reinhard' ? 1 : 2 },
        },
      });

      const quadScene = new THREE.Scene();
      quadScene.add(new THREE.Mesh(quadGeo, ptMat));
      const dispScene = new THREE.Scene();
      dispScene.add(new THREE.Mesh(quadGeo, dispMat));

      const resetAccum = () => {
        const st = stateRef.current;
        if (!st) return;
        st.spp = 0;
        st.dirty = true;
        st.lastReportedSpp = -1;
      };

      stateRef.current = {
        renderer,
        camera,
        controls,
        volume,
        volumeTex,
        matLutTex,
        rtA,
        rtB,
        ptMat,
        dispMat,
        quadScene,
        dispScene,
        quadCam,
        spp: 0,
        ping: true,
        dirty: true,
        lastReportedSpp: -1,
        interacting: false,
        resetAccum,
      };

      controls.addEventListener('start', () => {
        if (stateRef.current) {
          stateRef.current.interacting = true;
          resetAccum();
        }
      });
      controls.addEventListener('change', () => {
        resetAccum();
      });
      controls.addEventListener('end', () => {
        if (stateRef.current) {
          stateRef.current.interacting = false;
          resetAccum();
        }
      });

      // Shift+Click anywhere in Render view to autofocus Depth of Field!
      const onPointerDown = (e: PointerEvent) => {
        const st = stateRef.current;
        if (!st || !e.shiftKey) return;
        const rect = renderer.domElement.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        const aspect = rect.width / Math.max(1, rect.height);
        const forward = new THREE.Vector3();
        st.camera.getWorldDirection(forward);
        const right = new THREE.Vector3().crossVectors(forward, st.camera.up).normalize();
        const up = new THREE.Vector3().crossVectors(right, forward).normalize();
        const tanHalf = Math.tan(THREE.MathUtils.degToRad(propsRef.current.settings.fov * 0.5));
        const rd = forward
          .clone()
          .addScaledVector(right, nx * aspect * tanHalf)
          .addScaledVector(up, ny * tanHalf)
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

      // Resize observer keeps progressive render targets crisp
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
        const nrw = Math.max(2, Math.floor(w * curPr));
        const nrh = Math.max(2, Math.floor(h * curPr));
        st.rtA.setSize(nrw, nrh);
        st.rtB.setSize(nrw, nrh);
        st.ptMat.uniforms.uResolution.value.set(nrw, nrh);
        resetAccum();
      });
      ro.observe(container);

      // Progressive accumulation loop (zero wasted GPU when converged or paused!)
      let raf = 0;
      const forward = new THREE.Vector3();
      const right = new THREE.Vector3();
      const up = new THREE.Vector3();

      const tick = () => {
        const st = stateRef.current;
        if (!st) return;
        st.controls.update();

        const cfg = propsRef.current.settings;
        const maxSpp = st.interacting ? 1 : cfg.maxSamples;
        const canRender = (!propsRef.current.paused || st.spp === 0) && st.spp < maxSpp;

        if (canRender || st.dirty) {
          st.dirty = false;

          // Update camera basis uniforms
          st.camera.getWorldDirection(forward);
          right.crossVectors(forward, st.camera.up).normalize();
          up.crossVectors(right, forward).normalize();

          const az = THREE.MathUtils.degToRad(cfg.sunAzimuth);
          const el = THREE.MathUtils.degToRad(cfg.sunElevation);
          const u = st.ptMat.uniforms;
          u.uCamPos.value.copy(st.camera.position);
          u.uCamForward.value.copy(forward);
          u.uCamRight.value.copy(right);
          u.uCamUp.value.copy(up);
          u.uFovTan.value = Math.tan(THREE.MathUtils.degToRad(cfg.fov * 0.5));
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
          u.uEmissiveBoost.value = cfg.emissiveBoost;
          u.uBounces.value = st.interacting ? 1 : cfg.bounces;
          u.uGroundEnabled.value = cfg.groundEnabled ? 1 : 0;
          u.uGroundColor.value.copy(hexToRgbVec3(cfg.groundColor));
          u.uGroundRoughness.value = cfg.groundRoughness;
          u.uGroundReflectivity.value = cfg.groundReflectivity;
          u.uFogDensity.value = cfg.fogDensity;
          u.uSampleIndex.value = st.spp;

          const srcRT = st.ping ? st.rtA : st.rtB;
          const dstRT = st.ping ? st.rtB : st.rtA;
          u.uPrevAccum.value = srcRT.texture;

          st.renderer.setRenderTarget(dstRT);
          st.renderer.render(st.quadScene, st.quadCam);

          st.dispMat.uniforms.uAccumTex.value = dstRT.texture;
          st.dispMat.uniforms.uExposure.value = cfg.exposure;
          st.dispMat.uniforms.uToneMap.value =
            cfg.toneMap === 'aces' ? 0 : cfg.toneMap === 'reinhard' ? 1 : 2;
          st.renderer.setRenderTarget(null);
          st.renderer.render(st.dispScene, st.quadCam);

          st.ping = !st.ping;
          st.spp += 1;

          // Throttle UI SPP counter updates to avoid re-render overhead
          if (st.spp === 1 || st.spp === maxSpp || st.spp - st.lastReportedSpp >= 4) {
            st.lastReportedSpp = st.spp;
            propsRef.current.onSamplesChange(st.spp);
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
        matLutTex.dispose();
        rtA.dispose();
        rtB.dispose();
        ptMat.dispose();
        dispMat.dispose();
        quadGeo.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        stateRef.current = null;
      };
    }, []);

    // Reset progressive accumulation whenever any path-tracer setting changes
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

    // Update tone map / exposure live without resetting accumulation!
    useEffect(() => {
      const st = stateRef.current;
      if (!st) return;
      st.dispMat.uniforms.uExposure.value = props.settings.exposure;
      st.dispMat.uniforms.uToneMap.value =
        props.settings.toneMap === 'aces' ? 0 : props.settings.toneMap === 'reinhard' ? 1 : 2;
      st.renderer.setRenderTarget(null);
      st.renderer.render(st.dispScene, st.quadCam);
    }, [props.settings.exposure, props.settings.toneMap]);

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
