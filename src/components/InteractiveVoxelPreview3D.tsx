import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCcw, Move3d, Loader2 } from 'lucide-react';
import { ShapeGeneratorParams, VoxelShape } from '../types/voxel';
import { generateShapeVoxels } from '../engine/shapeGenerators';
import { ChunkedVoxelMesh, createVoxelMicroBevelTexture } from '../engine/voxelMesher';
import { getShapeBounds } from '../engine/voxelMath';
import { VoxelPatch } from '../engine/voxelSurfaceCache';

export interface PreviewThemeColors {
  bg: string;
  gridMajor: string;
  gridMinor: string;
  isLight: boolean;
}

export interface PreviewPatchItem {
  id: string;
  patch: VoxelPatch;
}

interface InteractiveVoxelPreview3DProps {
  params?: ShapeGeneratorParams;
  voxels?: Record<string, string>;
  originalVoxels?: Record<string, string>;
  shapes?: VoxelShape[];
  originalShapes?: VoxelShape[];
  patches?: PreviewPatchItem[];
  showOriginal?: boolean;
  statusText?: string;
  themeColors: PreviewThemeColors;
  badgeLabel?: string;
  className?: string;
}

const _dirVec = new THREE.Vector3();
const _defaultDir = new THREE.Vector3(0.76, 0.56, 0.86).normalize();

interface CachedMeshEntry {
  group: THREE.Group;
  chunked: ChunkedVoxelMesh;
  voxelsRef: Record<string, string> | null;
  baseRef: ChunkedVoxelMesh | null;
  patchRef: VoxelPatch | null;
  offset: [number, number, number];
}

interface LayerState {
  root: THREE.Group;
  entries: Map<string, CachedMeshEntry>;
  bounds: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
    count: number;
  };
  centerOffset: [number, number, number];
  dirtyChunked: ChunkedVoxelMesh[];
}

interface SyncItem {
  id: string;
  voxels: Record<string, string>;
  offset: [number, number, number];
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function estimateParamsDebounceMs(params: ShapeGeneratorParams): number {
  if (params.type === 'empty') return 0;
  const vol = Math.max(1, params.width) * Math.max(1, params.height) * Math.max(1, params.depth);
  if (vol <= 64_000) return 20;
  if (vol <= 350_000) return 75;
  if (vol <= 1_200_000) return 140;
  return 220;
}

function disposeLayerEntry(layer: LayerState, key: string): void {
  const entry = layer.entries.get(key);
  if (!entry) return;
  entry.chunked.dispose();
  layer.root.remove(entry.group);
  layer.entries.delete(key);
}

function computeCombinedBoundsFromItems(items: SyncItem[]) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let totalCount = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const b = getShapeBounds(item.voxels);
    if (b.count === 0) continue;
    const ox = item.offset[0];
    const oy = item.offset[1];
    const oz = item.offset[2];
    if (b.min[0] + ox < minX) minX = b.min[0] + ox;
    if (b.min[1] + oy < minY) minY = b.min[1] + oy;
    if (b.min[2] + oz < minZ) minZ = b.min[2] + oz;
    if (b.max[0] + 1 + ox > maxX) maxX = b.max[0] + 1 + ox;
    if (b.max[1] + 1 + oy > maxY) maxY = b.max[1] + 1 + oy;
    if (b.max[2] + 1 + oz > maxZ) maxZ = b.max[2] + 1 + oz;
    totalCount += b.count;
  }

  if (totalCount === 0) {
    return {
      bounds: { min: [0, 0, 0] as [number, number, number], max: [0, 0, 0] as [number, number, number], size: [0, 0, 0] as [number, number, number], count: 0 },
      centerOffset: [0, 0, 0] as [number, number, number],
    };
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const d = maxZ - minZ;
  return {
    bounds: {
      min: [minX, minY, minZ] as [number, number, number],
      max: [maxX, maxY, maxZ] as [number, number, number],
      size: [w, h, d] as [number, number, number],
      count: totalCount,
    },
    centerOffset: [minX + w * 0.5, minY + h * 0.5, minZ + d * 0.5] as [number, number, number],
  };
}

