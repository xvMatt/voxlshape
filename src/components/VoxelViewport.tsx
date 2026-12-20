import React, { useEffect, useImperativeHandle, useRef, forwardRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  BrushSettings,
  LightingPreset,
  MaterialFinish,
  MeasurePoints,
  ReferenceBlueprint,
  RenderStudioSettings,
  ShapeGeneratorParams,
  SliceSettings,
  StampAsset,
  ToolMode,
  TransformMode,
  Vec3,
  ViewportSettings,
  VoxelMaterial,
  VoxelMaterialOverrides,
  VoxelShape,
  VoxelSubSelection,
} from '../types/voxel';
import { ChunkedVoxelMesh, createVoxelMicroBevelTexture, MaterialSlotResolver } from '../engine/voxelMesher';
import { buildProceduralEnvTexture } from '../engine/renderEnv';
import { EvaluatedPose } from '../engine/animationEngine';
import {
  getBaseMaterialForFinish,
  isEmissiveMaterial,
  isTransparentMaterial,
  materialKey,
  resolveVoxelMaterial,
} from '../engine/voxelMaterials';
import {
  extrudeFaceVoxels,
  floodFillVoxels,
  getBrushOffsets,
  getModelWorldBounds,
  getShapeBounds,
  getSymmetricCoords,
  parseVoxelKey,
  rotateVoxelsByQuaternion,
  VoxelBounds,
  voxelKey,
} from '../engine/voxelMath';
import {
  generateCylinderDragVoxels,
  generateLineVoxels,
  generateSphereDragVoxels,
  selectVoxelsByColor,
  stampVoxelsAtSurface,
} from '../engine/sculptGeometry';
import { computeSmartScaledVoxels, VoxelScaleMode } from '../engine/voxelScale';
import { shadeColorPainterly } from '../engine/paletteGenerator';
import { resolveBrushColorPool } from '../engine/shapePainter';

export type CameraPreset = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'diorama';

export interface VoxelViewportHandle {
  setCameraPreset: (preset: CameraPreset) => void;
  frameBounds: (onlySelected?: boolean) => void;
  captureScreenshot: (transparent?: boolean) => string | null;
  recordTurntableVideo: (durationMs?: number) => Promise<Blob | null>;
  getCameraState: () => { position: Vec3; target: Vec3; ortho: boolean } | null;
  setCameraState: (pos: Vec3, target: Vec3) => void;
  captureHighRes: (scale?: 2 | 4) => string | null;
  captureSoftGiPhoto: (samples?: number) => Promise<string | null>;
  captureSpriteSheet: (dirs?: 4 | 8, ortho?: boolean) => string | null;
  applyAnimationPose: (pose: EvaluatedPose | null, shapes: VoxelShape[]) => void;
}

interface VoxelViewportProps {
  shapes: VoxelShape[];
  selectedShapeIds: string[];
  activeTool: ToolMode;
  transformMode: TransformMode;
  scaleMode: VoxelScaleMode;
  activeColor: string;
  paletteHexes: string[];
  modelMaterials?: VoxelMaterial[];
  brush: BrushSettings;
  viewportSettings: ViewportSettings;
  slice?: SliceSettings;
  blueprints?: ReferenceBlueprint[];
  renderStudio?: RenderStudioSettings;
  activeStamp?: StampAsset | null;
  subSelection?: VoxelSubSelection | null;
  magicWandMode?: 'connected' | 'all_matching';
  magicWandTolerance?: number;
  measurePoints?: MeasurePoints;
  themeViewport?: {
    override: boolean;
    bg: string;
    gridMajor: string;
    gridMinor: string;
  };
  mobileMode?: boolean;
  touchOrbitLock?: boolean;
  onSelectShape: (id: string | null, additive?: boolean) => void;
  onBoxSelectShapes?: (ids: string[]) => void;
  onTransformPreview: (id: string, pos: Vec3, rot: Vec3, scale: Vec3) => void;
  onTransformCommit: (id: string, pos: Vec3, rot: Vec3, scale: Vec3) => void;
  onTransformShapesPreview?: (updates: Array<{ id: string; pos: Vec3 }>) => void;
  onTransformShapesCommit?: (updates: Array<{ id: string; pos: Vec3 }>) => void;
  onUpdateShapeVoxels: (
    id: string,
    nextVoxels: Record<string, string>,
    commitUndo?: boolean,
    meta?: {
      generator?: ShapeGeneratorParams | null;
      generatorPainted?: boolean;
      nextVoxelMaterials?: Record<string, string>;
      delta?: VoxelStrokeDelta;
    }
  ) => void;
  onBatchUpdateShapeVoxels?: (
    updates: Array<{
      id: string;
      nextVoxels: Record<string, string>;
      meta?: {
        position?: Vec3;
        generator?: ShapeGeneratorParams | null;
        generatorPainted?: boolean;
        nextVoxelMaterials?: Record<string, string>;
        delta?: VoxelStrokeDelta;
      };
    }>
  ) => void;
  onSubSelect?: (sel: VoxelSubSelection | null) => void;
  onMeasurePoint?: (coord: Vec3, shapeName?: string) => void;
  onPickColor: (hex: string) => void;
  onPickMaterial?: (materialId: string | null) => void;
  onHoverCoordChange?: (info: { shapeName: string; coord: Vec3 } | null) => void;
}

export interface VoxelStrokeDelta {
  shapeId: string;
  prevVoxels: Record<string, string | null>;
  nextVoxels: Record<string, string | null>;
  prevMaterials?: Record<string, string | null>;
  nextMaterials?: Record<string, string | null>;
  prevGenerator?: ShapeGeneratorParams | null;
  nextGenerator?: ShapeGeneratorParams | null;
  prevGeneratorPainted?: boolean;
  nextGeneratorPainted?: boolean;
}

interface ShapeVisualEntry {
  group: THREE.Group;
  chunked: ChunkedVoxelMesh;
  material: THREE.MeshPhysicalMaterial;
  edgeMaterial: THREE.LineBasicMaterial;
  selectionBox: THREE.LineSegments;
  voxelsRef: Record<string, string>;
  voxelMaterialsRef: Record<string, string> | undefined;
  /** Set when live incremental stroke already synced GPU chunks for this exact voxelsRef */
  preSyncedVoxelsRef: Record<string, string> | null;
  preSyncedMaterialsRef: Record<string, string> | null | undefined;
  pivotKey: string;
  aoEnabled: boolean;
  showEdges: boolean;
  finish: MaterialFinish;
  overridesKey: string;
  materialsRef: VoxelMaterial[] | undefined;
}

function overridesKeyOf(ov?: VoxelMaterialOverrides): string {
  if (!ov) return '';
  return `${ov.roughness ?? ''}|${ov.metalness ?? ''}|${ov.opacity ?? ''}|${ov.emissionStrength ?? ''}|${ov.clearcoat ?? ''}|${ov.ior ?? ''}|${ov.bumpStrength ?? ''}`;
}

function applyVoxelMaterialToThree(
  mat: THREE.MeshPhysicalMaterial,
  spec: VoxelMaterial,
  clipPlane: THREE.Plane | null
): void {
  const transparent = isTransparentMaterial(spec);
  const emissive = isEmissiveMaterial(spec);
  const emissionStrength = emissive ? Math.max(0.1, spec.emissionStrength || 1.2) : 0;

  mat.roughness = spec.roughness;
  mat.metalness = spec.metalness;
  mat.transparent = transparent;
  mat.opacity = transparent ? Math.min(0.96, spec.opacity) : 1.0;
  mat.depthWrite = !transparent;
  mat.clearcoat = spec.clearcoat ?? 0;
  mat.clearcoatRoughness = Math.max(0.03, spec.roughness * 0.45);
  mat.ior = spec.ior ?? 1.5;
  mat.bumpScale = 0.04 * (spec.bumpStrength ?? 0.7);
  mat.emissive.setHex(0x000000);
  mat.emissiveIntensity = emissive ? 1.0 : 0.0;

  if (emissive) {
    const q = Math.round(emissionStrength * 100);
    mat.customProgramCacheKey = () => `voxlshape_emissive_v2_${q}`;
    const factor = (emissionStrength * 0.65).toFixed(3);
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
#if defined( USE_COLOR_ALPHA )
  totalEmissiveRadiance += vColor.rgb * ${factor};
#elif defined( USE_COLOR )
  totalEmissiveRadiance += vColor.rgb * ${factor};
#endif`
      );
    };
  } else {
    mat.customProgramCacheKey = () => 'voxlshape_std_v2';
    mat.onBeforeCompile = () => {};
  }
  mat.clippingPlanes = clipPlane ? [clipPlane] : [];
  mat.side = clipPlane ? THREE.DoubleSide : THREE.FrontSide;
  mat.needsUpdate = true;
}

function applyFinishToMaterial(
  mat: THREE.MeshPhysicalMaterial,
  finish: MaterialFinish,
  clipPlane: THREE.Plane | null,
  overrides?: VoxelMaterialOverrides
): void {
  const spec = getBaseMaterialForFinish(finish, overrides);
  applyVoxelMaterialToThree(mat, spec, clipPlane);
}

const LIGHTING_CONFIGS: Record<
  LightingPreset,
  {
    bg: number;
    fog: number;
    keyColor: number;
    keyInt: number;
    hemiSky: number;
    hemiGround: number;
    hemiInt: number;
    rimColor: number;
    rimInt: number;
    gridMajor: number;
    gridMinor: number;
    floorColor: number;
  }
> = {
  studio: {
    bg: 0x15181e,
    fog: 0x15181e,
    keyColor: 0xfff4e4,
    keyInt: 1.55,
    hemiSky: 0xc8daf5,
    hemiGround: 0x262932,
    hemiInt: 0.72,
    rimColor: 0x8fb8ff,
    rimInt: 0.55,
    gridMajor: 0x353c4a,
    gridMinor: 0x232833,
    floorColor: 0x181c23,
  },
  daylight: {
    bg: 0xdce4ee,
    fog: 0xdce4ee,
    keyColor: 0xfff8eb,
    keyInt: 1.7,
    hemiSky: 0xeaf4ff,
    hemiGround: 0x7b8694,
    hemiInt: 0.85,
    rimColor: 0x9ec5ff,
    rimInt: 0.45,
    gridMajor: 0x9aa6b8,
    gridMinor: 0xc2ccd9,
    floorColor: 0xd2dbe6,
  },
  dusk: {
    bg: 0x171422,
    fog: 0x171422,
    keyColor: 0xffa66b,
    keyInt: 1.65,
    hemiSky: 0x6f7bbd,
    hemiGround: 0x231b2e,
    hemiInt: 0.65,
    rimColor: 0x5bc0eb,
    rimInt: 0.75,
    gridMajor: 0x3a324f,
    gridMinor: 0x262136,
    floorColor: 0x1a1626,
  },
  blueprint: {
    bg: 0x102038,
    fog: 0x102038,
    keyColor: 0xe6f2ff,
    keyInt: 1.45,
    hemiSky: 0x93c5fd,
    hemiGround: 0x142642,
    hemiInt: 0.8,
    rimColor: 0x38bdf8,
    rimInt: 0.65,
    gridMajor: 0x274c7d,
    gridMinor: 0x19355c,
    floorColor: 0x12243f,
  },
};

// Reusable math objects (zero GC in render/raycast loops)
const _vec2 = new THREE.Vector2();
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _euler = new THREE.Euler(0, 0, 0, 'XYZ');
const _quat = new THREE.Quaternion();
const _gizmoVec = new THREE.Vector3();
const _box3 = new THREE.Box3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function createSelectionBoxGeometryFromBox(box: THREE.Box3): THREE.BufferGeometry {
  if (box.isEmpty()) {
    return new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  }
  const w = box.max.x - box.min.x + 0.06;
  const h = box.max.y - box.min.y + 0.06;
  const d = box.max.z - box.min.z + 0.06;
  const cx = (box.min.x + box.max.x) * 0.5;
  const cy = (box.min.y + box.max.y) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;
  const boxGeo = new THREE.BoxGeometry(w, h, d);
  boxGeo.translate(cx, cy, cz);
  const edges = new THREE.EdgesGeometry(boxGeo);
  boxGeo.dispose();
  return edges;
}