function buildItemsFromShapes(shapes: VoxelShape[]): SyncItem[] {
  const items: SyncItem[] = [];
  for (let i = 0; i < shapes.length; i++) {
    const s = shapes[i];
    items.push({
      id: s.id,
      voxels: s.voxels,
      offset: [
        Math.round(s.position[0]) - Math.round(s.pivot[0]),
        Math.round(s.position[1]) - Math.round(s.pivot[1]),
        Math.round(s.position[2]) - Math.round(s.pivot[2]),
      ],
    });
  }
  return items;
}

function applyCenterPositions(layer: LayerState, items: SyncItem[], center: [number, number, number]): void {
  layer.centerOffset = center;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const entry = layer.entries.get(item.id);
    if (entry) {
      entry.offset = item.offset;
      entry.group.position.set(
        item.offset[0] - center[0],
        item.offset[1] - center[1],
        item.offset[2] - center[2]
      );
    }
  }
}

function pruneLayer(layer: LayerState, aliveIds: Set<string>): boolean {
  let removed = false;
  for (const key of Array.from(layer.entries.keys())) {
    if (!aliveIds.has(key)) {
      disposeLayerEntry(layer, key);
      removed = true;
    }
  }
  return removed;
}

function getOrCreateEntry(
  layer: LayerState,
  id: string,
  voxelMaterial: THREE.Material,
  edgeMaterial: THREE.LineBasicMaterial
): CachedMeshEntry {
  let entry = layer.entries.get(id);
  if (!entry) {
    const group = new THREE.Group();
    layer.root.add(group);
    const chunked = new ChunkedVoxelMesh(id, group, voxelMaterial, edgeMaterial);
    entry = { group, chunked, voxelsRef: null, baseRef: null, patchRef: null, offset: [0, 0, 0] };
    layer.entries.set(id, entry);
  }
  return entry;
}

export const InteractiveVoxelPreview3D: React.FC<InteractiveVoxelPreview3DProps> = ({
  params,
  voxels: directVoxels,
  originalVoxels,
  shapes: directShapes,
  originalShapes,
  patches,
  showOriginal = false,
  statusText,
  themeColors,
  badgeLabel,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [voxelCount, setVoxelCount] = useState(0);
  const [isBuilding, setIsBuilding] = useState(false);

  // Generate 1:1 exact voxels for ShapeCreatorModal asynchronously after React paints slider updates
  const [generatedVoxels, setGeneratedVoxels] = useState<Record<string, string> | null>(null);
  const prevTypeRef = useRef(params?.type);

  useEffect(() => {
    if (!params) {
      setGeneratedVoxels(null);
      return;
    }
    const typeChanged = prevTypeRef.current !== params.type;
    prevTypeRef.current = params.type;
    const delay = typeChanged ? 0 : estimateParamsDebounceMs(params);

    if (delay > 80) {
      setIsBuilding(true);
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const next = generateShapeVoxels(params);
      if (!cancelled) {
        setGeneratedVoxels(next);
      }
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [params]);

  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    voxelMaterial: THREE.MeshStandardMaterial;
    edgeMaterial: THREE.LineBasicMaterial;
    modifiedLayer: LayerState;
    originalLayer: LayerState;
    gridHelper: THREE.GridHelper | null;
    floorMesh: THREE.Mesh;
    keyLight: THREE.DirectionalLight;
    requestRender: () => void;
    fitRadius: number;
    hasUserInteracted: boolean;
    resetView: () => void;
    cancelJobs: () => void;
    runJob: (fn: (isCancelled: () => boolean) => void) => void;
    updateFramingAndGrid: (size: [number, number, number]) => void;
    flushLayerProgressive: (layer: LayerState, isCancelled: () => boolean, onDone: () => void) => void;
  } | null>(null);

  const themeRef = useRef(themeColors);
  themeRef.current = themeColors;

  // Initialize WebGL preview once on mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;

    const initW = Math.max(1, container.clientWidth);
    const initH = Math.max(1, container.clientHeight);
    renderer.setSize(initW, initH);
    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.style.userSelect = 'none';
    canvas.style.webkitUserSelect = 'none';
    (canvas.style as CSSStyleDeclaration & { webkitUserDrag?: string }).webkitUserDrag = 'none';
    canvas.draggable = false;
    const preventCanvasDrag = (e: Event) => e.preventDefault();
    canvas.addEventListener('dragstart', preventCanvasDrag);
    canvas.addEventListener('selectstart', preventCanvasDrag);
    canvas.addEventListener('contextmenu', preventCanvasDrag);
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(themeRef.current.bg);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.1, 4000);
    camera.position.set(16, 12, 18);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = false;
    controls.autoRotate = false;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.9;
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI - 0.05;
    controls.target.set(0, 0, 0);

    const hemiLight = new THREE.HemisphereLight(0xeef4ff, 0x3b4457, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e4, 1.55);
    keyLight.position.set(18, 28, 16);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xb8d4ff, 0.55);
    rimLight.position.set(-16, 10, -18);
    scene.add(rimLight);

    const floorGeo = new THREE.PlaneGeometry(800, 800);
    const floorMat = new THREE.ShadowMaterial({ opacity: themeRef.current.isLight ? 0.16 : 0.28 });
    floorMat.polygonOffset = true;
    floorMat.polygonOffsetFactor = 1;
    floorMat.polygonOffsetUnits = 1;
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.02;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const bevelTex = createVoxelMicroBevelTexture();
    bevelTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const voxelMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.04,
      bumpMap: bevelTex,
      bumpScale: 0.045,
      envMapIntensity: 0.55,
    });
    const edgeMaterial = new THREE.LineBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.14,
    });

    const modifiedRoot = new THREE.Group();
    const originalRoot = new THREE.Group();
    originalRoot.visible = false;
    scene.add(modifiedRoot);
    scene.add(originalRoot);

    const modifiedLayer: LayerState = {
      root: modifiedRoot,
      entries: new Map(),
      bounds: { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0], count: 0 },
      centerOffset: [0, 0, 0],
      dirtyChunked: [],
    };
    const originalLayer: LayerState = {
      root: originalRoot,
      entries: new Map(),
      bounds: { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0], count: 0 },
      centerOffset: [0, 0, 0],
      dirtyChunked: [],
    };

    let frameId = 0;
    let jobSeq = 0;
    let jobRafId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let dampingFramesLeft = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const dampingActive = controls.enableDamping && controls.update();
        if (!controls.enableDamping) {
          controls.update();
        }
        renderer.render(scene, camera);

        const done = () => {
          if (disposed) return;
          renderBusy = false;
          if (renderDirty || (dampingActive && dampingFramesLeft > 0)) {
            if (dampingFramesLeft > 0) dampingFramesLeft--;
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    };

    const cancelJobs = () => {
      jobSeq++;
      if (jobRafId) {
        window.cancelAnimationFrame(jobRafId);
        jobRafId = 0;
      }
    };

    const runJob = (fn: (isCancelled: () => boolean) => void) => {
      cancelJobs();
      const mySeq = jobSeq;
      const isCancelled = () => disposed || mySeq !== jobSeq;
      fn(isCancelled);
    };

    const flushLayerProgressive = (
      layer: LayerState,
      isCancelled: () => boolean,
      onDone: () => void
    ) => {
      const budgetMs = isSoftwareGl ? 10 : 12;

      const step = () => {
        if (isCancelled()) return;
        jobRafId = 0;
        const start = performance.now();

        while (layer.dirtyChunked.length > 0) {
          const remaining = budgetMs - (performance.now() - start);
          if (remaining <= 0) break;
          const chunked = layer.dirtyChunked[0];
          const finished = chunked.flushDirtyChunksBudgeted(remaining);
          if (finished) {
            layer.dirtyChunked.shift();
          } else {
            break;
          }
        }

        if (layer.dirtyChunked.length === 0) {
          renderer.shadowMap.needsUpdate = true;
          requestRender();
          onDone();
        } else {
          requestRender();
          jobRafId = window.requestAnimationFrame(step);
        }
      };

      step();
    };

    const updateFramingAndGrid = (size: [number, number, number]) => {
      const state = sceneRef.current;
      if (!state) return;
      const [w, h, d] = size;

      const bottomY = -h * 0.5;
      floorMesh.position.y = bottomY - 0.02;

      if (state.gridHelper) {
        scene.remove(state.gridHelper);
        state.gridHelper.geometry.dispose();
        (state.gridHelper.material as THREE.Material).dispose();
        state.gridHelper = null;
      }
      const gridSpan = Math.max(12, Math.ceil((Math.max(w, d) * 1.8) / 2) * 2);
      const gridDivs = Math.min(32, Math.max(8, Math.round(gridSpan / 2)));
      const gridHelper = new THREE.GridHelper(
        gridSpan,
        gridDivs,
        new THREE.Color(themeRef.current.gridMajor),
        new THREE.Color(themeRef.current.gridMinor)
      );
      gridHelper.position.y = bottomY - 0.01;
      const gMat = gridHelper.material as THREE.Material;
      gMat.transparent = true;
      gMat.opacity = themeRef.current.isLight ? 0.45 : 0.35;
      scene.add(gridHelper);
      state.gridHelper = gridHelper;

      const radius = Math.max(1.2, Math.sqrt(w * w + h * h + d * d) * 0.5);
      const shadowBound = Math.max(10, radius * 1.8);
      keyLight.position.set(radius * 1.9, radius * 2.8, radius * 1.7);
      keyLight.shadow.camera.left = -shadowBound;
      keyLight.shadow.camera.right = shadowBound;
      keyLight.shadow.camera.top = shadowBound;
      keyLight.shadow.camera.bottom = -shadowBound;
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = radius * 10;
      keyLight.shadow.camera.updateProjectionMatrix();

      controls.minDistance = Math.max(2.0, radius * 0.9);
      controls.maxDistance = Math.max(60, radius * 12);
      camera.far = Math.max(1000, radius * 30);
      camera.near = Math.max(0.05, radius * 0.005);
      camera.updateProjectionMatrix();

      const prevRadius = state.fitRadius;
      state.fitRadius = radius;
      const idealDist = Math.max(4.5, radius * 2.55);

      if (!state.hasUserInteracted) {
        camera.position.copy(_defaultDir).multiplyScalar(idealDist);
        controls.target.set(0, 0, 0);
        controls.update();
      } else if (Math.abs(radius - prevRadius) / Math.max(1, prevRadius) > 0.12) {
        _dirVec.copy(camera.position).sub(controls.target);
        const currentDist = _dirVec.length();
        if (currentDist > 0.001) {
          const userZoomRatio = currentDist / Math.max(4.5, prevRadius * 2.55);
          const clampedRatio = THREE.MathUtils.clamp(userZoomRatio, 0.55, 2.2);
          _dirVec.normalize().multiplyScalar(idealDist * clampedRatio);
          camera.position.copy(controls.target).add(_dirVec);
          controls.update();
        }
      }
      renderer.shadowMap.needsUpdate = true;
    };

    const onControlChange = () => {
      if (controls.enableDamping) {
        dampingFramesLeft = 90;
      }
      requestRender();
    };
    const onControlStart = () => {
      if (sceneRef.current) {
        sceneRef.current.hasUserInteracted = true;
      }
    };
    controls.addEventListener('change', onControlChange);
    controls.addEventListener('start', onControlStart);

    const resetView = () => {
      const state = sceneRef.current;
      if (!state) return;
      const dist = Math.max(4.5, state.fitRadius * 2.55);
      controls.target.set(0, 0, 0);
      camera.position.copy(_defaultDir).multiplyScalar(dist);
      controls.update();
      state.hasUserInteracted = false;
      requestRender();
    };

    sceneRef.current = {
      scene,
      camera,
      renderer,
      controls,
      voxelMaterial,
      edgeMaterial,
      modifiedLayer,
      originalLayer,
      gridHelper: null,
      floorMesh,
      keyLight,
      requestRender,
      fitRadius: 6,
      hasUserInteracted: false,
      resetView,
      cancelJobs,
      runJob,
      updateFramingAndGrid,
      flushLayerProgressive,
    };

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      requestRender();
    });
    resizeObserver.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelJobs();
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      canvas.removeEventListener('dragstart', preventCanvasDrag);
      canvas.removeEventListener('selectstart', preventCanvasDrag);
      canvas.removeEventListener('contextmenu', preventCanvasDrag);
      controls.removeEventListener('change', onControlChange);
      controls.removeEventListener('start', onControlStart);
      controls.dispose();

      if (sceneRef.current?.gridHelper) {
        scene.remove(sceneRef.current.gridHelper);
        sceneRef.current.gridHelper.geometry.dispose();
        (sceneRef.current.gridHelper.material as THREE.Material).dispose();
      }
      for (const key of Array.from(modifiedLayer.entries.keys())) {
        disposeLayerEntry(modifiedLayer, key);
      }
      for (const key of Array.from(originalLayer.entries.keys())) {
        disposeLayerEntry(originalLayer, key);
      }
      floorGeo.dispose();
      floorMat.dispose();
      voxelMaterial.dispose();
      edgeMaterial.dispose();
      bevelTex.dispose();
      envTarget.dispose();

      const gl = renderer.getContext();
      renderer.dispose();
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
  }, []);

  // Sync theme colors
  useEffect(() => {
    const state = sceneRef.current;
    if (!state) return;
    state.scene.background = new THREE.Color(themeColors.bg);
    const floorMat = state.floorMesh.material as THREE.ShadowMaterial;
    floorMat.opacity = themeColors.isLight ? 0.16 : 0.28;
    const activeLayer = showOriginal ? state.originalLayer : state.modifiedLayer;
    if (activeLayer.bounds.count > 0) {
      state.updateFramingAndGrid(activeLayer.bounds.size);
    }
    state.requestRender();
  }, [themeColors.bg, themeColors.gridMajor, themeColors.gridMinor, themeColors.isLight]);

  const activeModifiedVoxels = directVoxels ?? generatedVoxels;

  // Non-blocking progressive sync for Original & Modified layers (supports fast sparse VoxelPatch mode!)
  useEffect(() => {
    const state = sceneRef.current;
    if (!state) return;

    const origItems: SyncItem[] = originalShapes
      ? buildItemsFromShapes(originalShapes)
      : originalVoxels
      ? [{ id: '__single_orig__', voxels: originalVoxels, offset: [0, 0, 0] }]
      : [];

    const isPatchMode = Boolean(patches && origItems.length > 0);

    // Instant visibility swap when toggling Original ↔ Modified
    if (showOriginal) {
      state.originalLayer.root.visible = true;
      state.modifiedLayer.root.visible = false;
    } else if (!isPatchMode || state.modifiedLayer.entries.size > 0) {
      state.originalLayer.root.visible = false;
      state.modifiedLayer.root.visible = true;
    } else {
      // Show cached original shapes immediately until the first modified patch finishes cloning!
      state.originalLayer.root.visible = true;
      state.modifiedLayer.root.visible = false;
    }

    state.runJob((isCancelled) => {
      const origLayer = state.originalLayer;
      const modLayer = state.modifiedLayer;

      // Helper: index any uncached items in `origItems` one shape per animation frame (zero freeze!)
      const indexLayerIncrementally = (
        layer: LayerState,
        items: SyncItem[],
        onIndexed: () => void
      ) => {
        const aliveIds = new Set(items.map((it) => it.id));
        pruneLayer(layer, aliveIds);

        const toIndex: SyncItem[] = [];
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const entry = getOrCreateEntry(layer, item.id, state.voxelMaterial, state.edgeMaterial);
          if (entry.voxelsRef !== item.voxels) {
            toIndex.push(item);
          }
        }

        let idx = 0;
        const stepIndex = () => {
          if (isCancelled()) return;
          if (idx < toIndex.length) {
            const item = toIndex[idx++];
            const entry = getOrCreateEntry(layer, item.id, state.voxelMaterial, state.edgeMaterial);
            entry.voxelsRef = item.voxels;
            entry.baseRef = null;
            entry.patchRef = null;
            entry.chunked.rebuildFromVoxels(item.voxels, [0, 0, 0], true, false, undefined, true);
            window.setTimeout(stepIndex, 0);
            return;
          }

          const { bounds, centerOffset } = computeCombinedBoundsFromItems(items);
          layer.bounds = bounds;
          applyCenterPositions(layer, items, centerOffset);
          layer.dirtyChunked = [];
          for (const entry of layer.entries.values()) {
            if (entry.chunked.hasPendingDirtyChunks()) {
              layer.dirtyChunked.push(entry.chunked);
            }
          }
          onIndexed();
        };

        if (toIndex.length === 0) {
          stepIndex();
        } else {
          setIsBuilding(true);
          window.setTimeout(stepIndex, 0);
        }
      };

      // ================= PATCH MODE (20×–200× faster for 2.5M-voxel modifiers!) =================
      if (isPatchMode) {
        // 1. Ensure originalLayer chunk typed arrays are indexed (one shape per frame, cached once!)
        indexLayerIncrementally(origLayer, origItems, () => {
          if (isCancelled()) return;
          if (origLayer.bounds.count > 0) {
            state.updateFramingAndGrid(origLayer.bounds.size);
          }
          const origCount = origLayer.bounds.count;

          // Flush originalLayer only if visible OR not yet meshed
          const applyPatchesToMod = () => {
            if (isCancelled()) return;
            const aliveIds = new Set(origItems.map((it) => it.id));
            pruneLayer(modLayer, aliveIds);

            const patchMap = new Map<string, VoxelPatch>();
            for (let i = 0; i < (patches?.length ?? 0); i++) {
              patchMap.set(patches![i].id, patches![i].patch);
            }

            let netDelta = 0;
            for (let i = 0; i < origItems.length; i++) {
              const item = origItems[i];
              const origEntry = origLayer.entries.get(item.id);
              if (!origEntry) continue;
              const modEntry = getOrCreateEntry(modLayer, item.id, state.voxelMaterial, state.edgeMaterial);
              const patch = patchMap.get(item.id) ?? null;

              // Fast typed-array clone ONCE (~1ms for 2.5M voxels!)
              if (modEntry.baseRef !== origEntry.chunked || modEntry.voxelsRef !== item.voxels) {
                modEntry.baseRef = origEntry.chunked;
                modEntry.voxelsRef = item.voxels;
                modEntry.patchRef = null;
                modEntry.chunked.cloneDataFrom(origEntry.chunked, true);
              }

              if (patch) {
                netDelta += patch.deltaCount;
                if (modEntry.patchRef !== patch) {
                  modEntry.patchRef = patch;
                  modEntry.chunked.applyVoxelPatch(patch, true);
                }
              }
            }

            modLayer.bounds = { ...origLayer.bounds, count: Math.max(0, origCount + netDelta) };
            applyCenterPositions(modLayer, origItems, origLayer.centerOffset);

            modLayer.dirtyChunked = [];
            for (const entry of modLayer.entries.values()) {
              if (entry.chunked.hasPendingDirtyChunks()) {
                modLayer.dirtyChunked.push(entry.chunked);
              }
            }

            if (showOriginal) {
              setVoxelCount(origCount);
              state.originalLayer.root.visible = true;
              state.modifiedLayer.root.visible = false;
              state.renderer.shadowMap.needsUpdate = true;
              state.requestRender();
              setIsBuilding(false);
              return;
            }

            setVoxelCount(modLayer.bounds.count);

            if (modLayer.dirtyChunked.length === 0) {
              state.originalLayer.root.visible = false;
              state.modifiedLayer.root.visible = true;
              state.renderer.shadowMap.needsUpdate = true;
              state.requestRender();
              setIsBuilding(false);
              return;
            }

            setIsBuilding(true);
            state.flushLayerProgressive(modLayer, isCancelled, () => {
              state.originalLayer.root.visible = false;
              state.modifiedLayer.root.visible = true;
              state.renderer.shadowMap.needsUpdate = true;
              state.requestRender();
              setIsBuilding(false);
            });
          };

          if (showOriginal && origLayer.dirtyChunked.length > 0) {
            setVoxelCount(origCount);
            setIsBuilding(true);
            state.flushLayerProgressive(origLayer, isCancelled, () => {
              setIsBuilding(false);
              // Don't block viewing Original — still keep modified patches up-to-date next!
              if (patches && patches.length > 0) {
                applyPatchesToMod();
              }
            });
          } else {
            // Also make sure originalLayer is meshed if user hasn't toggled it yet
            if (patches && patches.length > 0) {
              applyPatchesToMod();
            } else if (origLayer.dirtyChunked.length > 0) {
              setVoxelCount(origCount);
              setIsBuilding(true);
              state.flushLayerProgressive(origLayer, isCancelled, () => {
                setIsBuilding(false);
              });
            } else {
              setVoxelCount(origCount);
              state.renderer.shadowMap.needsUpdate = true;
              state.requestRender();
              setIsBuilding(false);
            }
          }
        });
        return;
      }

      // ================= FULL DICT MODE (ShapeCreator / non-patchable modifiers) =================
      const modItems: SyncItem[] = directShapes
        ? buildItemsFromShapes(directShapes)
        : activeModifiedVoxels
        ? [{ id: '__single_mod__', voxels: activeModifiedVoxels, offset: [0, 0, 0] }]
        : [];

      const activeLayer = showOriginal ? origLayer : modLayer;
      const activeItems = showOriginal ? origItems : modItems;
      const hiddenLayer = showOriginal ? modLayer : origLayer;
      const hiddenItems = showOriginal ? modItems : origItems;

      state.originalLayer.root.visible = showOriginal;
      state.modifiedLayer.root.visible = !showOriginal;

      indexLayerIncrementally(activeLayer, activeItems, () => {
        if (isCancelled()) return;
        setVoxelCount(activeLayer.bounds.count);
        if (activeLayer.bounds.count > 0) {
          state.updateFramingAndGrid(activeLayer.bounds.size);
        }

        const afterActive = () => {
          if (isCancelled()) return;
          if (hiddenItems.length > 0) {
            indexLayerIncrementally(hiddenLayer, hiddenItems, () => {
              if (isCancelled()) return;
              if (hiddenLayer.dirtyChunked.length > 0) {
                state.flushLayerProgressive(hiddenLayer, isCancelled, () => setIsBuilding(false));
              } else {
                setIsBuilding(false);
              }
            });
          } else {
            setIsBuilding(false);
          }
        };

        if (activeLayer.dirtyChunked.length > 0) {
          setIsBuilding(true);
          state.flushLayerProgressive(activeLayer, isCancelled, afterActive);
        } else {
          state.renderer.shadowMap.needsUpdate = true;
          state.requestRender();
          afterActive();
        }
      });
    });
  }, [activeModifiedVoxels, directShapes, originalVoxels, originalShapes, patches, showOriginal]);

  return (
    <div
      className={`relative rounded-lg overflow-hidden border border-[var(--vxl-border)] select-none ${className}`}
      style={{ backgroundColor: themeColors.bg }}
      onDragStart={(e) => e.preventDefault()}
    >
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none select-none"
      />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-[var(--vxl-text-muted)] bg-[var(--vxl-bg-base)]">
          3D preview unavailable in this browser context
        </div>
      )}

      {/* Top-left static spec label */}
      <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5">
        <span className="px-2 py-0.5 rounded bg-[var(--vxl-bg-surface)]/90 border border-[var(--vxl-border-subtle)] text-[10px] font-mono text-[var(--vxl-text-secondary)] flex items-center gap-1.5">
          {badgeLabel ? `${badgeLabel} · ` : ''}
          {voxelCount.toLocaleString()} {voxelCount === 1 ? 'voxel' : 'voxels'}
          {(isBuilding || statusText) && (
            <>
              <Loader2 className="w-2.5 h-2.5 animate-spin text-[var(--vxl-accent)]" />
              {statusText && <span className="text-[var(--vxl-accent-soft)]">{statusText}</span>}
            </>
          )}
        </span>
      </div>

      {/* Top-right reset camera button */}
      <button
        type="button"
        onClick={() => sceneRef.current?.resetView()}
        title="Reset 3D preview angle"
        className="absolute top-2 right-2 h-6 px-2 rounded bg-[var(--vxl-bg-surface)]/90 hover:bg-[var(--vxl-bg-hover)] border border-[var(--vxl-border)] text-[10px] font-medium text-[var(--vxl-text-secondary)] hover:text-[var(--vxl-text-primary)] flex items-center gap-1 transition-colors cursor-pointer"
      >
        <RotateCcw className="w-3 h-3" />
        Reset
      </button>

      {/* Bottom-left subtle interaction hint */}
      <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--vxl-bg-surface)]/85 border border-[var(--vxl-border-subtle)] text-[10px] text-[var(--vxl-text-muted)]">
        <Move3d className="w-3 h-3 text-[var(--vxl-accent)]" />
        <span>Drag to rotate 3D · Scroll to zoom</span>
      </div>
    </div>
  );
};