export const VoxelViewport = forwardRef<VoxelViewportHandle, VoxelViewportProps>(
  function VoxelViewport(props, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglLost, setWebglLost] = useState(false);
    const [gizmoReadout, setGizmoReadout] = useState<string | null>(null);
    const [boxSelectRect, setBoxSelectRect] = useState<{
      x: number;
      y: number;
      w: number;
      h: number;
    } | null>(null);

    // Keep latest props in a ref so the WebGL lifecycle never tears down on UI updates
    const propsRef = useRef(props);
    propsRef.current = props;

    // Scene/Three runtime refs
    const engineRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      perspCamera: THREE.PerspectiveCamera;
      orthoCamera: THREE.OrthographicCamera;
      activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
      controls: OrbitControls;
      transformControls: TransformControls;
      gizmoProxy: THREE.Object3D;
      draggingShapeIdsRef: { current: Set<string> };
      keyLight: THREE.DirectionalLight;
      hemiLight: THREE.HemisphereLight;
      rimLight: THREE.DirectionalLight;
      floorMesh: THREE.Mesh;
      gridGroup: THREE.Group;
      shapesRoot: THREE.Group;
      shapeEntries: Map<string, ShapeVisualEntry>;
      materialCache: Map<string, THREE.MeshPhysicalMaterial>;
      ghostGroup: THREE.Group;
      ghostMesh: THREE.InstancedMesh;
      boxDragMesh: THREE.Mesh;
      clipPlane: THREE.Plane;
      sliceGuideMesh: THREE.Mesh;
      blueprintsGroup: THREE.Group;
      blueprintTexCache: Map<string, { tex: THREE.Texture; aspect: number }>;
      subSelectGroup: THREE.Group;
      subSelectMesh: THREE.InstancedMesh;
      shapeDragPreviewGroup: THREE.Group;
      shapeDragPreviewMesh: THREE.InstancedMesh;
      measureGroup: THREE.Group;
      emissiveLightsGroup: THREE.Group;
      mirrorGuidesGroup: THREE.Group;
      skyTexture: THREE.CanvasTexture | null;
      customEnvTexture: THREE.Texture | null;
      defaultEnvTexture: THREE.Texture;
      composer: EffectComposer | null;
      bloomPass: UnrealBloomPass | null;
      bevelTex: THREE.CanvasTexture;
      requestRender: () => void;
      markShadowsDirty: () => void;
      startCameraTransition: (pos: THREE.Vector3, target: THREE.Vector3) => void;
      isSoftwareGl: boolean;
    } | null>(null);

    // Zero-copy live paint / sculpt stroke overlay isolated PER SHAPE (prevents cross-shape voxel bleed!)
    const strokeRef = useRef<{
      active: boolean;
      shapeStrokes: Map<
        string,
        {
          overrides: Map<string, string | null>;
          matOverrides: Map<string, string | null>;
          occupancyChanged: boolean;
        }
      >;
      lastKey: string;
      boxDragStart: Vec3 | null;
      boxDragCurrent: Vec3 | null;
      boxDragShapeId: string | null;
    }>({
      active: false,
      shapeStrokes: new Map(),
      lastKey: '',
      boxDragStart: null,
      boxDragCurrent: null,
      boxDragShapeId: null,
    });

    useImperativeHandle(ref, () => ({
      setCameraPreset(preset: CameraPreset) {
        const eng = engineRef.current;
        if (!eng) return;
        const bounds = getModelWorldBounds(propsRef.current.shapes);
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        bounds.getCenter(center);
        bounds.getSize(size);
        const radius = Math.max(8, size.length() * 0.95);

        const pos = center.clone();
        switch (preset) {
          case 'iso':
            pos.add(new THREE.Vector3(radius * 0.95, radius * 0.78, radius * 1.05));
            break;
          case 'front':
            pos.add(new THREE.Vector3(0, radius * 0.15, radius * 1.4));
            break;
          case 'back':
            pos.add(new THREE.Vector3(0, radius * 0.15, -radius * 1.4));
            break;
          case 'right':
            pos.add(new THREE.Vector3(radius * 1.4, radius * 0.15, 0));
            break;
          case 'left':
            pos.add(new THREE.Vector3(-radius * 1.4, radius * 0.15, 0));
            break;
          case 'top':
            pos.add(new THREE.Vector3(0.01, radius * 1.65, 0.01));
            break;
          case 'diorama':
            pos.add(new THREE.Vector3(radius * 1.25, radius * 0.42, radius * 1.15));
            break;
        }
        eng.startCameraTransition(pos, center);
      },

      frameBounds(onlySelected = false) {
        const eng = engineRef.current;
        if (!eng) return;
        const { shapes, selectedShapeIds } = propsRef.current;
        const targetShapes =
          onlySelected && selectedShapeIds.length > 0
            ? shapes.filter((s) => selectedShapeIds.includes(s.id))
            : shapes;
        const bounds = getModelWorldBounds(targetShapes.length > 0 ? targetShapes : shapes);
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        bounds.getCenter(center);
        bounds.getSize(size);
        const dist = Math.max(9, size.length() * 1.15);
        const dir = eng.activeCamera.position
          .clone()
          .sub(eng.controls.target)
          .normalize();
        if (dir.lengthSq() < 0.001) dir.set(0.7, 0.55, 0.75).normalize();
        eng.startCameraTransition(center.clone().add(dir.multiplyScalar(dist)), center);
      },

      captureScreenshot(transparent = false) {
        const eng = engineRef.current;
        if (!eng) return null;
        const prevGhost = eng.ghostGroup.visible;
        const prevBox = eng.boxDragMesh.visible;
        const prevFloor = eng.floorMesh.visible;
        const prevGrid = eng.gridGroup.visible;
        const prevSliceGuide = eng.sliceGuideMesh.visible;
        const prevBlueprints = eng.blueprintsGroup.visible;
        const prevBg = eng.scene.background;
        const prevFog = eng.scene.fog;
        const prevClearAlpha = eng.renderer.getClearAlpha();
        const gizmoHelper =
          typeof (eng.transformControls as unknown as { getHelper?: () => THREE.Object3D }).getHelper === 'function'
            ? (eng.transformControls as unknown as { getHelper: () => THREE.Object3D }).getHelper()
            : (eng.transformControls as unknown as THREE.Object3D);
        const prevGizmo = gizmoHelper.visible;

        eng.ghostGroup.visible = false;
        eng.boxDragMesh.visible = false;
        eng.sliceGuideMesh.visible = false;
        gizmoHelper.visible = false;

        if (transparent) {
          eng.floorMesh.visible = false;
          eng.gridGroup.visible = false;
          eng.blueprintsGroup.visible = false;
          eng.scene.background = null;
          eng.scene.fog = null;
          eng.renderer.setClearAlpha(0);
          eng.renderer.clear();
        }

        eng.renderer.render(eng.scene, eng.activeCamera);
        const dataUrl = eng.renderer.domElement.toDataURL('image/png');

        eng.ghostGroup.visible = prevGhost;
        eng.boxDragMesh.visible = prevBox;
        eng.floorMesh.visible = prevFloor;
        eng.gridGroup.visible = prevGrid;
        eng.sliceGuideMesh.visible = prevSliceGuide;
        eng.blueprintsGroup.visible = prevBlueprints;
        eng.scene.background = prevBg;
        eng.scene.fog = prevFog;
        eng.renderer.setClearAlpha(prevClearAlpha);
        gizmoHelper.visible = prevGizmo;
        eng.requestRender();
        return dataUrl;
      },

      async recordTurntableVideo(durationMs = 4000): Promise<Blob | null> {
        const eng = engineRef.current;
        if (!eng) return null;
        const canvas = eng.renderer.domElement as HTMLCanvasElement & {
          captureStream?: (fps?: number) => MediaStream;
        };
        if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
          return null;
        }

        const prevGhost = eng.ghostGroup.visible;
        const prevBox = eng.boxDragMesh.visible;
        const gizmoHelper =
          typeof (eng.transformControls as unknown as { getHelper?: () => THREE.Object3D }).getHelper === 'function'
            ? (eng.transformControls as unknown as { getHelper: () => THREE.Object3D }).getHelper()
            : (eng.transformControls as unknown as THREE.Object3D);
        const prevGizmo = gizmoHelper.visible;
        const prevCamPos = eng.activeCamera.position.clone();
        const prevTarget = eng.controls.target.clone();

        eng.ghostGroup.visible = false;
        eng.boxDragMesh.visible = false;
        gizmoHelper.visible = false;

        const bounds = getModelWorldBounds(propsRef.current.shapes);
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        bounds.getCenter(center);
        bounds.getSize(size);
        const radius = Math.max(12, Math.hypot(size.x, size.z) * 1.15, size.y * 1.15);
        const camY = center.y + Math.max(6, size.y * 0.55);

        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
        const stream = canvas.captureStream(30);
        const recorder = new MediaRecorder(stream, { mimeType });
        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };

        return new Promise<Blob | null>((resolve) => {
          recorder.onstop = () => {
            eng.activeCamera.position.copy(prevCamPos);
            eng.controls.target.copy(prevTarget);
            eng.controls.update();
            eng.ghostGroup.visible = prevGhost;
            eng.boxDragMesh.visible = prevBox;
            gizmoHelper.visible = prevGizmo;
            eng.requestRender();
            stream.getTracks().forEach((t) => t.stop());
            resolve(chunks.length > 0 ? new Blob(chunks, { type: 'video/webm' }) : null);
          };

          recorder.start();
          const start = performance.now();
          const step = () => {
            const elapsed = performance.now() - start;
            const t = Math.min(1, elapsed / durationMs);
            const angle = t * Math.PI * 2 + Math.PI * 0.25;
            eng.activeCamera.position.set(
              center.x + Math.cos(angle) * radius,
              camY,
              center.z + Math.sin(angle) * radius
            );
            eng.controls.target.copy(center);
            eng.controls.update();
            eng.renderer.render(eng.scene, eng.activeCamera);

            if (t < 1) {
              requestAnimationFrame(step);
            } else {
              recorder.stop();
            }
          };
          requestAnimationFrame(step);
        });
      },
      getCameraState() {
        const eng = engineRef.current;
        if (!eng) return null;
        return {
          position: [
            Number(eng.activeCamera.position.x.toFixed(2)),
            Number(eng.activeCamera.position.y.toFixed(2)),
            Number(eng.activeCamera.position.z.toFixed(2)),
          ],
          target: [
            Number(eng.controls.target.x.toFixed(2)),
            Number(eng.controls.target.y.toFixed(2)),
            Number(eng.controls.target.z.toFixed(2)),
          ],
          ortho: Boolean(propsRef.current.viewportSettings.orthoCamera),
        };
      },
      setCameraState(pos: Vec3, target: Vec3) {
        const eng = engineRef.current;
        if (!eng) return;
        eng.startCameraTransition(
          new THREE.Vector3(pos[0], pos[1], pos[2]),
          new THREE.Vector3(target[0], target[1], target[2])
        );
      },
      captureHighRes(scale: 2 | 4 = 2) {
        const eng = engineRef.current;
        if (!eng) return null;
        const prevPR = eng.renderer.getPixelRatio();
        const prevBg = eng.scene.background;
        const prevGhost = eng.ghostGroup.visible;
        const prevBox = eng.boxDragMesh.visible;
        eng.ghostGroup.visible = false;
        eng.boxDragMesh.visible = false;
        const targetPR = Math.min(4, Math.max(1, prevPR * scale));
        eng.renderer.setPixelRatio(targetPR);
        if (eng.composer && propsRef.current.renderStudio?.bloomEnabled && !eng.isSoftwareGl) {
          eng.composer.setPixelRatio(targetPR);
          eng.composer.render();
        } else {
          eng.renderer.render(eng.scene, eng.activeCamera);
        }
        const url = eng.renderer.domElement.toDataURL('image/png');
        eng.renderer.setPixelRatio(prevPR);
        if (eng.composer) eng.composer.setPixelRatio(prevPR);
        eng.scene.background = prevBg;
        eng.ghostGroup.visible = prevGhost;
        eng.boxDragMesh.visible = prevBox;
        eng.requestRender();
        return url;
      },
      async captureSoftGiPhoto(samples = 16) {
        const eng = engineRef.current;
        if (!eng) return null;
        const w = eng.renderer.domElement.width;
        const h = eng.renderer.domElement.height;
        if (w <= 0 || h <= 0) return null;

        const accumCanvas = document.createElement('canvas');
        accumCanvas.width = w;
        accumCanvas.height = h;
        const accumCtx = accumCanvas.getContext('2d');
        if (!accumCtx) return null;

        const prevKeyPos = eng.keyLight.position.clone();
        const prevGhost = eng.ghostGroup.visible;
        const prevBox = eng.boxDragMesh.visible;
        const prevMirror = eng.mirrorGuidesGroup.visible;
        const prevGrid = eng.gridGroup.visible;
        eng.ghostGroup.visible = false;
        eng.boxDragMesh.visible = false;
        eng.mirrorGuidesGroup.visible = false;
        eng.gridGroup.visible = false;

        const n = Math.max(4, Math.min(32, Math.round(samples)));
        const radius = 14;
        accumCtx.clearRect(0, 0, w, h);

        // Golden-angle Vogel disk area-light jitter for smooth MagicaVoxel-style soft shadows
        const goldenAngle = 2.3999632297;
        for (let i = 0; i < n; i++) {
          const r = radius * Math.sqrt((i + 0.5) / n);
          const theta = i * goldenAngle;
          eng.keyLight.position.set(
            prevKeyPos.x + Math.cos(theta) * r,
            prevKeyPos.y + Math.sin(theta * 0.7) * (r * 0.45),
            prevKeyPos.z + Math.sin(theta) * r
          );
          eng.renderer.shadowMap.needsUpdate = true;
          if (eng.composer && propsRef.current.renderStudio?.bloomEnabled && !eng.isSoftwareGl) {
            eng.composer.render();
          } else {
            eng.renderer.render(eng.scene, eng.activeCamera);
          }
          accumCtx.globalAlpha = 1 / (i + 1);
          accumCtx.drawImage(eng.renderer.domElement, 0, 0, w, h);
        }
        accumCtx.globalAlpha = 1;

        eng.keyLight.position.copy(prevKeyPos);
        eng.ghostGroup.visible = prevGhost;
        eng.boxDragMesh.visible = prevBox;
        eng.mirrorGuidesGroup.visible = prevMirror;
        eng.gridGroup.visible = prevGrid;
        eng.markShadowsDirty();
        eng.requestRender();
        return accumCanvas.toDataURL('image/png');
      },
      applyAnimationPose(pose: EvaluatedPose | null, shapes: VoxelShape[]) {
        const eng = engineRef.current;
        if (!eng) return;
        for (let i = 0; i < shapes.length; i++) {
          const s = shapes[i];
          const entry = eng.shapeEntries.get(s.id);
          if (!entry) continue;
          const shapeT = pose ? pose.shapes.get(s.id) : undefined;
          const groupT = pose && s.groupId ? pose.groups.get(s.groupId) : undefined;

          const basePos = shapeT?.position ?? s.position;
          const baseRot = shapeT?.rotation ?? s.rotation;
          const baseScale = shapeT?.scale ?? s.scale;
          const gPos = groupT?.position;
          const gRot = groupT?.rotation;
          const gScale = groupT?.scale;

          entry.group.position.set(
            basePos[0] + (gPos ? gPos[0] : 0),
            basePos[1] + (gPos ? gPos[1] : 0),
            basePos[2] + (gPos ? gPos[2] : 0)
          );
          entry.group.rotation.set(
            baseRot[0] + (gRot ? gRot[0] : 0),
            baseRot[1] + (gRot ? gRot[1] : 0),
            baseRot[2] + (gRot ? gRot[2] : 0)
          );
          entry.group.scale.set(
            baseScale[0] * (gScale ? gScale[0] : 1),
            baseScale[1] * (gScale ? gScale[1] : 1),
            baseScale[2] * (gScale ? gScale[2] : 1)
          );
          if (pose) {
            const vis = shapeT?.visible !== undefined ? shapeT.visible : s.visible;
            entry.group.visible = vis && (groupT?.visible !== undefined ? groupT.visible : true);
          } else {
            entry.group.visible = s.visible;
          }
        }
        eng.markShadowsDirty();
        eng.requestRender();
      },
      captureSpriteSheet(dirs: 4 | 8 = 8, ortho = true) {
        const eng = engineRef.current;
        if (!eng) return null;
        const cell = 256;
        const sheet = document.createElement('canvas');
        sheet.width = cell * dirs;
        sheet.height = cell;
        const ctx = sheet.getContext('2d');
        if (!ctx) return null;

        const prevBg = eng.scene.background;
        const prevFog = eng.scene.fog;
        const prevGrid = eng.gridGroup.visible;
        const prevFloor = eng.floorMesh.visible;
        const prevGhost = eng.ghostGroup.visible;
        const prevClearAlpha = eng.renderer.getClearAlpha();
        const prevSize = new THREE.Vector2();
        eng.renderer.getSize(prevSize);
        const prevPR = eng.renderer.getPixelRatio();
        const gizmoHelper =
          typeof (eng.transformControls as unknown as { getHelper?: () => THREE.Object3D }).getHelper === 'function'
            ? (eng.transformControls as unknown as { getHelper: () => THREE.Object3D }).getHelper()
            : (eng.transformControls as unknown as THREE.Object3D);
        const prevGizmo = gizmoHelper.visible;

        eng.scene.background = null;
        eng.scene.fog = null;
        eng.gridGroup.visible = false;
        eng.floorMesh.visible = false;
        eng.ghostGroup.visible = false;
        gizmoHelper.visible = false;
        eng.renderer.setClearAlpha(0);
        eng.renderer.setPixelRatio(1);
        eng.renderer.setSize(cell, cell, false);

        const bounds = getModelWorldBounds(propsRef.current.shapes);
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        bounds.getCenter(center);
        bounds.getSize(size);
        const radius = Math.max(4, Math.hypot(size.x, size.y, size.z) * 0.56);
        const cam = ortho
          ? new THREE.OrthographicCamera(-radius, radius, radius, -radius, -500, 2000)
          : new THREE.PerspectiveCamera(38, 1, 0.1, 4000);
        const dist = radius * 2.8;

        for (let i = 0; i < dirs; i++) {
          const angle = (i / dirs) * Math.PI * 2 + Math.PI * 0.25;
          cam.position.set(
            center.x + Math.cos(angle) * dist,
            center.y + radius * 0.95,
            center.z + Math.sin(angle) * dist
          );
          cam.lookAt(center);
          cam.updateProjectionMatrix();
          eng.renderer.clear();
          eng.renderer.render(eng.scene, cam);
          ctx.drawImage(eng.renderer.domElement, i * cell, 0, cell, cell);
        }

        eng.renderer.setPixelRatio(prevPR);
        eng.renderer.setSize(prevSize.x, prevSize.y, false);
        eng.renderer.setClearAlpha(prevClearAlpha);
        eng.scene.background = prevBg;
        eng.scene.fog = prevFog;
        eng.gridGroup.visible = prevGrid;
        eng.floorMesh.visible = prevFloor;
        eng.ghostGroup.visible = prevGhost;
        gizmoHelper.visible = prevGizmo;
        eng.requestRender();
        return sheet.toDataURL('image/png');
      },
    }));

    // ============================================================
    // 1. One-time Three.js Initialization
    // ============================================================
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.localClippingEnabled = true;
      renderer.setClearAlpha(1);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;

      const initW = Math.max(container.clientWidth, 1);
      const initH = Math.max(container.clientHeight, 1);
      renderer.setSize(initW, initH);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.outline = 'none';
      renderer.domElement.style.userSelect = 'none';
      renderer.domElement.style.webkitUserSelect = 'none';
      (renderer.domElement.style as CSSStyleDeclaration & { webkitUserDrag?: string }).webkitUserDrag = 'none';
      renderer.domElement.draggable = false;
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const lightCfg = LIGHTING_CONFIGS[propsRef.current.viewportSettings.lighting];
      const initBgColor = propsRef.current.themeViewport?.override
        ? new THREE.Color(propsRef.current.themeViewport.bg)
        : new THREE.Color(lightCfg.bg);
      scene.background = initBgColor;
      scene.fog = new THREE.FogExp2(initBgColor.getHex(), 0.0018);

      // Studio PBR Environment Map (mandatory on every device)
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      pmrem.dispose();

      // Cameras (wide clip planes so massive uncapped shapes remain crisp)
      const aspect = initW / initH;
      const perspCamera = new THREE.PerspectiveCamera(42, aspect, 0.1, 12000);
      perspCamera.position.set(22, 17, 24);

      const orthoHalf = 14;
      const orthoCamera = new THREE.OrthographicCamera(
        -orthoHalf * aspect,
        orthoHalf * aspect,
        orthoHalf,
        -orthoHalf,
        -5000,
        12000
      );
      orthoCamera.position.copy(perspCamera.position);

      // 3-Point Studio Lighting
      const hemiLight = new THREE.HemisphereLight(
        lightCfg.hemiSky,
        lightCfg.hemiGround,
        lightCfg.hemiInt
      );
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(lightCfg.keyColor, lightCfg.keyInt);
      keyLight.position.set(28, 44, 24);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 140;
      const d = 38;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(lightCfg.rimColor, lightCfg.rimInt);
      rimLight.position.set(-24, 18, -26);
      scene.add(rimLight);

      // Ground Floor & Infinite-Feel Studio Grid
      const floorGeo = new THREE.PlaneGeometry(400, 400);
      floorGeo.rotateX(-Math.PI / 2);
      const floorMat = new THREE.MeshStandardMaterial({
        color: lightCfg.floorColor,
        roughness: 0.94,
        metalness: 0.02,
      });
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.position.y = -0.02;
      floorMesh.receiveShadow = true;
      scene.add(floorMesh);

      const gridGroup = new THREE.Group();
      const buildGrid = (major: number, minor: number) => {
        while (gridGroup.children.length > 0) {
          const child = gridGroup.children.pop()!;
          if ((child as THREE.LineSegments).geometry) (child as THREE.LineSegments).geometry.dispose();
          if ((child as THREE.LineSegments).material) {
            const m = (child as THREE.LineSegments).material;
            if (Array.isArray(m)) m.forEach((x) => x.dispose());
            else m.dispose();
          }
        }
        const grid = new THREE.GridHelper(120, 120, major, minor);
        grid.position.y = 0.002;
        const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
        mats.forEach((m) => {
          m.polygonOffset = true;
          m.polygonOffsetFactor = -1;
          m.polygonOffsetUnits = -1;
        });
        gridGroup.add(grid);

        // Axis origin lines (X=subtle red, Z=subtle blue)
        const xGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-60, 0.008, 0),
          new THREE.Vector3(60, 0.008, 0),
        ]);
        const xLine = new THREE.Line(
          xGeo,
          new THREE.LineBasicMaterial({ color: 0xe05252, transparent: true, opacity: 0.55 })
        );
        const zGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0.008, -60),
          new THREE.Vector3(0, 0.008, 60),
        ]);
        const zLine = new THREE.Line(
          zGeo,
          new THREE.LineBasicMaterial({ color: 0x4f86f7, transparent: true, opacity: 0.55 })
        );
        gridGroup.add(xLine, zLine);
      };
      buildGrid(lightCfg.gridMajor, lightCfg.gridMinor);
      scene.add(gridGroup);

      // Shapes root container
      const shapesRoot = new THREE.Group();
      scene.add(shapesRoot);

      // Ghost brush cursor (InstancedMesh up to 512 preview voxels)
      const ghostGroup = new THREE.Group();
      const ghostBoxGeo = new THREE.BoxGeometry(1.03, 1.03, 1.03);
      const ghostMat = new THREE.MeshBasicMaterial({
        color: 0x4f86f7,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      const ghostMesh = new THREE.InstancedMesh(ghostBoxGeo, ghostMat, 512);
      ghostMesh.count = 0;
      ghostMesh.frustumCulled = false;
      ghostMesh.renderOrder = 15;
      ghostGroup.add(ghostMesh);
      scene.add(ghostGroup);

      // Box drag preview volume
      const boxDragGeo = new THREE.BoxGeometry(1, 1, 1);
      const boxDragMat = new THREE.MeshBasicMaterial({
        color: 0x4f86f7,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      const boxDragMesh = new THREE.Mesh(boxDragGeo, boxDragMat);
      boxDragMesh.visible = false;
      boxDragMesh.renderOrder = 16;
      scene.add(boxDragMesh);

      const bevelTex = createVoxelMicroBevelTexture();
      bevelTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

      // Cross-section clipping plane + subtle translucent indicator guide
      const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 16);
      const sliceGuideGeo = new THREE.PlaneGeometry(120, 120);
      const sliceGuideMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const sliceGuideMesh = new THREE.Mesh(sliceGuideGeo, sliceGuideMat);
      sliceGuideMesh.visible = false;
      sliceGuideMesh.renderOrder = 20;
      scene.add(sliceGuideMesh);

      // Reference Blueprint Image Planes container
      const blueprintsGroup = new THREE.Group();
      scene.add(blueprintsGroup);
      const blueprintTexCache = new Map<string, { tex: THREE.Texture; aspect: number }>();

      // Voxel Sub-Selection Highlight (InstancedMesh up to 4096 selected voxels)
      const subSelectGroup = new THREE.Group();
      const subSelectMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      const subSelectMesh = new THREE.InstancedMesh(ghostBoxGeo, subSelectMat, 4096);
      subSelectMesh.count = 0;
      subSelectMesh.frustumCulled = false;
      subSelectMesh.renderOrder = 18;
      subSelectGroup.add(subSelectMesh);
      scene.add(subSelectGroup);

      // Shape Drag Preview (Line / Cylinder / Sphere drag instanced preview up to 4096 voxels)
      const shapeDragPreviewGroup = new THREE.Group();
      const shapeDragPreviewMat = new THREE.MeshBasicMaterial({
        color: 0x4f86f7,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const shapeDragPreviewMesh = new THREE.InstancedMesh(ghostBoxGeo, shapeDragPreviewMat, 4096);
      shapeDragPreviewMesh.count = 0;
      shapeDragPreviewMesh.frustumCulled = false;
      shapeDragPreviewMesh.renderOrder = 17;
      shapeDragPreviewGroup.add(shapeDragPreviewMesh);
      scene.add(shapeDragPreviewGroup);

      // 3D Measure / Ruler overlay group
      const measureGroup = new THREE.Group();
      measureGroup.renderOrder = 22;
      scene.add(measureGroup);

      // Pooled colored PointLights from emissive shapes
      const emissiveLightsGroup = new THREE.Group();
      scene.add(emissiveLightsGroup);

      // Symmetry mirror guide planes (hidden unless symmetry X/Y/Z enabled)
      const mirrorGuidesGroup = new THREE.Group();
      mirrorGuidesGroup.renderOrder = 19;
      const mirrorPlaneGeo = new THREE.PlaneGeometry(80, 80);
      const makeMirrorPlane = (color: number, rotX: number, rotY: number) => {
        const m = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.08,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(mirrorPlaneGeo, m);
        mesh.rotation.set(rotX, rotY, 0);
        mesh.visible = false;
        return mesh;
      };
      const mirrorXMesh = makeMirrorPlane(0xef4444, 0, Math.PI / 2);
      const mirrorYMesh = makeMirrorPlane(0x22c55e, Math.PI / 2, 0);
      const mirrorZMesh = makeMirrorPlane(0x3b82f6, 0, 0);
      mirrorGuidesGroup.add(mirrorXMesh, mirrorYMesh, mirrorZMesh);
      mirrorGuidesGroup.userData = { mirrorXMesh, mirrorYMesh, mirrorZMesh };
      scene.add(mirrorGuidesGroup);

      // Optional Bloom EffectComposer (only used when bloomEnabled && !isSoftwareGl)
      let composer: EffectComposer | null = null;
      let bloomPass: UnrealBloomPass | null = null;
      if (!isSoftwareGl) {
        try {
          composer = new EffectComposer(renderer);
          composer.addPass(new RenderPass(scene, perspCamera));
          bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.5, 0.35, 0.72);
          composer.addPass(bloomPass);
          composer.addPass(new OutputPass());
        } catch {
          composer = null;
          bloomPass = null;
        }
      }

      // OrbitControls
      const controls = new OrbitControls(perspCamera, renderer.domElement);
      controls.target.set(0, 4, 0);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.maxDistance = Infinity;
      controls.minDistance = 1;
      controls.update();

      // TransformControls (Move / Rotate / Scale 3D gizmo driving an invisible proxy
      // so voxel geometry ALWAYS stays 100% axis-aligned 1×1×1 cubes during drag!)
      const gizmoProxy = new THREE.Object3D();
      scene.add(gizmoProxy);
      const draggingShapeIdsRef = { current: new Set<string>() };

      const transformControls = new TransformControls(perspCamera, renderer.domElement);
      transformControls.setSize(0.88);
      const gizmoHelper =
        typeof (transformControls as unknown as { getHelper?: () => THREE.Object3D }).getHelper === 'function'
          ? (transformControls as unknown as { getHelper: () => THREE.Object3D }).getHelper()
          : (transformControls as unknown as THREE.Object3D);
      scene.add(gizmoHelper);

      // On-demand render scheduler with Software-WebGL fenceSync pacing
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let transitionActive = false;
      const transitionTargetPos = new THREE.Vector3();
      const transitionTargetLook = new THREE.Vector3();
      let lastFrameTime = performance.now();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function requestRender() {
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          renderDirty = false;
          const now = performance.now();
          const dt = Math.min(0.1, (now - lastFrameTime) / 1000);
          lastFrameTime = now;

          const eng = engineRef.current;
          if (!eng) {
            renderBusy = false;
            return;
          }

          let needsAnotherFrame = false;

          if (transitionActive) {
            if (isSoftwareGl) {
              eng.activeCamera.position.copy(transitionTargetPos);
              eng.controls.target.copy(transitionTargetLook);
              transitionActive = false;
            } else {
              const lambda = 10;
              eng.activeCamera.position.x = THREE.MathUtils.damp(eng.activeCamera.position.x, transitionTargetPos.x, lambda, dt);
              eng.activeCamera.position.y = THREE.MathUtils.damp(eng.activeCamera.position.y, transitionTargetPos.y, lambda, dt);
              eng.activeCamera.position.z = THREE.MathUtils.damp(eng.activeCamera.position.z, transitionTargetPos.z, lambda, dt);
              eng.controls.target.x = THREE.MathUtils.damp(eng.controls.target.x, transitionTargetLook.x, lambda, dt);
              eng.controls.target.y = THREE.MathUtils.damp(eng.controls.target.y, transitionTargetLook.y, lambda, dt);
              eng.controls.target.z = THREE.MathUtils.damp(eng.controls.target.z, transitionTargetLook.z, lambda, dt);

              if (
                eng.activeCamera.position.distanceToSquared(transitionTargetPos) < 0.002 &&
                eng.controls.target.distanceToSquared(transitionTargetLook) < 0.002
              ) {
                eng.activeCamera.position.copy(transitionTargetPos);
                eng.controls.target.copy(transitionTargetLook);
                transitionActive = false;
              } else {
                needsAnotherFrame = true;
              }
            }
          }

          const didDamp = eng.controls.update();
          if (didDamp && !isSoftwareGl && eng.controls.enableDamping) {
            // OrbitControls damping returns true while moving
            needsAnotherFrame = true;
          }

          // Dynamically scale clip planes & fog so infinite zoom out never clips or hides the scene
          const camDist = eng.activeCamera.position.distanceTo(eng.controls.target);
          if (eng.activeCamera instanceof THREE.PerspectiveCamera) {
            const desiredFar = Math.max(20000, camDist * 14);
            const desiredNear = Math.max(0.1, Math.min(camDist * 0.0005, 500));
            if (
              desiredFar > eng.activeCamera.far * 1.15 ||
              desiredFar < eng.activeCamera.far * 0.5 ||
              Math.abs(desiredNear - eng.activeCamera.near) / Math.max(0.1, eng.activeCamera.near) > 0.35
            ) {
              eng.activeCamera.near = desiredNear;
              eng.activeCamera.far = desiredFar;
              eng.activeCamera.updateProjectionMatrix();
            }
          } else if (eng.activeCamera instanceof THREE.OrthographicCamera) {
            const desiredOrthoFar = Math.max(20000, camDist * 14);
            if (
              desiredOrthoFar > eng.activeCamera.far * 1.15 ||
              desiredOrthoFar < eng.activeCamera.far * 0.5
            ) {
              eng.activeCamera.near = -desiredOrthoFar;
              eng.activeCamera.far = desiredOrthoFar;
              eng.activeCamera.updateProjectionMatrix();
            }
          }
          if (scene.fog instanceof THREE.FogExp2) {
            const baseDensity = 0.0018;
            scene.fog.density = camDist > 180 ? baseDensity * (180 / camDist) : baseDensity;
          }

          const rs = propsRef.current.renderStudio;
          if (eng.composer && rs?.bloomEnabled && !isSoftwareGl) {
            const rp = eng.composer.passes[0] as RenderPass;
            if (rp) rp.camera = eng.activeCamera;
            eng.composer.render();
          } else {
            renderer.render(scene, eng.activeCamera);
          }

          const done = () => {
            renderBusy = false;
            if (renderDirty || needsAnotherFrame) {
              requestRender();
            }
          };

          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      }

      const startCameraTransition = (pos: THREE.Vector3, target: THREE.Vector3) => {
        transitionTargetPos.copy(pos);
        transitionTargetLook.copy(target);
        transitionActive = true;
        lastFrameTime = performance.now();
        requestRender();
      };

      controls.addEventListener('start', () => {
        transitionActive = false;
      });
      controls.addEventListener('change', () => {
        requestRender();
      });

      // TransformControls dragging events (voxel-perfect live Move, Rotate, Scale for 1 or many shapes)
      interface GizmoDragItem {
        shapeId: string;
        origShape: VoxelShape;
        origPos: Vec3;
        origPivot: Vec3;
        origVoxels: Record<string, string>;
        origBounds: VoxelBounds;
        latestPos: Vec3;
        latestVoxels: Record<string, string> | null;
        latestGenerator: ShapeGeneratorParams | null;
      }
      interface GizmoDragState {
        mode: TransformMode;
        startProxyPos: Vec3;
        items: GizmoDragItem[];
        lastKey: string;
        dirty: boolean;
      }
      let gizmoDrag: GizmoDragState | null = null;

      const markShadowsDirty = () => {
        if (renderer.shadowMap.enabled) {
          renderer.shadowMap.needsUpdate = true;
        }
      };

      const rebuildEntryVisual = (
        entry: ShapeVisualEntry,
        voxels: Record<string, string>,
        pivot: Vec3
      ) => {
        entry.chunked.rebuildFromVoxels(
          voxels,
          pivot,
          propsRef.current.viewportSettings.ambientOcclusion,
          propsRef.current.viewportSettings.showVoxelEdges
        );
        entry.selectionBox.geometry.dispose();
        entry.selectionBox.geometry = createSelectionBoxGeometryFromBox(entry.chunked.localBoundsBox);
        markShadowsDirty();
      };

      transformControls.addEventListener('dragging-changed', (ev: { value: unknown }) => {
        const isDragging = Boolean(ev.value);
        controls.enabled = !isDragging;
        const eng = engineRef.current;

        if (isDragging) {
          const selSet = new Set(propsRef.current.selectedShapeIds);
          const selected = propsRef.current.shapes.filter(
            (s) => selSet.has(s.id) && s.visible && !s.locked && eng?.shapeEntries.has(s.id)
          );
          if (selected.length > 0) {
            draggingShapeIdsRef.current = new Set(selected.map((s) => s.id));
            const startProxyPos: Vec3 = [
              Math.round(gizmoProxy.position.x),
              Math.round(gizmoProxy.position.y),
              Math.round(gizmoProxy.position.z),
            ];
            gizmoDrag = {
              mode: propsRef.current.transformMode,
              startProxyPos,
              items: selected.map((shape) => {
                const origPos: Vec3 = [
                  Math.round(shape.position[0]),
                  Math.round(shape.position[1]),
                  Math.round(shape.position[2]),
                ];
                const origPivot: Vec3 = [
                  Math.round(shape.pivot[0]),
                  Math.round(shape.pivot[1]),
                  Math.round(shape.pivot[2]),
                ];
                return {
                  shapeId: shape.id,
                  origShape: shape,
                  origPos,
                  origPivot,
                  origVoxels: shape.voxels,
                  origBounds: getShapeBounds(shape.voxels),
                  latestPos: [...origPos] as Vec3,
                  latestVoxels: null,
                  latestGenerator: shape.generator ? { ...shape.generator } : null,
                };
              }),
              lastKey: '',
              dirty: false,
            };
          }
        } else if (gizmoDrag) {
          const finished = gizmoDrag;
          gizmoDrag = null;
          draggingShapeIdsRef.current = new Set();
          setGizmoReadout(null);

          if (finished.mode === 'translate') {
            const p: Vec3 = [
              Math.round(gizmoProxy.position.x),
              Math.round(gizmoProxy.position.y),
              Math.round(gizmoProxy.position.z),
            ];
            gizmoProxy.position.set(p[0], p[1], p[2]);
            const dx = p[0] - finished.startProxyPos[0];
            const dy = p[1] - finished.startProxyPos[1];
            const dz = p[2] - finished.startProxyPos[2];
            const updates = finished.items.map((item) => {
              const np: Vec3 = [
                item.origPos[0] + dx,
                item.origPos[1] + dy,
                item.origPos[2] + dz,
              ];
              const entry = eng?.shapeEntries.get(item.shapeId);
              if (entry) entry.group.position.set(np[0], np[1], np[2]);
              return { id: item.shapeId, pos: np };
            });

            if (updates.length === 1) {
              propsRef.current.onTransformCommit(updates[0].id, updates[0].pos, [0, 0, 0], [1, 1, 1]);
            } else if (propsRef.current.onTransformShapesCommit) {
              propsRef.current.onTransformShapesCommit(updates);
            } else {
              for (const u of updates) {
                propsRef.current.onTransformCommit(u.id, u.pos, [0, 0, 0], [1, 1, 1]);
              }
            }
          } else {
            // Reset proxy back to neutral rotation/scale after voxel bake
            gizmoProxy.rotation.set(0, 0, 0, 'XYZ');
            gizmoProxy.scale.set(1, 1, 1);

            if (finished.dirty) {
              if (finished.items.length === 1) {
                const it = finished.items[0];
                if (it.latestVoxels) {
                  propsRef.current.onUpdateShapeVoxels(
                    it.shapeId,
                    it.latestVoxels,
                    true,
                    finished.mode === 'rotate'
                      ? { generator: null, generatorPainted: false }
                      : { generator: it.latestGenerator }
                  );
                }
              } else {
                const batch = finished.items
                  .filter((it) => it.latestVoxels !== null)
                  .map((it) => ({
                    id: it.shapeId,
                    nextVoxels: it.latestVoxels!,
                    meta: {
                      position: it.latestPos,
                      ...(finished.mode === 'rotate'
                        ? { generator: null, generatorPainted: false }
                        : { generator: it.latestGenerator }),
                    },
                  }));
                if (propsRef.current.onBatchUpdateShapeVoxels && batch.length > 0) {
                  propsRef.current.onBatchUpdateShapeVoxels(batch);
                } else {
                  for (const u of batch) {
                    propsRef.current.onUpdateShapeVoxels(u.id, u.nextVoxels, true, u.meta);
                  }
                }
              }
            } else {
              // Dragged back to original 0° / 1× — restore exact pre-drag visual & position
              for (const it of finished.items) {
                const entry = eng?.shapeEntries.get(it.shapeId);
                if (!entry) continue;
                entry.group.position.set(it.origPos[0], it.origPos[1], it.origPos[2]);
                rebuildEntryVisual(entry, it.origVoxels, it.origPivot);
              }
            }
          }
        }
        requestRender();
      });

      transformControls.addEventListener('objectChange', () => {
        if (!gizmoDrag) return;
        const eng = engineRef.current;
        if (!eng) return;

        const isMulti = gizmoDrag.items.length > 1;

        if (gizmoDrag.mode === 'translate') {
          const p: Vec3 = [
            Math.round(gizmoProxy.position.x),
            Math.round(gizmoProxy.position.y),
            Math.round(gizmoProxy.position.z),
          ];
          gizmoProxy.position.set(p[0], p[1], p[2]);
          const dx = p[0] - gizmoDrag.startProxyPos[0];
          const dy = p[1] - gizmoDrag.startProxyPos[1];
          const dz = p[2] - gizmoDrag.startProxyPos[2];
          const key = `${p[0]},${p[1]},${p[2]}`;
          if (key !== gizmoDrag.lastKey) {
            gizmoDrag.lastKey = key;
            gizmoDrag.dirty = true;
            const updates: Array<{ id: string; pos: Vec3 }> = [];
            for (const it of gizmoDrag.items) {
              const np: Vec3 = [it.origPos[0] + dx, it.origPos[1] + dy, it.origPos[2] + dz];
              it.latestPos = np;
              const entry = eng.shapeEntries.get(it.shapeId);
              if (entry) entry.group.position.set(np[0], np[1], np[2]);
              updates.push({ id: it.shapeId, pos: np });
            }
            markShadowsDirty();
            if (!isMulti) {
              propsRef.current.onTransformPreview(updates[0].id, updates[0].pos, [0, 0, 0], [1, 1, 1]);
              setGizmoReadout(`Move · X ${p[0]}  Y ${p[1]}  Z ${p[2]}`);
            } else {
              if (propsRef.current.onTransformShapesPreview) {
                propsRef.current.onTransformShapesPreview(updates);
              }
              const fmt = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
              setGizmoReadout(
                `Move (${gizmoDrag.items.length}) · ΔX ${fmt(dx)}  ΔY ${fmt(dy)}  ΔZ ${fmt(dz)}`
              );
            }
          }
          requestRender();
          return;
        }

        if (gizmoDrag.mode === 'rotate') {
          _euler.setFromQuaternion(gizmoProxy.quaternion, 'XYZ');
          const degX = Math.round(THREE.MathUtils.radToDeg(_euler.x));
          const degY = Math.round(THREE.MathUtils.radToDeg(_euler.y));
          const degZ = Math.round(THREE.MathUtils.radToDeg(_euler.z));
          const key = `${degX},${degY},${degZ}`;
          if (key === gizmoDrag.lastKey) return;
          gizmoDrag.lastKey = key;

          setGizmoReadout(
            isMulti
              ? `Rotate (${gizmoDrag.items.length}) · X ${degX}°  Y ${degY}°  Z ${degZ}°`
              : `Rotate · X ${degX}°  Y ${degY}°  Z ${degZ}°`
          );

          if (degX === 0 && degY === 0 && degZ === 0) {
            gizmoDrag.dirty = false;
            for (const it of gizmoDrag.items) {
              it.latestVoxels = null;
              it.latestPos = [...it.origPos] as Vec3;
              const entry = eng.shapeEntries.get(it.shapeId);
              if (!entry) continue;
              entry.group.position.set(it.origPos[0], it.origPos[1], it.origPos[2]);
              rebuildEntryVisual(entry, it.origVoxels, it.origPivot);
            }
          } else {
            _euler.set(
              THREE.MathUtils.degToRad(degX),
              THREE.MathUtils.degToRad(degY),
              THREE.MathUtils.degToRad(degZ),
              'XYZ'
            );
            _quat.setFromEuler(_euler);
            gizmoDrag.dirty = true;
            const [cx, cy, cz] = gizmoDrag.startProxyPos;

            for (const it of gizmoDrag.items) {
              const entry = eng.shapeEntries.get(it.shapeId);
              if (!entry) continue;
              if (isMulti) {
                _gizmoVec
                  .set(it.origPos[0] - cx, it.origPos[1] - cy, it.origPos[2] - cz)
                  .applyQuaternion(_quat);
                const np: Vec3 = [
                  Math.round(cx + _gizmoVec.x),
                  Math.round(cy + _gizmoVec.y),
                  Math.round(cz + _gizmoVec.z),
                ];
                it.latestPos = np;
                entry.group.position.set(np[0], np[1], np[2]);
              }
              const nextVoxels = rotateVoxelsByQuaternion(
                it.origVoxels,
                it.origPivot,
                _quat
              );
              it.latestVoxels = nextVoxels;
              rebuildEntryVisual(entry, nextVoxels, it.origPivot);
            }
          }
          requestRender();
          return;
        }

        if (gizmoDrag.mode === 'scale') {
          const sx = Math.max(0.05, Math.min(128, Math.abs(gizmoProxy.scale.x) || 0.05));
          const sy = Math.max(0.05, Math.min(128, Math.abs(gizmoProxy.scale.y) || 0.05));
          const sz = Math.max(0.05, Math.min(128, Math.abs(gizmoProxy.scale.z) || 0.05));

          if (!isMulti) {
            const it = gizmoDrag.items[0];
            const entry = eng.shapeEntries.get(it.shapeId);
            if (!entry) return;
            const [origW, origH, origD] = it.origBounds.size;
            const tw = Math.max(1, Math.round(origW * sx));
            const th = Math.max(1, Math.round(origH * sy));
            const td = Math.max(1, Math.round(origD * sz));
            const key = `${tw}x${th}x${td}`;
            if (key === gizmoDrag.lastKey) return;
            gizmoDrag.lastKey = key;

            if (tw === origW && th === origH && td === origD) {
              it.latestVoxels = null;
              it.latestGenerator = it.origShape.generator
                ? { ...it.origShape.generator }
                : null;
              gizmoDrag.dirty = false;
              setGizmoReadout(`Scale · ${tw} × ${th} × ${td} voxels`);
              rebuildEntryVisual(entry, it.origVoxels, it.origPivot);
            } else {
              const res = computeSmartScaledVoxels(
                it.origShape,
                it.origBounds,
                tw,
                th,
                td,
                {
                  anchorPivot: it.origPivot,
                  mode: propsRef.current.scaleMode,
                }
              );
              it.latestVoxels = res.voxels;
              it.latestGenerator = res.generator ?? null;
              gizmoDrag.dirty = true;
              setGizmoReadout(
                res.usedParametric
                  ? `Scale · ${tw} × ${th} × ${td} (Live shape)`
                  : `Scale · ${tw} × ${th} × ${td} voxels`
              );
              rebuildEntryVisual(entry, res.voxels, it.origPivot);
            }
          } else {
            const px = Math.round(sx * 100);
            const py = Math.round(sy * 100);
            const pz = Math.round(sz * 100);
            const key = `${px}%x${py}%x${pz}%`;
            if (key === gizmoDrag.lastKey) return;
            gizmoDrag.lastKey = key;

            if (px === 100 && py === 100 && pz === 100) {
              gizmoDrag.dirty = false;
              setGizmoReadout(`Scale (${gizmoDrag.items.length}) · 100% × 100% × 100%`);
              for (const it of gizmoDrag.items) {
                it.latestVoxels = null;
                it.latestPos = [...it.origPos] as Vec3;
                it.latestGenerator = it.origShape.generator
                  ? { ...it.origShape.generator }
                  : null;
                const entry = eng.shapeEntries.get(it.shapeId);
                if (!entry) continue;
                entry.group.position.set(it.origPos[0], it.origPos[1], it.origPos[2]);
                rebuildEntryVisual(entry, it.origVoxels, it.origPivot);
              }
            } else {
              gizmoDrag.dirty = true;
              const [cx, cy, cz] = gizmoDrag.startProxyPos;
              setGizmoReadout(`Scale (${gizmoDrag.items.length}) · ${px}% × ${py}% × ${pz}%`);
              for (const it of gizmoDrag.items) {
                const entry = eng.shapeEntries.get(it.shapeId);
                if (!entry) continue;
                const np: Vec3 = [
                  Math.round(cx + (it.origPos[0] - cx) * sx),
                  Math.round(cy + (it.origPos[1] - cy) * sy),
                  Math.round(cz + (it.origPos[2] - cz) * sz),
                ];
                it.latestPos = np;
                entry.group.position.set(np[0], np[1], np[2]);
                const [origW, origH, origD] = it.origBounds.size;
                const tw = Math.max(1, Math.round(origW * sx));
                const th = Math.max(1, Math.round(origH * sy));
                const td = Math.max(1, Math.round(origD * sz));
                const res = computeSmartScaledVoxels(
                  it.origShape,
                  it.origBounds,
                  tw,
                  th,
                  td,
                  {
                    anchorPivot: it.origPivot,
                    mode: propsRef.current.scaleMode,
                  }
                );
                it.latestVoxels = res.voxels;
                it.latestGenerator = res.generator ?? null;
                rebuildEntryVisual(entry, res.voxels, it.origPivot);
              }
            }
          }
          requestRender();
        }
      });

      transformControls.addEventListener('change', () => {
        requestRender();
      });

      const shapeEntries = new Map<string, ShapeVisualEntry>();
      const materialCache = new Map<string, THREE.MeshPhysicalMaterial>();
      engineRef.current = {
        renderer,
        scene,
        perspCamera,
        orthoCamera,
        activeCamera: perspCamera,
        controls,
        transformControls,
        gizmoProxy,
        draggingShapeIdsRef,
        keyLight,
        hemiLight,
        rimLight,
        floorMesh,
        gridGroup,
        shapesRoot,
        shapeEntries,
        materialCache,
        ghostGroup,
        ghostMesh,
        boxDragMesh,
        clipPlane,
        sliceGuideMesh,
        blueprintsGroup,
        blueprintTexCache,
        subSelectGroup,
        subSelectMesh,
        shapeDragPreviewGroup,
        shapeDragPreviewMesh,
        measureGroup,
        emissiveLightsGroup,
        mirrorGuidesGroup,
        skyTexture: null,
        customEnvTexture: null,
        defaultEnvTexture: envRT.texture,
        composer,
        bloomPass,
        bevelTex,
        requestRender,
        markShadowsDirty,
        startCameraTransition,
        isSoftwareGl,
      };

      // ============================================================
      // Raycasting & Brush Pointer Interaction
      // ============================================================
      const raycaster = new THREE.Raycaster();
      let lastHoverTime = 0;

      const getPointerNdc = (e: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        _vec2.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _vec2.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        return _vec2;
      };

      interface VoxelHit {
        shape: VoxelShape;
        entry: ShapeVisualEntry;
        hitVoxel: Vec3;
        placeVoxel: Vec3;
        localNormal: Vec3;
        fromGround: boolean;
      }

      const _localOrigin = new THREE.Vector3();
      const _localClipPlane = new THREE.Plane();

      const raycastVoxels = (e: PointerEvent, allowGroundFallback: boolean): VoxelHit | null => {
        const eng = engineRef.current;
        if (!eng) return null;
        const { shapes, selectedShapeIds, slice } = propsRef.current;
        const ndc = getPointerNdc(e);
        raycaster.setFromCamera(ndc, eng.activeCamera);

        const rayOrig = raycaster.ray.origin;
        const rayDir = raycaster.ray.direction;
        const sliceActive = Boolean(slice?.enabled);

        // Two-level 3D DDA raycast across candidate shapes sorted front-to-back by world AABB distance
        let bestDist = Infinity;
        let bestHit: VoxelHit | null = null;

        const candidates: Array<{ shape: VoxelShape; entry: ShapeVisualEntry; distSq: number }> = [];
        for (let i = 0; i < shapes.length; i++) {
          const s = shapes[i];
          if (!s.visible) continue;
          const entry = eng.shapeEntries.get(s.id);
          if (!entry || entry.chunked.localBoundsBox.isEmpty()) continue;
          _box3.copy(entry.chunked.localBoundsBox).translate(entry.group.position);
          if (!raycaster.ray.intersectBox(_box3, _vec3C)) continue;
          candidates.push({
            shape: s,
            entry,
            distSq: rayOrig.distanceToSquared(_vec3C),
          });
        }

        if (candidates.length > 1) {
          candidates.sort((a, b) => a.distSq - b.distSq);
        }

        for (let i = 0; i < candidates.length; i++) {
          const cand = candidates[i];
          if (cand.distSq > bestDist * bestDist) break;

          const gp = cand.entry.group.position;
          _localOrigin.set(rayOrig.x - gp.x, rayOrig.y - gp.y, rayOrig.z - gp.z);

          let clipLocal: THREE.Plane | null = null;
          if (sliceActive) {
            _localClipPlane.copy(eng.clipPlane);
            _localClipPlane.constant +=
              _localClipPlane.normal.x * gp.x +
              _localClipPlane.normal.y * gp.y +
              _localClipPlane.normal.z * gp.z;
            clipLocal = _localClipPlane;
          }

          const dda = cand.entry.chunked.raycastVoxelDDA(_localOrigin, rayDir, bestDist, clipLocal);
          if (dda && dda.distance < bestDist) {
            bestDist = dda.distance;
            const localNormal = dda.normal;
            const hitVoxel = dda.hitVoxel;
            const placeVoxel: Vec3 = [
              hitVoxel[0] + localNormal[0],
              hitVoxel[1] + localNormal[1],
              hitVoxel[2] + localNormal[2],
            ];
            bestHit = {
              shape: cand.shape,
              entry: cand.entry,
              hitVoxel,
              placeVoxel,
              localNormal,
              fromGround: false,
            };
          }
        }

        if (bestHit) return bestHit;

        if (allowGroundFallback) {
          const targetId = selectedShapeIds[0] || shapes[0]?.id;
          const shape = shapes.find((s) => s.id === targetId && s.visible && !s.locked);
          const entry = shape ? eng.shapeEntries.get(shape.id) : undefined;
          if (shape && entry && raycaster.ray.intersectPlane(_groundPlane, _vec3C)) {
            entry.group.updateMatrixWorld(true);
            _mat4.copy(entry.group.matrixWorld).invert();
            _vec3A.copy(_vec3C).applyMatrix4(_mat4);
            const [px, py, pz] = shape.pivot;
            const gx = Math.floor(_vec3A.x + px);
            const gy = Math.floor(_vec3A.y + 0.01 + py);
            const gz = Math.floor(_vec3A.z + pz);
            return {
              shape,
              entry,
              hitVoxel: [gx, gy, gz],
              placeVoxel: [gx, gy, gz],
              localNormal: [0, 1, 0],
              fromGround: true,
            };
          }
        }

        return null;
      };

      const updateGhostPreview = (hit: VoxelHit | null) => {
        const eng = engineRef.current;
        if (!eng) return;
        const { activeTool, brush, activeColor } = propsRef.current;

        if (
          !hit ||
          activeTool === 'select' ||
          activeTool === 'box_select' ||
          activeTool === 'measure' ||
          activeTool === 'magic_wand' ||
          activeTool === 'eyedropper' ||
          activeTool === 'box_drag' ||
          activeTool === 'line_drag' ||
          activeTool === 'cylinder_drag' ||
          activeTool === 'sphere_drag'
        ) {
          eng.ghostMesh.count = 0;
          eng.ghostGroup.visible = false;
          eng.requestRender();
          return;
        }

        const usePlace = activeTool === 'add' || activeTool === 'stamp';
        const anchor = usePlace ? hit.placeVoxel : hit.hitVoxel;
        const offsets =
          activeTool === 'bucket' || activeTool === 'extrude'
            ? ([[0, 0, 0]] as Vec3[])
            : getBrushOffsets(brush.size, brush.tip);

        const onlyExistingPreview =
          activeTool === 'paint' ||
          activeTool === 'noise_paint' ||
          activeTool === 'spray' ||
          activeTool === 'shade' ||
          activeTool === 'erase';

        const coords: Vec3[] = [];
        for (const [ox, oy, oz] of offsets) {
          const base: Vec3 = [anchor[0] + ox, anchor[1] + oy, anchor[2] + oz];
          const syms = getSymmetricCoords(base, hit.shape.pivot, brush.symmetry, brush.radialSymmetry ?? 1);
          for (const c of syms) {
            if (onlyExistingPreview && !hit.shape.voxels[voxelKey(c[0], c[1], c[2])]) {
              continue;
            }
            if (coords.length < 512) coords.push(c);
          }
        }

        // Match ghostGroup transform to the hit shape's world transform!
        eng.ghostGroup.position.copy(hit.entry.group.position);
        eng.ghostGroup.rotation.copy(hit.entry.group.rotation);
        eng.ghostGroup.scale.copy(hit.entry.group.scale);
        eng.ghostGroup.visible = true;

        const mat = eng.ghostMesh.material as THREE.MeshBasicMaterial;
        if (activeTool === 'erase') {
          mat.color.setHex(0xef4444);
          mat.opacity = 0.42;
        } else if (activeTool === 'shade') {
          mat.color.setHex(brush.shadeMode === 'lighten' ? 0xfef08a : 0x6366f1);
          mat.opacity = 0.36;
        } else {
          mat.color.set(activeColor);
          mat.opacity = 0.42;
        }

        const [px, py, pz] = hit.shape.pivot;
        for (let i = 0; i < coords.length; i++) {
          const [x, y, z] = coords[i];
          _mat4.makeTranslation(x + 0.5 - px, y + 0.5 - py, z + 0.5 - pz);
          eng.ghostMesh.setMatrixAt(i, _mat4);
        }
        eng.ghostMesh.count = coords.length;
        eng.ghostMesh.instanceMatrix.needsUpdate = true;
        eng.requestRender();
      };

      const applyBrushAtHit = (hit: VoxelHit, altKey: boolean) => {
        const {
          activeTool,
          brush,
          activeColor,
          paletteHexes,
          onPickColor,
          onPickMaterial,
          onUpdateShapeVoxels,
        } = propsRef.current;

        if (hit.shape.locked) return;

        if (activeTool === 'eyedropper') {
          const k = voxelKey(hit.hitVoxel[0], hit.hitVoxel[1], hit.hitVoxel[2]);
          const col = hit.shape.voxels[k];
          if (col) onPickColor(col);
          if (onPickMaterial) {
            onPickMaterial(hit.shape.voxelMaterials?.[k] ?? null);
          }
          return;
        }

        const paintTarget = brush.paintTarget ?? 'color';
        const wantColor = paintTarget === 'color' || paintTarget === 'both';
        const wantMat = paintTarget === 'material' || paintTarget === 'both';
        const activeMatId = brush.activeMaterialId ?? null;

        const usePlace = activeTool === 'add';
        const anchor = usePlace ? hit.placeVoxel : hit.hitVoxel;
        const stepKey = `${hit.shape.id}:${anchor[0]},${anchor[1]},${anchor[2]}`;
        if (strokeRef.current.active && strokeRef.current.lastKey === stepKey) return;
        strokeRef.current.lastKey = stepKey;

        if (activeTool === 'bucket') {
          const next = floodFillVoxels(hit.shape.voxels, hit.hitVoxel, activeColor);
          onUpdateShapeVoxels(hit.shape.id, next, true, { generatorPainted: true });
          return;
        }

        if (activeTool === 'extrude') {
          const next = extrudeFaceVoxels(hit.shape.voxels, hit.hitVoxel, hit.localNormal);
          onUpdateShapeVoxels(hit.shape.id, next, true, { generator: null, generatorPainted: false });
          return;
        }

        const eng = engineRef.current;
        const entry = eng?.shapeEntries.get(hit.shape.id);
        if (!eng || !entry) return;

        // Strictly isolate overrides per shapeId so dragging across shapes NEVER stamps coordinates onto another shape!
        let shapeStroke = strokeRef.current.shapeStrokes.get(hit.shape.id);
        if (!shapeStroke) {
          shapeStroke = { overrides: new Map(), matOverrides: new Map(), occupancyChanged: false };
          strokeRef.current.shapeStrokes.set(hit.shape.id, shapeStroke);
        }
        const overrides = shapeStroke.overrides;
        const matOverrides = shapeStroke.matOverrides;
        const baseVoxels = hit.shape.voxels;
        const baseMaterials = hit.shape.voxelMaterials;
        const getLiveColor = (k: string): string | undefined => {
          if (overrides.has(k)) {
            const v = overrides.get(k);
            return v === null ? undefined : v;
          }
          return baseVoxels[k];
        };
        const getLiveMat = (k: string): string | null => {
          if (matOverrides.has(k)) return matOverrides.get(k) ?? null;
          return baseMaterials?.[k] ?? null;
        };

        // Pre-resolve LUT color pool once per brush step (O(1) per voxel!)
        const noisePool =
          activeTool === 'noise_paint' || activeTool === 'spray'
            ? resolveBrushColorPool(activeColor, brush, paletteHexes)
            : null;

        const offsets = getBrushOffsets(brush.size, brush.tip);
        let changed = false;
        let occupancyChanged = false;

        for (const [ox, oy, oz] of offsets) {
          const base: Vec3 = [anchor[0] + ox, anchor[1] + oy, anchor[2] + oz];
          const syms = getSymmetricCoords(base, hit.shape.pivot, brush.symmetry, brush.radialSymmetry ?? 1);

          for (const [vx, vy, vz] of syms) {
            const k = voxelKey(vx, vy, vz);
            const curr = getLiveColor(k);

            if (activeTool === 'add') {
              const curMat = getLiveMat(k);
              const matChanged = activeMatId !== null && curMat !== activeMatId;
              if (curr !== activeColor || matChanged) {
                overrides.set(k, activeColor);
                if (activeMatId !== null) matOverrides.set(k, activeMatId);
                entry.chunked.setVoxelIncremental(
                  vx, vy, vz, activeColor, false, activeMatId, activeMatId !== null
                );
                if (!curr) occupancyChanged = true;
                changed = true;
              }
            } else if (activeTool === 'erase') {
              if (curr) {
                overrides.set(k, null);
                if (getLiveMat(k) !== null) matOverrides.set(k, null);
                entry.chunked.setVoxelIncremental(vx, vy, vz, null, false);
                occupancyChanged = true;
                changed = true;
              }
            } else if (activeTool === 'paint') {
              if (baseVoxels[k] && curr) {
                const needCol = wantColor && curr !== activeColor;
                const needMat = wantMat && getLiveMat(k) !== activeMatId;
                if (needCol || needMat) {
                  if (needCol && needMat) {
                    if (entry.chunked.setVoxelIncremental(vx, vy, vz, activeColor, true, activeMatId, true)) {
                      overrides.set(k, activeColor);
                      matOverrides.set(k, activeMatId);
                      changed = true;
                    }
                  } else if (needCol) {
                    if (entry.chunked.setVoxelIncremental(vx, vy, vz, activeColor, true)) {
                      overrides.set(k, activeColor);
                      changed = true;
                    }
                  } else if (needMat) {
                    if (entry.chunked.setVoxelMaterialIncremental(vx, vy, vz, activeMatId)) {
                      matOverrides.set(k, activeMatId);
                      changed = true;
                    }
                  }
                }
              }
            } else if (activeTool === 'noise_paint') {
              if (baseVoxels[k] && curr && noisePool && noisePool.length > 0) {
                const picked = noisePool[Math.floor(Math.random() * noisePool.length)];
                if (picked !== curr || (wantMat && getLiveMat(k) !== activeMatId)) {
                  if (entry.chunked.setVoxelIncremental(vx, vy, vz, wantColor ? picked : curr, true, activeMatId, wantMat)) {
                    if (wantColor) overrides.set(k, picked);
                    if (wantMat) matOverrides.set(k, activeMatId);
                    changed = true;
                  }
                }
              }
            } else if (activeTool === 'spray') {
              if (
                baseVoxels[k] &&
                curr &&
                Math.random() <= brush.sprayDensity &&
                noisePool &&
                noisePool.length > 0
              ) {
                const picked =
                  brush.colorMode === 'custom' && brush.brushColors.length > 0
                    ? noisePool[Math.floor(Math.random() * noisePool.length)]
                    : Math.random() < 0.35
                    ? noisePool[Math.floor(Math.random() * noisePool.length)]
                    : activeColor;
                if (picked !== curr || (wantMat && getLiveMat(k) !== activeMatId)) {
                  if (entry.chunked.setVoxelIncremental(vx, vy, vz, wantColor ? picked : curr, true, activeMatId, wantMat)) {
                    if (wantColor) overrides.set(k, picked);
                    if (wantMat) matOverrides.set(k, activeMatId);
                    changed = true;
                  }
                }
              }
            } else if (activeTool === 'shade') {
              if (baseVoxels[k] && curr) {
                const mode = altKey
                  ? brush.shadeMode === 'lighten'
                    ? 'darken'
                    : 'lighten'
                  : brush.shadeMode;
                const shaded = shadeColorPainterly(curr, mode, brush.shadeStrength);
                if (shaded !== curr) {
                  if (entry.chunked.setVoxelIncremental(vx, vy, vz, shaded, true)) {
                    overrides.set(k, shaded);
                    changed = true;
                  }
                }
              }
            }
          }
        }

        if (changed) {
          if (occupancyChanged) {
            shapeStroke.occupancyChanged = true;
            markShadowsDirty();
          }
          entry.chunked.flushDirtyChunks();
          eng.requestRender();
        }
      };

      const updateBoxDragVisual = () => {
        const eng = engineRef.current;
        const st = strokeRef.current;
        if (!eng || !st.boxDragStart || !st.boxDragCurrent || !st.boxDragShapeId) {
          if (eng) eng.boxDragMesh.visible = false;
          return;
        }
        const shape = propsRef.current.shapes.find((s) => s.id === st.boxDragShapeId);
        const entry = eng.shapeEntries.get(st.boxDragShapeId);
        if (!shape || !entry) return;

        const minX = Math.min(st.boxDragStart[0], st.boxDragCurrent[0]);
        const maxX = Math.max(st.boxDragStart[0], st.boxDragCurrent[0]);
        const minY = Math.min(st.boxDragStart[1], st.boxDragCurrent[1]);
        const maxY = Math.max(st.boxDragStart[1], st.boxDragCurrent[1]);
        const minZ = Math.min(st.boxDragStart[2], st.boxDragCurrent[2]);
        const maxZ = Math.max(st.boxDragStart[2], st.boxDragCurrent[2]);

        const sx = maxX - minX + 1;
        const sy = maxY - minY + 1;
        const sz = maxZ - minZ + 1;
        const cx = (minX + maxX + 1) / 2 - shape.pivot[0];
        const cy = (minY + maxY + 1) / 2 - shape.pivot[1];
        const cz = (minZ + maxZ + 1) / 2 - shape.pivot[2];

        const currentTool = propsRef.current.activeTool;

        if (currentTool === 'box_drag') {
          // Position boxDragMesh inside shape world transform
          eng.boxDragMesh.visible = true;
          eng.shapeDragPreviewGroup.visible = false;
          eng.boxDragMesh.scale.set(
            sx * entry.group.scale.x,
            sy * entry.group.scale.y,
            sz * entry.group.scale.z
          );
          _vec3A.set(cx, cy, cz).applyMatrix4(entry.group.matrixWorld);
          eng.boxDragMesh.position.copy(_vec3A);
          eng.boxDragMesh.rotation.copy(entry.group.rotation);
          (eng.boxDragMesh.material as THREE.MeshBasicMaterial).color.set(propsRef.current.activeColor);
        } else {
          eng.boxDragMesh.visible = false;
          const pts =
            currentTool === 'line_drag'
              ? generateLineVoxels(st.boxDragStart, st.boxDragCurrent, 4096)
              : currentTool === 'cylinder_drag'
              ? generateCylinderDragVoxels(st.boxDragStart, st.boxDragCurrent, false, 4096)
              : generateSphereDragVoxels(st.boxDragStart, st.boxDragCurrent, false, 4096);
          eng.shapeDragPreviewGroup.position.copy(entry.group.position);
          eng.shapeDragPreviewGroup.rotation.copy(entry.group.rotation);
          eng.shapeDragPreviewGroup.scale.copy(entry.group.scale);
          eng.shapeDragPreviewGroup.visible = true;
          (eng.shapeDragPreviewMesh.material as THREE.MeshBasicMaterial).color.set(
            propsRef.current.activeColor
          );
          const [px, py, pz] = shape.pivot;
          const count = Math.min(4096, pts.length);
          for (let i = 0; i < count; i++) {
            const [vx, vy, vz] = pts[i];
            _mat4.makeTranslation(vx + 0.5 - px, vy + 0.5 - py, vz + 0.5 - pz);
            eng.shapeDragPreviewMesh.setMatrixAt(i, _mat4);
          }
          eng.shapeDragPreviewMesh.count = count;
          eng.shapeDragPreviewMesh.instanceMatrix.needsUpdate = true;
        }
        eng.requestRender();
      };

      let pointerDownPos = { x: 0, y: 0 };
      let lastReportedHoverKey = '';
      const activePointers = new Set<number>();
      let boxSelectActive = false;

      const finishActiveStroke = () => {
        const eng = engineRef.current;
        if (!eng || !strokeRef.current.active) return;
        const { activeTool, activeColor, onUpdateShapeVoxels, onBatchUpdateShapeVoxels } =
          propsRef.current;
        controls.enabled = true;

        if (
          (activeTool === 'box_drag' ||
            activeTool === 'line_drag' ||
            activeTool === 'cylinder_drag' ||
            activeTool === 'sphere_drag') &&
          strokeRef.current.boxDragStart &&
          strokeRef.current.boxDragCurrent &&
          strokeRef.current.boxDragShapeId
        ) {
          const shape = propsRef.current.shapes.find(
            (s) => s.id === strokeRef.current.boxDragShapeId
          );
          if (shape && !shape.locked) {
            const s0 = strokeRef.current.boxDragStart;
            const s1 = strokeRef.current.boxDragCurrent;
            const next = { ...shape.voxels };
            if (activeTool === 'box_drag') {
              const minX = Math.min(s0[0], s1[0]);
              const maxX = Math.max(s0[0], s1[0]);
              const minY = Math.min(s0[1], s1[1]);
              const maxY = Math.max(s0[1], s1[1]);
              const minZ = Math.min(s0[2], s1[2]);
              const maxZ = Math.max(s0[2], s1[2]);
              let count = 0;
              for (let x = minX; x <= maxX && count < 12000; x++) {
                for (let y = minY; y <= maxY && count < 12000; y++) {
                  for (let z = minZ; z <= maxZ && count < 12000; z++) {
                    next[voxelKey(x, y, z)] = activeColor;
                    count++;
                  }
                }
              }
            } else {
              const pts =
                activeTool === 'line_drag'
                  ? generateLineVoxels(s0, s1)
                  : activeTool === 'cylinder_drag'
                  ? generateCylinderDragVoxels(s0, s1)
                  : generateSphereDragVoxels(s0, s1);
              for (const [x, y, z] of pts) {
                next[voxelKey(x, y, z)] = activeColor;
              }
            }
            onUpdateShapeVoxels(shape.id, next, true, {
              generator: null,
              generatorPainted: false,
            });
          }
          eng.boxDragMesh.visible = false;
          eng.shapeDragPreviewMesh.count = 0;
          eng.shapeDragPreviewGroup.visible = false;
          strokeRef.current.boxDragStart = null;
          strokeRef.current.boxDragCurrent = null;
          strokeRef.current.boxDragShapeId = null;
          eng.requestRender();
        } else if (strokeRef.current.shapeStrokes.size > 0) {
          const isGeometrySculpt = activeTool === 'add' || activeTool === 'erase';
          const meta = isGeometrySculpt
            ? { generator: null, generatorPainted: false }
            : { generatorPainted: true };

          const batchUpdates: Array<{
            id: string;
            nextVoxels: Record<string, string>;
            meta: {
              generator?: ShapeGeneratorParams | null;
              generatorPainted?: boolean;
              nextVoxelMaterials?: Record<string, string>;
              delta?: VoxelStrokeDelta;
            };
          }> = [];

          for (const [shapeId, st] of strokeRef.current.shapeStrokes.entries()) {
            if (st.overrides.size === 0 && st.matOverrides.size === 0) continue;
            const shape = propsRef.current.shapes.find((s) => s.id === shapeId);
            const entry = eng.shapeEntries.get(shapeId);
            if (!shape) continue;

            const hasColorChanges = st.overrides.size > 0;
            const next: Record<string, string> = hasColorChanges ? { ...shape.voxels } : shape.voxels;
            const prevVoxelsDelta: Record<string, string | null> = {};
            const nextVoxelsDelta: Record<string, string | null> = {};
            let appliedAny = false;

            if (hasColorChanges) {
              for (const [k, val] of st.overrides.entries()) {
                const prevVal = shape.voxels[k] ?? null;
                if (val === null) {
                  if (isGeometrySculpt && next[k] !== undefined) {
                    delete next[k];
                    prevVoxelsDelta[k] = prevVal;
                    nextVoxelsDelta[k] = null;
                    appliedAny = true;
                  }
                } else {
                  if (!isGeometrySculpt && !shape.voxels[k]) continue;
                  next[k] = val;
                  prevVoxelsDelta[k] = prevVal;
                  nextVoxelsDelta[k] = val;
                  appliedAny = true;
                }
              }
            }

            let nextMaterials: Record<string, string> | undefined = shape.voxelMaterials;
            let prevMatsDelta: Record<string, string | null> | undefined;
            let nextMatsDelta: Record<string, string | null> | undefined;
            if (st.matOverrides.size > 0) {
              const baseM = shape.voxelMaterials ? { ...shape.voxelMaterials } : {};
              prevMatsDelta = {};
              nextMatsDelta = {};
              let matApplied = false;
              for (const [k, mId] of st.matOverrides.entries()) {
                if (!isGeometrySculpt && !next[k]) continue;
                const prevM = shape.voxelMaterials?.[k] ?? null;
                if (mId === null) {
                  if (baseM[k] !== undefined) {
                    delete baseM[k];
                    prevMatsDelta[k] = prevM;
                    nextMatsDelta[k] = null;
                    matApplied = true;
                  }
                } else {
                  baseM[k] = mId;
                  prevMatsDelta[k] = prevM;
                  nextMatsDelta[k] = mId;
                  matApplied = true;
                }
              }
              if (matApplied) {
                nextMaterials = Object.keys(baseM).length > 0 ? baseM : undefined;
                appliedAny = true;
              }
            }

            if (!appliedAny) continue;

            const delta: VoxelStrokeDelta = {
              shapeId,
              prevVoxels: prevVoxelsDelta,
              nextVoxels: nextVoxelsDelta,
              ...(prevMatsDelta ? { prevMaterials: prevMatsDelta, nextMaterials: nextMatsDelta } : {}),
              prevGenerator: shape.generator ?? null,
              nextGenerator: isGeometrySculpt ? null : shape.generator ?? null,
              prevGeneratorPainted: Boolean(shape.generatorPainted),
              nextGeneratorPainted: isGeometrySculpt ? false : true,
            };

            if (entry) {
              entry.preSyncedVoxelsRef = next;
              entry.preSyncedMaterialsRef = nextMaterials ?? null;
              if (st.occupancyChanged) {
                entry.selectionBox.geometry.dispose();
                entry.selectionBox.geometry = createSelectionBoxGeometryFromBox(entry.chunked.localBoundsBox);
              }
            }
            batchUpdates.push({
              id: shapeId,
              nextVoxels: next,
              meta: {
                ...meta,
                nextVoxelMaterials: nextMaterials,
                delta,
              },
            });
          }

          if (batchUpdates.length === 1) {
            onUpdateShapeVoxels(
              batchUpdates[0].id,
              batchUpdates[0].nextVoxels,
              true,
              batchUpdates[0].meta
            );
          } else if (batchUpdates.length > 1) {
            if (onBatchUpdateShapeVoxels) {
              onBatchUpdateShapeVoxels(batchUpdates);
            } else {
              for (const u of batchUpdates) {
                onUpdateShapeVoxels(u.id, u.nextVoxels, true, u.meta);
              }
            }
          }
        }

        strokeRef.current.active = false;
        strokeRef.current.shapeStrokes.clear();
        strokeRef.current.lastKey = '';
      };

      let leftAltDown = false;
      let pointerDownLeftAlt = false;

      const onKeyDownAlt = (e: KeyboardEvent) => {
        if (e.code === 'AltLeft') {
          leftAltDown = true;
        }
      };
      const onKeyUpAlt = (e: KeyboardEvent) => {
        if (e.code === 'AltLeft') {
          leftAltDown = false;
        }
      };
      const onWindowBlurAlt = () => {
        leftAltDown = false;
        pointerDownLeftAlt = false;
      };

      const onPointerDown = (e: PointerEvent) => {
        activePointers.add(e.pointerId);

        // Multi-touch gesture (pinch-to-zoom / 2-finger pan): immediately yield to OrbitControls!
        if (activePointers.size >= 2) {
          if (strokeRef.current.active) {
            finishActiveStroke();
          }
          controls.enabled = true;
          return;
        }

        if (e.button !== 0) return; // Right/Middle reserved for Orbit/Pan
        const isLeftAltClick = leftAltDown;
        if (e.altKey && !isLeftAltClick) return; // Allow Right Alt / system Alt combos through

        const eng = engineRef.current;
        if (!eng) return;

        // Left Alt + Click always multi-selects shapes without painting or orbiting
        if (isLeftAltClick) {
          e.preventDefault();
          pointerDownLeftAlt = true;
          pointerDownPos = { x: e.clientX, y: e.clientY };
          return;
        }
        pointerDownLeftAlt = false;

        // Safety: ensure OrbitControls can never remain stuck disabled after a tool/selection change
        if (!eng.transformControls.dragging && !strokeRef.current.active) {
          controls.enabled = true;
        }

        // If Touch Orbit Lock is active on mobile, let OrbitControls handle 1-finger camera orbit
        if (propsRef.current.touchOrbitLock) {
          pointerDownPos = { x: e.clientX, y: e.clientY };
          return;
        }

        // If hovering over TransformControls gizmo axis, let TransformControls handle it
        if (eng.transformControls.axis !== null) return;

        pointerDownPos = { x: e.clientX, y: e.clientY };
        const { activeTool, onSelectShape } = propsRef.current;

        if (activeTool === 'select') {
          return; // Handle selection on pointerUp if not orbiting
        }

        if (activeTool === 'box_select') {
          controls.enabled = false;
          boxSelectActive = true;
          setBoxSelectRect({ x: e.clientX, y: e.clientY, w: 0, h: 0 });
          return;
        }

        if (activeTool === 'measure') {
          const hit = raycastVoxels(e, true);
          if (hit) {
            const ox = Math.round(hit.shape.position[0] - hit.shape.pivot[0]);
            const oy = Math.round(hit.shape.position[1] - hit.shape.pivot[1]);
            const oz = Math.round(hit.shape.position[2] - hit.shape.pivot[2]);
            const wc: Vec3 = [hit.hitVoxel[0] + ox, hit.hitVoxel[1] + oy, hit.hitVoxel[2] + oz];
            propsRef.current.onMeasurePoint?.(wc, hit.shape.name);
          }
          return;
        }

        if (activeTool === 'magic_wand') {
          const hit = raycastVoxels(e, false);
          if (hit) {
            const keys = selectVoxelsByColor(
              hit.shape.voxels,
              hit.hitVoxel,
              propsRef.current.magicWandMode || 'connected',
              propsRef.current.magicWandTolerance ?? 0.08
            );
            propsRef.current.onSelectShape(hit.shape.id, false);
            propsRef.current.onSubSelect?.({ shapeId: hit.shape.id, keys });
          } else {
            propsRef.current.onSubSelect?.(null);
          }
          return;
        }

        if (activeTool === 'stamp') {
          const stamp = propsRef.current.activeStamp;
          if (!stamp) return;
          const hit = raycastVoxels(e, true);
          if (hit && !hit.shape.locked) {
            const next = stampVoxelsAtSurface(
              hit.shape.voxels,
              stamp.voxels,
              hit.placeVoxel,
              hit.localNormal
            );
            propsRef.current.onUpdateShapeVoxels(hit.shape.id, next, true, {
              generator: null,
              generatorPainted: false,
            });
          }
          return;
        }

        if (
          activeTool === 'box_drag' ||
          activeTool === 'line_drag' ||
          activeTool === 'cylinder_drag' ||
          activeTool === 'sphere_drag'
        ) {
          const hit = raycastVoxels(e, true);
          if (hit && !hit.shape.locked) {
            controls.enabled = false;
            strokeRef.current.active = true;
            strokeRef.current.boxDragShapeId = hit.shape.id;
            strokeRef.current.boxDragStart = hit.placeVoxel;
            strokeRef.current.boxDragCurrent = hit.placeVoxel;
            onSelectShape(hit.shape.id, false);
            updateBoxDragVisual();
          }
          return;
        }

        const allowGround = activeTool === 'add';
        const hit = raycastVoxels(e, allowGround);
        if (hit) {
          if (activeTool === 'eyedropper' || activeTool === 'bucket' || activeTool === 'extrude') {
            applyBrushAtHit(hit, e.shiftKey);
            return;
          }
          controls.enabled = false;
          strokeRef.current.active = true;
          strokeRef.current.shapeStrokes.clear();
          strokeRef.current.lastKey = '';
          if (!propsRef.current.selectedShapeIds.includes(hit.shape.id)) {
            onSelectShape(hit.shape.id, false);
          }
          applyBrushAtHit(hit, e.shiftKey);
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        const eng = engineRef.current;
        if (!eng) return;

        if (boxSelectActive) {
          const x = Math.min(pointerDownPos.x, e.clientX);
          const y = Math.min(pointerDownPos.y, e.clientY);
          const w = Math.abs(e.clientX - pointerDownPos.x);
          const h = Math.abs(e.clientY - pointerDownPos.y);
          setBoxSelectRect({ x, y, w, h });
          return;
        }

        // Ignore brush painting & hover while pinch-zooming or in touch orbit mode
        if (activePointers.size >= 2 || propsRef.current.touchOrbitLock) return;

        const now = performance.now();
        if (!strokeRef.current.active) {
          if (now - lastHoverTime < 24) return;
        }
        lastHoverTime = now;

        const { activeTool, onHoverCoordChange } = propsRef.current;

        // In Select mode with no hover coordinate readout, skip hover raycasts entirely
        if (activeTool === 'select' && !strokeRef.current.active && !onHoverCoordChange) {
          return;
        }

        if (
          strokeRef.current.active &&
          (activeTool === 'box_drag' ||
            activeTool === 'line_drag' ||
            activeTool === 'cylinder_drag' ||
            activeTool === 'sphere_drag')
        ) {
          const hit = raycastVoxels(e, true);
          if (hit && hit.shape.id === strokeRef.current.boxDragShapeId) {
            strokeRef.current.boxDragCurrent = hit.placeVoxel;
            updateBoxDragVisual();
          }
          return;
        }

        // Skip hover raycast on touch when not actively drawing
        if (e.pointerType === 'touch' && !strokeRef.current.active) return;

        const allowGround =
          activeTool === 'add' ||
          activeTool === 'box_drag' ||
          activeTool === 'line_drag' ||
          activeTool === 'cylinder_drag' ||
          activeTool === 'sphere_drag' ||
          activeTool === 'stamp';
        const hit = raycastVoxels(e, allowGround);

        if (onHoverCoordChange) {
          if (hit) {
            const c = activeTool === 'add' ? hit.placeVoxel : hit.hitVoxel;
            const hk = `${hit.shape.id}:${c[0]},${c[1]},${c[2]}`;
            if (hk !== lastReportedHoverKey) {
              lastReportedHoverKey = hk;
              onHoverCoordChange({ shapeName: hit.shape.name, coord: c });
            }
          } else if (lastReportedHoverKey !== '') {
            lastReportedHoverKey = '';
            onHoverCoordChange(null);
          }
        }

        if (strokeRef.current.active && hit) {
          applyBrushAtHit(hit, e.shiftKey);
        }

        updateGhostPreview(hit);
      };

      const onPointerUp = (e: PointerEvent) => {
        activePointers.delete(e.pointerId);
        const eng = engineRef.current;
        if (!eng) return;
        const { activeTool, onSelectShape } = propsRef.current;

        if (boxSelectActive) {
          boxSelectActive = false;
          controls.enabled = true;
          const rect = renderer.domElement.getBoundingClientRect();
          const minX = Math.min(pointerDownPos.x, e.clientX) - rect.left;
          const maxX = Math.max(pointerDownPos.x, e.clientX) - rect.left;
          const minY = Math.min(pointerDownPos.y, e.clientY) - rect.top;
          const maxY = Math.max(pointerDownPos.y, e.clientY) - rect.top;
          setBoxSelectRect(null);

          if (maxX - minX > 4 && maxY - minY > 4) {
            const matched: string[] = [];
            for (const s of propsRef.current.shapes) {
              if (!s.visible) continue;
              const entry = eng.shapeEntries.get(s.id);
              if (!entry || entry.chunked.localBoundsBox.isEmpty()) continue;
              _box3.copy(entry.chunked.localBoundsBox).translate(entry.group.position);
              const center = new THREE.Vector3();
              _box3.getCenter(center).project(eng.activeCamera);
              if (center.z < -1 || center.z > 1) continue;
              const sx = (center.x * 0.5 + 0.5) * rect.width;
              const sy = (-center.y * 0.5 + 0.5) * rect.height;
              if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
                matched.push(s.id);
              }
            }
            propsRef.current.onBoxSelectShapes?.(matched);
          }
          return;
        }

        // Left Alt + Click anywhere in the viewport toggles multi-selection on the clicked shape
        if (pointerDownLeftAlt && e.button === 0 && activePointers.size === 0) {
          pointerDownLeftAlt = false;
          const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
          const tapSlop = e.pointerType === 'touch' ? 10 : 6;
          if (moved < tapSlop) {
            const hit = raycastVoxels(e, false);
            if (hit) {
              onSelectShape(hit.shape.id, true);
            }
          }
          return;
        }

        if (
          (activeTool === 'select' || propsRef.current.touchOrbitLock) &&
          e.button === 0 &&
          eng.transformControls.axis === null &&
          activePointers.size === 0
        ) {
          const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
          const tapSlop = e.pointerType === 'touch' ? 10 : 5;
          if (moved < tapSlop && activeTool === 'select') {
            const hit = raycastVoxels(e, false);
            const additive = e.shiftKey || leftAltDown;
            if (hit) {
              onSelectShape(hit.shape.id, additive);
            } else if (!additive) {
              onSelectShape(null, false);
            }
          }
          return;
        }

        if (strokeRef.current.active) {
          finishActiveStroke();
        }
      };

      const onPointerCancel = (e: PointerEvent) => {
        activePointers.delete(e.pointerId);
        if (strokeRef.current.active) {
          finishActiveStroke();
        }
        controls.enabled = true;
      };

      const onPointerLeave = () => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.ghostMesh.count = 0;
        eng.ghostGroup.visible = false;
        if (lastReportedHoverKey !== '') {
          lastReportedHoverKey = '';
          propsRef.current.onHoverCoordChange?.(null);
        }
        eng.requestRender();
      };

      const preventCanvasDrag = (e: Event) => {
        e.preventDefault();
      };

      const canvas = renderer.domElement;
      canvas.style.touchAction = 'none';
      canvas.addEventListener('dragstart', preventCanvasDrag);
      canvas.addEventListener('selectstart', preventCanvasDrag);
      canvas.addEventListener('contextmenu', preventCanvasDrag);
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
      canvas.addEventListener('pointerleave', onPointerLeave);
      window.addEventListener('keydown', onKeyDownAlt);
      window.addEventListener('keyup', onKeyUpAlt);
      window.addEventListener('blur', onWindowBlurAlt);

      // WebGL context safety
      const onContextLost = (ev: Event) => {
        ev.preventDefault();
        setWebglLost(true);
      };
      const onContextRestored = () => {
        setWebglLost(false);
        requestRender();
      };
      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);

      // Responsive ResizeObserver
      const resizeObserver = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (!rect || rect.width < 2 || rect.height < 2) return;
        const w = Math.floor(rect.width);
        const h = Math.floor(rect.height);
        const asp = w / h;

        perspCamera.aspect = asp;
        perspCamera.updateProjectionMatrix();

        const half = 14;
        orthoCamera.left = -half * asp;
        orthoCamera.right = half * asp;
        orthoCamera.top = half;
        orthoCamera.bottom = -half;
        orthoCamera.updateProjectionMatrix();

        renderer.setSize(w, h, false);
        if (composer) {
          composer.setSize(w, h);
        }
        requestRender();
      });
      resizeObserver.observe(container);

      // Keep reference to grid builder on scene userData for lighting switches
      scene.userData.rebuildGrid = buildGrid;

      if (!isSoftwareGl) {
        renderer.compile(scene, perspCamera);
      }
      requestRender();

      return () => {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        canvas.removeEventListener('dragstart', preventCanvasDrag);
        canvas.removeEventListener('selectstart', preventCanvasDrag);
        canvas.removeEventListener('contextmenu', preventCanvasDrag);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerCancel);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        window.removeEventListener('keydown', onKeyDownAlt);
        window.removeEventListener('keyup', onKeyUpAlt);
        window.removeEventListener('blur', onWindowBlurAlt);
        canvas.removeEventListener('webglcontextlost', onContextLost);
        canvas.removeEventListener('webglcontextrestored', onContextRestored);

        transformControls.dispose();
        controls.dispose();
        bevelTex.dispose();
        envRT.dispose();
        floorGeo.dispose();
        floorMat.dispose();
        ghostBoxGeo.dispose();
        ghostMat.dispose();
        boxDragGeo.dispose();
        boxDragMat.dispose();
        sliceGuideGeo.dispose();
        sliceGuideMat.dispose();
        subSelectMat.dispose();
        shapeDragPreviewMat.dispose();
        mirrorPlaneGeo.dispose();
        (mirrorXMesh.material as THREE.Material).dispose();
        (mirrorYMesh.material as THREE.Material).dispose();
        (mirrorZMesh.material as THREE.Material).dispose();
        if (engineRef.current?.skyTexture) engineRef.current.skyTexture.dispose();
        if (engineRef.current?.customEnvTexture) engineRef.current.customEnvTexture.dispose();
        if (composer) composer.dispose();
        blueprintTexCache.forEach((v) => v.tex.dispose());
        blueprintTexCache.clear();

        for (const entry of shapeEntries.values()) {
          entry.chunked.dispose();
          entry.material.dispose();
          entry.edgeMaterial.dispose();
          entry.selectionBox.geometry.dispose();
          (entry.selectionBox.material as THREE.Material).dispose();
        }
        shapeEntries.clear();
        for (const mat of materialCache.values()) {
          mat.dispose();
        }
        materialCache.clear();

        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        engineRef.current = null;
      };
    }, []);

    // ============================================================
    // 2. Sync Shapes -> Chunked Greedy Three.js Meshes
    // ============================================================
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;

      const { shapes, viewportSettings, modelMaterials } = props;
      const selectedSet = new Set(propsRef.current.selectedShapeIds);
      const seen = new Set<string>();
      let shadowsNeedUpdate = false;
      const activeClipPlane = props.slice?.enabled ? eng.clipPlane : null;

      const buildMaterialResolver = (shape: VoxelShape): MaterialSlotResolver => ({
        getMaterialForId: (materialId) => {
          const spec = resolveVoxelMaterial(
            materialId,
            propsRef.current.modelMaterials,
            shape.finish,
            shape.materialOverrides
          );
          const key = `${materialKey(spec)}|${activeClipPlane ? 'clip' : 'noclip'}`;
          let cached = eng.materialCache.get(key);
          if (!cached) {
            cached = new THREE.MeshPhysicalMaterial({
              vertexColors: true,
              bumpMap: eng.bevelTex,
            });
            applyVoxelMaterialToThree(cached, spec, activeClipPlane);
            eng.materialCache.set(key, cached);
          }
          return cached;
        },
        isTransparentId: (materialId) => {
          const spec = resolveVoxelMaterial(
            materialId,
            propsRef.current.modelMaterials,
            shape.finish,
            shape.materialOverrides
          );
          return isTransparentMaterial(spec);
        },
      });

      for (const shape of shapes) {
        seen.add(shape.id);
        const pivotKey = `${shape.pivot[0]},${shape.pivot[1]},${shape.pivot[2]}`;
        const ovKey = overridesKeyOf(shape.materialOverrides);
        let entry = eng.shapeEntries.get(shape.id);

        if (!entry) {
          const group = new THREE.Group();
          const baseSpec = getBaseMaterialForFinish(shape.finish, shape.materialOverrides);
          const material = new THREE.MeshPhysicalMaterial({
            vertexColors: true,
            bumpMap: eng.bevelTex,
          });
          applyVoxelMaterialToThree(material, baseSpec, activeClipPlane);
          const edgeMaterial = new THREE.LineBasicMaterial({
            color: 0x0b0d11,
            transparent: true,
            opacity: 0.28,
            clippingPlanes: activeClipPlane ? [activeClipPlane] : [],
          });
          const chunked = new ChunkedVoxelMesh(shape.id, group, material, edgeMaterial);
          chunked.setMaterialResolver(buildMaterialResolver(shape));
          chunked.setBaseMaterial(material, isTransparentMaterial(baseSpec));
          chunked.rebuildFromVoxels(
            shape.voxels,
            shape.pivot,
            viewportSettings.ambientOcclusion,
            viewportSettings.showVoxelEdges,
            shape.voxelMaterials
          );

          const selGeo = createSelectionBoxGeometryFromBox(chunked.localBoundsBox);
          const selMat = new THREE.LineBasicMaterial({
            color: 0x4f86f7,
            transparent: true,
            opacity: 0.85,
          });
          const selectionBox = new THREE.LineSegments(selGeo, selMat);
          selectionBox.visible = false;

          group.add(selectionBox);
          eng.shapesRoot.add(group);

          entry = {
            group,
            chunked,
            material,
            edgeMaterial,
            selectionBox,
            voxelsRef: shape.voxels,
            voxelMaterialsRef: shape.voxelMaterials,
            preSyncedVoxelsRef: null,
            preSyncedMaterialsRef: undefined,
            pivotKey,
            aoEnabled: viewportSettings.ambientOcclusion,
            showEdges: viewportSettings.showVoxelEdges,
            finish: shape.finish,
            overridesKey: ovKey,
            materialsRef: modelMaterials,
          };
          eng.shapeEntries.set(shape.id, entry);
          shadowsNeedUpdate = true;
        } else {
          const preSyncedMatMatch =
            entry.preSyncedMaterialsRef === undefined ||
            (entry.preSyncedMaterialsRef ?? undefined) === shape.voxelMaterials;

          // Skip full remesh if live incremental stroke ALREADY updated GPU chunks for this exact reference!
          if (entry.preSyncedVoxelsRef === shape.voxels && preSyncedMatMatch) {
            entry.voxelsRef = shape.voxels;
            entry.voxelMaterialsRef = shape.voxelMaterials;
            entry.preSyncedVoxelsRef = null;
            entry.preSyncedMaterialsRef = undefined;
          } else if (
            entry.voxelsRef !== shape.voxels ||
            entry.voxelMaterialsRef !== shape.voxelMaterials
          ) {
            entry.chunked.setMaterialResolver(buildMaterialResolver(shape));
            entry.chunked.rebuildFromVoxels(
              shape.voxels,
              shape.pivot,
              viewportSettings.ambientOcclusion,
              viewportSettings.showVoxelEdges,
              shape.voxelMaterials
            );
            entry.selectionBox.geometry.dispose();
            entry.selectionBox.geometry = createSelectionBoxGeometryFromBox(entry.chunked.localBoundsBox);
            entry.voxelsRef = shape.voxels;
            entry.voxelMaterialsRef = shape.voxelMaterials;
            entry.pivotKey = pivotKey;
            entry.aoEnabled = viewportSettings.ambientOcclusion;
            entry.showEdges = viewportSettings.showVoxelEdges;
            shadowsNeedUpdate = true;
          } else {
            if (entry.pivotKey !== pivotKey) {
              entry.chunked.setPivot(shape.pivot);
              entry.selectionBox.geometry.dispose();
              entry.selectionBox.geometry = createSelectionBoxGeometryFromBox(entry.chunked.localBoundsBox);
              entry.pivotKey = pivotKey;
              shadowsNeedUpdate = true;
            }
            if (entry.aoEnabled !== viewportSettings.ambientOcclusion) {
              entry.chunked.setAOEnabled(viewportSettings.ambientOcclusion);
              entry.aoEnabled = viewportSettings.ambientOcclusion;
            }
            if (entry.showEdges !== viewportSettings.showVoxelEdges) {
              entry.chunked.setShowEdges(viewportSettings.showVoxelEdges);
              entry.showEdges = viewportSettings.showVoxelEdges;
            }
          }

          if (entry.finish !== shape.finish || entry.overridesKey !== ovKey) {
            const baseSpec = getBaseMaterialForFinish(shape.finish, shape.materialOverrides);
            applyVoxelMaterialToThree(entry.material, baseSpec, activeClipPlane);
            entry.chunked.setBaseMaterial(entry.material, isTransparentMaterial(baseSpec));
            entry.finish = shape.finish;
            entry.overridesKey = ovKey;
          }
          if (entry.materialsRef !== modelMaterials) {
            entry.chunked.setMaterialResolver(buildMaterialResolver(shape));
            entry.chunked.refreshCustomMaterialBindings();
            entry.materialsRef = modelMaterials;
          }
        }

        // Sync visibility
        if (entry.group.visible !== shape.visible) {
          entry.group.visible = shape.visible;
          shadowsNeedUpdate = true;
        }

        const isSelected = selectedSet.has(shape.id);
        entry.selectionBox.visible = isSelected && viewportSettings.showBoundingBox && shape.visible;

        // Sync transform (skip overriding while TransformControls is actively dragging this shape)
        if (!eng.draggingShapeIdsRef.current.has(shape.id)) {
          const tx = Math.round(shape.position[0]);
          const ty = Math.round(shape.position[1]);
          const tz = Math.round(shape.position[2]);
          if (
            entry.group.position.x !== tx ||
            entry.group.position.y !== ty ||
            entry.group.position.z !== tz
          ) {
            entry.group.position.set(tx, ty, tz);
            shadowsNeedUpdate = true;
          }
          entry.group.rotation.set(0, 0, 0, 'XYZ');
          entry.group.scale.set(1, 1, 1);
        }
      }

      // Remove deleted shapes
      for (const [id, entry] of eng.shapeEntries.entries()) {
        if (!seen.has(id)) {
          if (eng.draggingShapeIdsRef.current.has(id)) {
            eng.transformControls.detach();
          }
          eng.shapesRoot.remove(entry.group);
          entry.chunked.dispose();
          entry.material.dispose();
          entry.edgeMaterial.dispose();
          entry.selectionBox.geometry.dispose();
          (entry.selectionBox.material as THREE.Material).dispose();
          eng.shapeEntries.delete(id);
          shadowsNeedUpdate = true;
        }
      }

      if (shadowsNeedUpdate) eng.markShadowsDirty();
      eng.requestRender();
    }, [
      props.shapes,
      props.modelMaterials,
      props.viewportSettings.ambientOcclusion,
      props.viewportSettings.showVoxelEdges,
    ]);

    // Lightweight selection-only effect (O(shapes) visibility toggle — zero mesh/material work!)
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const selectedSet = new Set(props.selectedShapeIds);
      const showBox = props.viewportSettings.showBoundingBox;
      for (const shape of props.shapes) {
        const entry = eng.shapeEntries.get(shape.id);
        if (!entry) continue;
        const nextVis = selectedSet.has(shape.id) && showBox && shape.visible;
        if (entry.selectionBox.visible !== nextVis) {
          entry.selectionBox.visible = nextVis;
        }
      }
      eng.requestRender();
    }, [props.selectedShapeIds, props.viewportSettings.showBoundingBox, props.shapes]);

    // ============================================================
    // 3. Sync TransformControls Attachment, Mode & Snapping
    // ============================================================
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;

      const selSet = new Set(props.selectedShapeIds);
      const activeSelected = props.shapes.filter(
        (s) => selSet.has(s.id) && s.visible && !s.locked && eng.shapeEntries.has(s.id)
      );

      if (props.activeTool === 'select' && activeSelected.length > 0) {
        if (!eng.transformControls.dragging) {
          if (activeSelected.length === 1) {
            const p = activeSelected[0].position;
            eng.gizmoProxy.position.set(Math.round(p[0]), Math.round(p[1]), Math.round(p[2]));
          } else {
            let minX = Infinity;
            let minY = Infinity;
            let minZ = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;
            let maxZ = -Infinity;
            for (const s of activeSelected) {
              const e = eng.shapeEntries.get(s.id);
              if (!e) continue;
              const b = e.chunked.localBoundsBox;
              const ox = Math.round(s.position[0]);
              const oy = Math.round(s.position[1]);
              const oz = Math.round(s.position[2]);
              if (b.isEmpty()) {
                if (ox < minX) minX = ox;
                if (oy < minY) minY = oy;
                if (oz < minZ) minZ = oz;
                if (ox > maxX) maxX = ox;
                if (oy > maxY) maxY = oy;
                if (oz > maxZ) maxZ = oz;
              } else {
                if (b.min.x + ox < minX) minX = b.min.x + ox;
                if (b.min.y + oy < minY) minY = b.min.y + oy;
                if (b.min.z + oz < minZ) minZ = b.min.z + oz;
                if (b.max.x + ox > maxX) maxX = b.max.x + ox;
                if (b.max.y + oy > maxY) maxY = b.max.y + oy;
                if (b.max.z + oz > maxZ) maxZ = b.max.z + oz;
              }
            }
            eng.gizmoProxy.position.set(
              Math.round((minX + maxX) * 0.5),
              Math.round((minY + maxY) * 0.5),
              Math.round((minZ + maxZ) * 0.5)
            );
          }
          eng.gizmoProxy.rotation.set(0, 0, 0, 'XYZ');
          eng.gizmoProxy.scale.set(1, 1, 1);
        }
        if (eng.transformControls.object !== eng.gizmoProxy) {
          eng.transformControls.attach(eng.gizmoProxy);
        }
        eng.transformControls.setMode(props.transformMode);
        eng.transformControls.setSpace('world');
        eng.transformControls.setTranslationSnap(1);
        eng.transformControls.setRotationSnap(THREE.MathUtils.degToRad(1));
        eng.transformControls.setScaleSnap(null);
      } else {
        eng.transformControls.detach();
        if (!strokeRef.current.active) {
          eng.controls.enabled = true;
        }
      }

      // Slightly larger gizmo handles in mobile mode so thumbs can grab axes effortlessly
      eng.transformControls.setSize(props.mobileMode ? 1.15 : 0.85);

      // Update OrbitControls mouse & touch gestures depending on tool + mobile touchOrbitLock:
      // In select mode (or Touch Orbit mode): LMB / 1-finger rotates, 2-finger pinches/pans.
      // In brush modes: LMB / 1-finger paints/sculpts, RMB rotates, 2-finger STILL pinches/pans!
      if (props.activeTool === 'select' || props.touchOrbitLock) {
        eng.controls.mouseButtons = {
          LEFT: THREE.MOUSE.ROTATE,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: THREE.MOUSE.PAN,
        };
        eng.controls.touches = {
          ONE: THREE.TOUCH.ROTATE,
          TWO: THREE.TOUCH.DOLLY_PAN,
        };
      } else {
        eng.controls.mouseButtons = {
          LEFT: null as unknown as THREE.MOUSE,
          MIDDLE: THREE.MOUSE.PAN,
          RIGHT: THREE.MOUSE.ROTATE,
        };
        eng.controls.touches = {
          ONE: null as unknown as THREE.TOUCH,
          TWO: THREE.TOUCH.DOLLY_PAN,
        };
      }

      eng.requestRender();
    }, [
      props.activeTool,
      props.transformMode,
      props.selectedShapeIds,
      props.shapes,
      props.mobileMode,
      props.touchOrbitLock,
      props.viewportSettings.transformSpace,
      props.viewportSettings.snapTranslate,
      props.viewportSettings.snapRotate,
    ]);

    // ============================================================
    // 4. Sync Lighting, Grid & Camera Mode (Perspective vs Ortho)
    // ============================================================
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;

      const cfg = LIGHTING_CONFIGS[props.viewportSettings.lighting];
      const tv = props.themeViewport;
      const bgHex = tv?.override ? new THREE.Color(tv.bg).getHex() : cfg.bg;
      const majorHex = tv?.override ? new THREE.Color(tv.gridMajor).getHex() : cfg.gridMajor;
      const minorHex = tv?.override ? new THREE.Color(tv.gridMinor).getHex() : cfg.gridMinor;

      eng.scene.background = new THREE.Color(bgHex);
      eng.scene.fog = new THREE.FogExp2(bgHex, 0.0018);
      eng.keyLight.color.setHex(cfg.keyColor);
      eng.keyLight.intensity = cfg.keyInt;
      eng.hemiLight.color.setHex(cfg.hemiSky);
      eng.hemiLight.groundColor.setHex(cfg.hemiGround);
      eng.hemiLight.intensity = cfg.hemiInt;
      eng.rimLight.color.setHex(cfg.rimColor);
      eng.rimLight.intensity = cfg.rimInt;
      (eng.floorMesh.material as THREE.MeshStandardMaterial).color.setHex(
        tv?.override ? bgHex : cfg.floorColor
      );

      if (typeof eng.scene.userData.rebuildGrid === 'function') {
        eng.scene.userData.rebuildGrid(majorHex, minorHex);
      }
      eng.gridGroup.visible = props.viewportSettings.showGrid;

      // Switch perspective / ortho cleanly
      const targetCam = props.viewportSettings.orthoCamera ? eng.orthoCamera : eng.perspCamera;
      if (eng.activeCamera !== targetCam) {
        targetCam.position.copy(eng.activeCamera.position);
        targetCam.quaternion.copy(eng.activeCamera.quaternion);
        if (props.viewportSettings.orthoCamera) {
          const dist = eng.perspCamera.position.distanceTo(eng.controls.target);
          eng.orthoCamera.zoom = Math.max(0.0001, 22 / Math.max(4, dist));
          eng.orthoCamera.updateProjectionMatrix();
        }
        eng.activeCamera = targetCam;
        eng.controls.object = targetCam;
        eng.transformControls.camera = targetCam;
        eng.controls.update();
      }

      eng.requestRender();
    }, [
      props.viewportSettings.lighting,
      props.viewportSettings.showGrid,
      props.viewportSettings.orthoCamera,
      props.themeViewport?.override,
      props.themeViewport?.bg,
      props.themeViewport?.gridMajor,
      props.themeViewport?.gridMinor,
    ]);

    // ============================================================
    // 5. Sync Cross-Section Slice Mode Plane
    // ============================================================
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const slice = props.slice;
      const enabled = Boolean(slice?.enabled);

      if (enabled && slice) {
        const sign = slice.invert ? 1 : -1;
        if (slice.axis === 'x') {
          eng.clipPlane.set(new THREE.Vector3(sign, 0, 0), -sign * slice.position);
          eng.sliceGuideMesh.rotation.set(0, Math.PI / 2, 0);
          eng.sliceGuideMesh.position.set(slice.position, 20, 0);
        } else if (slice.axis === 'z') {
          eng.clipPlane.set(new THREE.Vector3(0, 0, sign), -sign * slice.position);
          eng.sliceGuideMesh.rotation.set(0, 0, 0);
          eng.sliceGuideMesh.position.set(0, 20, slice.position);
        } else {
          eng.clipPlane.set(new THREE.Vector3(0, sign, 0), -sign * slice.position);
          eng.sliceGuideMesh.rotation.set(-Math.PI / 2, 0, 0);
          eng.sliceGuideMesh.position.set(0, slice.position, 0);
        }
        eng.sliceGuideMesh.visible = true;
      } else {
        eng.sliceGuideMesh.visible = false;
      }

      for (const entry of eng.shapeEntries.values()) {
        entry.material.clippingPlanes = enabled ? [eng.clipPlane] : [];
        entry.material.side = enabled ? THREE.DoubleSide : THREE.FrontSide;
        entry.material.needsUpdate = true;
        entry.edgeMaterial.clippingPlanes = enabled ? [eng.clipPlane] : [];
        entry.edgeMaterial.needsUpdate = true;
      }
      for (const mat of eng.materialCache.values()) {
        mat.clippingPlanes = enabled ? [eng.clipPlane] : [];
        mat.side = enabled ? THREE.DoubleSide : THREE.FrontSide;
        mat.needsUpdate = true;
      }

      eng.requestRender();
    }, [props.slice?.enabled, props.slice?.axis, props.slice?.position, props.slice?.invert]);

    // ============================================================
    // 6. Sync Reference Image Blueprint Planes
    // ============================================================
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;

      while (eng.blueprintsGroup.children.length > 0) {
        const child = eng.blueprintsGroup.children.pop() as THREE.Mesh;
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }

      const list = props.blueprints || [];
      if (list.length === 0) {
        eng.requestRender();
        return;
      }

      const loader = new THREE.TextureLoader();

      const buildPlane = (bp: ReferenceBlueprint, tex: THREE.Texture, aspect: number) => {
        const h = Math.max(2, bp.scale);
        const w = h * aspect;
        const geo = new THREE.PlaneGeometry(w, h);
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: Math.max(0.05, Math.min(1, bp.opacity)),
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        if (bp.axis === 'front') {
          mesh.rotation.set(0, 0, 0);
          mesh.position.set(bp.offsetX, bp.offsetY + h / 2, bp.offsetZ);
        } else if (bp.axis === 'side') {
          mesh.rotation.set(0, Math.PI / 2, 0);
          mesh.position.set(bp.offsetX, bp.offsetY + h / 2, bp.offsetZ);
        } else {
          mesh.rotation.set(-Math.PI / 2, 0, 0);
          mesh.position.set(bp.offsetX, bp.offsetY + 0.04, bp.offsetZ);
        }
        mesh.renderOrder = 2;
        eng.blueprintsGroup.add(mesh);
      };

      for (const bp of list) {
        if (!bp.visible || !bp.dataUrl) continue;
        const cached = eng.blueprintTexCache.get(bp.dataUrl);
        if (cached) {
          buildPlane(bp, cached.tex, cached.aspect);
        } else {
          loader.load(bp.dataUrl, (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            const img = tex.image as HTMLImageElement | undefined;
            const aspect = img && img.height > 0 ? img.width / img.height : 1;
            eng.blueprintTexCache.set(bp.dataUrl, { tex, aspect });
            if (engineRef.current) {
              buildPlane(bp, tex, aspect);
              engineRef.current.requestRender();
            }
          });
        }
      }

      eng.requestRender();
    }, [props.blueprints]);

    // ============================================================
    // 7. Sync Render Studio (Sun Angle, Sky Gradient, Bloom, Emissive Lights)
    // ============================================================
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const rs = props.renderStudio;
      eng.renderer.toneMappingExposure = rs?.exposure ?? 1.08;

      const sunKey = rs?.customSunEnabled
        ? `1:${rs.sunAzimuth}:${rs.sunElevation}`
        : '0:default';
      if (eng.scene.userData.lastSunKey !== sunKey) {
        eng.scene.userData.lastSunKey = sunKey;
        if (rs?.customSunEnabled) {
          const az = THREE.MathUtils.degToRad(rs.sunAzimuth);
          const el = THREE.MathUtils.degToRad(rs.sunElevation);
          const dist = 56;
          eng.keyLight.position.set(
            Math.cos(el) * Math.sin(az) * dist,
            Math.sin(el) * dist,
            Math.cos(el) * Math.cos(az) * dist
          );
        } else {
          eng.keyLight.position.set(28, 44, 24);
        }
        eng.markShadowsDirty();
      }

      if (rs?.skyGradientEnabled) {
        if (eng.skyTexture) eng.skyTexture.dispose();
        const cv = document.createElement('canvas');
        cv.width = 4;
        cv.height = 256;
        const ctx = cv.getContext('2d')!;
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, rs.skyTopColor);
        grad.addColorStop(1, rs.skyBottomColor);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 4, 256);
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        eng.skyTexture = tex;
        eng.scene.background = tex;
      } else if (eng.skyTexture) {
        eng.skyTexture.dispose();
        eng.skyTexture = null;
        const cfg = LIGHTING_CONFIGS[props.viewportSettings.lighting];
        const tv = props.themeViewport;
        const bgHex = tv?.override ? new THREE.Color(tv.bg).getHex() : cfg.bg;
        eng.scene.background = new THREE.Color(bgHex);
      }

      if (eng.bloomPass && rs) {
        eng.bloomPass.strength = rs.bloomStrength;
        eng.bloomPass.threshold = rs.bloomThreshold;
      }

      // Update pooled emissive point lights
      while (eng.emissiveLightsGroup.children.length > 0) {
        eng.emissiveLightsGroup.remove(eng.emissiveLightsGroup.children[0]);
      }
      if (rs?.emissiveLightsEnabled) {
        const emissiveShapes = props.shapes.filter((s) => s.visible && s.finish === 'emissive').slice(0, 6);
        for (const es of emissiveShapes) {
          const vals = Object.values(es.voxels);
          if (vals.length === 0) continue;
          const b = getShapeBounds(es.voxels);
          const color = new THREE.Color(vals[0]);
          const light = new THREE.PointLight(color, 18, 26, 1.4);
          light.position.set(
            es.position[0] + b.center[0] - es.pivot[0],
            es.position[1] + b.center[1] - es.pivot[1],
            es.position[2] + b.center[2] - es.pivot[2]
          );
          eng.emissiveLightsGroup.add(light);
        }
      }

      // Sync procedural HDR environment reflections (for glass, metal, chrome & clearcoat)
      const envEnabled = rs?.envEnabled !== false;
      const envPreset = rs?.envPreset ?? 'studio';
      const envKey = envEnabled ? `1:${envPreset}` : '0';
      if (eng.scene.userData.lastEnvKey !== envKey) {
        eng.scene.userData.lastEnvKey = envKey;
        if (eng.customEnvTexture) {
          eng.customEnvTexture.dispose();
          eng.customEnvTexture = null;
        }
        if (envEnabled && !eng.isSoftwareGl) {
          try {
            const tex = buildProceduralEnvTexture(eng.renderer, envPreset);
            eng.customEnvTexture = tex;
            eng.scene.environment = tex;
          } catch {
            eng.scene.environment = eng.defaultEnvTexture;
          }
        } else {
          eng.scene.environment = envEnabled ? eng.defaultEnvTexture : null;
        }
      }
      const envInt = rs?.envIntensity ?? 1.0;
      const glassBoost = rs?.glassTransmission ?? 0.35;
      for (const mat of eng.materialCache.values()) {
        mat.envMapIntensity = envInt;
        if (mat.transparent) {
          mat.reflectivity = 0.5 + glassBoost * 0.5;
          mat.clearcoat = Math.max(mat.clearcoat, glassBoost * 0.85);
        }
      }

      // Sync bounce fill light (hemi GI fill approximation)
      const lightCfg = LIGHTING_CONFIGS[props.viewportSettings.lighting];
      eng.hemiLight.intensity = lightCfg.hemiInt * (rs?.bounceIntensity !== undefined ? rs.bounceIntensity / 0.55 : 1);

      // Sync atmospheric exponential fog
      if (rs?.fogEnabled) {
        const fogCol = new THREE.Color(rs.fogColor ?? '#1a2030').getHex();
        eng.scene.fog = new THREE.FogExp2(fogCol, rs.fogDensity ?? 0.008);
      } else {
        const bgCol = props.themeViewport?.override
          ? new THREE.Color(props.themeViewport.bg).getHex()
          : lightCfg.fog;
        eng.scene.fog = new THREE.FogExp2(bgCol, 0.0018);
      }

      eng.requestRender();
    }, [props.renderStudio, props.shapes, props.viewportSettings.lighting, props.themeViewport]);

    // Sync translucent symmetry mirror guide planes when X/Y/Z symmetry is enabled
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const sym = props.brush.symmetry;
      const anyOn = sym.x || sym.y || sym.z;
      const { mirrorXMesh, mirrorYMesh, mirrorZMesh } = eng.mirrorGuidesGroup.userData as {
        mirrorXMesh: THREE.Mesh;
        mirrorYMesh: THREE.Mesh;
        mirrorZMesh: THREE.Mesh;
      };
      if (!anyOn) {
        mirrorXMesh.visible = false;
        mirrorYMesh.visible = false;
        mirrorZMesh.visible = false;
        eng.mirrorGuidesGroup.visible = false;
      } else {
        const primary = props.selectedShapeIds.length > 0
          ? props.shapes.find((s) => s.id === props.selectedShapeIds[0])
          : props.shapes[0];
        const ox = (primary?.position[0] ?? 0) + (props.brush.symmetryOrigin?.[0] ?? 0);
        const oy = (primary?.position[1] ?? 0) + (props.brush.symmetryOrigin?.[1] ?? 0);
        const oz = (primary?.position[2] ?? 0) + (props.brush.symmetryOrigin?.[2] ?? 0);
        eng.mirrorGuidesGroup.position.set(ox, oy, oz);
        mirrorXMesh.visible = sym.x;
        mirrorYMesh.visible = sym.y;
        mirrorZMesh.visible = sym.z;
        eng.mirrorGuidesGroup.visible = true;
      }
      eng.requestRender();
    }, [props.brush.symmetry, props.brush.symmetryOrigin, props.selectedShapeIds, props.shapes]);

    // ============================================================
    // 8. Sync Voxel Sub-Selection Highlight & 3D Measure Line
    // ============================================================
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const sel = props.subSelection;
      if (!sel || sel.keys.length === 0) {
        eng.subSelectMesh.count = 0;
        eng.subSelectGroup.visible = false;
      } else {
        const shape = props.shapes.find((s) => s.id === sel.shapeId);
        const entry = shape ? eng.shapeEntries.get(shape.id) : undefined;
        if (shape && entry) {
          eng.subSelectGroup.position.copy(entry.group.position);
          eng.subSelectGroup.visible = true;
          const [px, py, pz] = shape.pivot;
          const count = Math.min(4096, sel.keys.length);
          for (let i = 0; i < count; i++) {
            const [vx, vy, vz] = parseVoxelKey(sel.keys[i]);
            _mat4.makeTranslation(vx + 0.5 - px, vy + 0.5 - py, vz + 0.5 - pz);
            eng.subSelectMesh.setMatrixAt(i, _mat4);
          }
          eng.subSelectMesh.count = count;
          eng.subSelectMesh.instanceMatrix.needsUpdate = true;
        } else {
          eng.subSelectMesh.count = 0;
          eng.subSelectGroup.visible = false;
        }
      }
      eng.requestRender();
    }, [props.subSelection, props.shapes]);

    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      while (eng.measureGroup.children.length > 0) {
        const c = eng.measureGroup.children.pop() as THREE.Mesh | THREE.Line;
        c.geometry?.dispose();
        (c.material as THREE.Material)?.dispose();
      }
      const mp = props.measurePoints;
      if (mp?.start) {
        const dotGeo = new THREE.SphereGeometry(0.28, 12, 12);
        const dotMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, depthTest: false });
        const d1 = new THREE.Mesh(dotGeo, dotMat);
        d1.position.set(mp.start[0] + 0.5, mp.start[1] + 0.5, mp.start[2] + 0.5);
        eng.measureGroup.add(d1);
        if (mp.end) {
          const d2 = new THREE.Mesh(dotGeo.clone(), dotMat.clone());
          d2.position.set(mp.end[0] + 0.5, mp.end[1] + 0.5, mp.end[2] + 0.5);
          const lineGeo = new THREE.BufferGeometry().setFromPoints([d1.position, d2.position]);
          const lineMat = new THREE.LineBasicMaterial({ color: 0xfacc15, depthTest: false });
          eng.measureGroup.add(d2, new THREE.Line(lineGeo, lineMat));
        }
      }
      eng.requestRender();
    }, [props.measurePoints]);

    const dimOverlayLabel = React.useMemo(() => {
      if (!props.renderStudio?.showDimensionOverlay || props.selectedShapeIds.length === 0) {
        return null;
      }
      const primary = props.shapes.find((s) => s.id === props.selectedShapeIds[0]);
      if (!primary) return null;
      const b = getShapeBounds(primary.voxels);
      if (b.count === 0) return null;
      return `${primary.name} · ${b.size[0]} × ${b.size[1]} × ${b.size[2]} vox`;
    }, [props.renderStudio?.showDimensionOverlay, props.selectedShapeIds, props.shapes]);

    return (
      <div
        className="relative w-full h-full overflow-hidden bg-[var(--vxl-viewport-bg)] touch-none select-none"
        onDragStart={(e) => e.preventDefault()}
      >
        <div ref={mountRef} className="w-full h-full cursor-crosshair touch-none select-none" />
        {boxSelectRect && (
          <div
            className="fixed z-30 border border-[var(--vxl-accent)] bg-[var(--vxl-accent)]/15 pointer-events-none"
            style={{
              left: boxSelectRect.x,
              top: boxSelectRect.y,
              width: boxSelectRect.w,
              height: boxSelectRect.h,
            }}
          />
        )}
        {dimOverlayLabel && (
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-10 px-2.5 py-0.5 rounded bg-[var(--vxl-bg-surface)]/90 border border-[var(--vxl-border)] text-[11px] font-mono text-[var(--vxl-text-primary)] pointer-events-none whitespace-nowrap">
            {dimOverlayLabel}
          </div>
        )}
        {gizmoReadout && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-md bg-[var(--vxl-bg-surface)] border border-[var(--vxl-accent-border)] text-xs font-mono text-[var(--vxl-text-primary)] shadow-lg pointer-events-none whitespace-nowrap">
            {gizmoReadout}
          </div>
        )}
        {webglLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[var(--vxl-viewport-bg)] text-[var(--vxl-text-primary)] z-20">
            <div className="text-center max-w-sm px-6 py-5 rounded-lg border border-[var(--vxl-border)] bg-[var(--vxl-bg-elevated)]">
              <p className="text-sm font-semibold">Graphics Context Paused</p>
              <p className="text-xs text-[var(--vxl-text-muted)] mt-1.5">
                The 3D WebGL context was interrupted. Waiting for automatic recovery.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }
);
