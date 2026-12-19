import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { VoxelModel, VoxelShape } from '../types/voxel';
import { buildZipArchive, sanitizeVoxFilename } from './ioFormats';
import { ChunkedVoxelMesh } from './voxelMesher';
import { getShapeBounds, parseVoxelKey, voxelKey } from './voxelMath';

export interface MeshVoxelizeOptions {
  resolution: number; // max axis size in voxels (8..96)
  solidFill: boolean;
  defaultColor: string;
}

function sampleTriangleSurface(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  step: number,
  colorHex: string,
  out: Record<string, string>,
  maxVoxels: number
): void {
  const ab = a.distanceTo(b);
  const ac = a.distanceTo(c);
  const bc = b.distanceTo(c);
  const maxEdge = Math.max(ab, ac, bc);
  const divs = Math.max(1, Math.min(48, Math.ceil(maxEdge / Math.max(0.25, step))));

  for (let i = 0; i <= divs; i++) {
    const u = i / divs;
    const rem = 1 - u;
    const jMax = Math.max(1, Math.ceil(divs * rem));
    for (let j = 0; j <= jMax; j++) {
      const v = (j / jMax) * rem;
      const w = 1 - u - v;
      if (w < -0.001) continue;
      const px = a.x * u + b.x * v + c.x * w;
      const py = a.y * u + b.y * v + c.y * w;
      const pz = a.z * u + b.z * v + c.z * w;
      const k = voxelKey(Math.round(px), Math.round(py), Math.round(pz));
      if (out[k] === undefined) {
        if (Object.keys(out).length >= maxVoxels) return;
        out[k] = colorHex;
      }
    }
  }
}

function floodFillExteriorAndSolidify(
  surface: Record<string, string>,
  fillColor: string
): Record<string, string> {
  const bounds = getShapeBounds(surface);
  if (bounds.count === 0) return surface;
  const minX = bounds.min[0] - 1;
  const maxX = bounds.max[0] + 1;
  const minY = bounds.min[1] - 1;
  const maxY = bounds.max[1] + 1;
  const minZ = bounds.min[2] - 1;
  const maxZ = bounds.max[2] + 1;

  const vol = (maxX - minX + 1) * (maxY - minY + 1) * (maxZ - minZ + 1);
  if (vol > 280_000) return surface;

  const outside = new Set<string>();
  const start = voxelKey(minX, minY, minZ);
  outside.add(start);
  const queue: Array<[number, number, number]> = [[minX, minY, minZ]];
  const dirs = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];

  let head = 0;
  while (head < queue.length) {
    const [x, y, z] = queue[head++];
    for (const [dx, dy, dz] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (nx < minX || nx > maxX || ny < minY || ny > maxY || nz < minZ || nz > maxZ) continue;
      const nk = voxelKey(nx, ny, nz);
      if (outside.has(nk) || surface[nk] !== undefined) continue;
      outside.add(nk);
      queue.push([nx, ny, nz]);
    }
  }

  const filled = { ...surface };
  for (let x = bounds.min[0]; x <= bounds.max[0]; x++) {
    for (let y = bounds.min[1]; y <= bounds.max[1]; y++) {
      for (let z = bounds.min[2]; z <= bounds.max[2]; z++) {
        const k = voxelKey(x, y, z);
        if (!outside.has(k) && filled[k] === undefined) {
          filled[k] = fillColor;
        }
      }
    }
  }
  return filled;
}

/**
 * Voxelize an uploaded .obj, .stl, .glb, or .gltf mesh file directly in the browser
 */
export async function voxelizeMeshFile(
  file: File,
  opts: MeshVoxelizeOptions
): Promise<Record<string, string>> {
  const lower = file.name.toLowerCase();
  const root = new THREE.Group();

  if (lower.endsWith('.obj')) {
    const text = await file.text();
    const loader = new OBJLoader();
    root.add(loader.parse(text));
  } else if (lower.endsWith('.stl')) {
    const buf = await file.arrayBuffer();
    const loader = new STLLoader();
    const geo = loader.parse(buf);
    root.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: opts.defaultColor })));
  } else if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
    const buf = await file.arrayBuffer();
    const loader = new GLTFLoader();
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(buf, '', (res) => resolve(res), (err) => reject(err));
    });
    root.add(gltf.scene);
  } else {
    throw new Error('Supported mesh formats: .obj, .stl, .glb, .gltf');
  }

  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) throw new Error('The 3D mesh contains no geometry.');

  const size = new THREE.Vector3();
  box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z, 1e-5);
  const res = Math.max(6, Math.min(96, Math.round(opts.resolution)));
  const scale = (res - 1) / maxDim;

  const raw: Record<string, string> = {};
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  const tmpColor = new THREE.Color();
  const MAX_VOX = 120_000;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position');
    if (!pos) return;
    const colAttr = mesh.geometry.getAttribute('color');
    const idx = mesh.geometry.getIndex();

    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const baseHex =
      mat && 'color' in mat && (mat as THREE.MeshStandardMaterial).color
        ? `#${(mat as THREE.MeshStandardMaterial).color.getHexString()}`
        : opts.defaultColor;

    mat4.copy(mesh.matrixWorld);
    const triCount = idx ? idx.count / 3 : pos.count / 3;

    const toVoxelSpace = (srcIdx: number, target: THREE.Vector3) => {
      target.fromBufferAttribute(pos, srcIdx).applyMatrix4(mat4);
      target.x = (target.x - box.min.x) * scale;
      target.y = (target.y - box.min.y) * scale;
      target.z = (target.z - box.min.z) * scale;
    };

    for (let t = 0; t < triCount; t++) {
      if (Object.keys(raw).length >= MAX_VOX) break;
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      toVoxelSpace(i0, a);
      toVoxelSpace(i1, b);
      toVoxelSpace(i2, c);

      let triHex = baseHex;
      if (colAttr) {
        tmpColor.fromBufferAttribute(colAttr, i0);
        triHex = `#${tmpColor.getHexString()}`;
      }
      sampleTriangleSurface(a, b, c, 0.55, triHex, raw, MAX_VOX);
    }
  });

  // Dispose parsed geometries
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
    }
  });

  return opts.solidFill ? floodFillExteriorAndSolidify(raw, opts.defaultColor) : raw;
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const c = new THREE.Color(hexA).lerp(new THREE.Color(hexB), Math.max(0, Math.min(1, t)));
  return `#${c.getHexString()}`;
}

/**
 * Convert a grayscale heightmap image file into a 3D voxel terrain or relief
 */
export async function convertHeightmapToVoxels(
  file: File,
  opts: {
    width: number;
    depth: number;
    maxHeight: number;
    invert: boolean;
    lowColor: string;
    midColor: string;
    highColor: string;
    solidColumn: boolean;
  }
): Promise<Record<string, string>> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('Invalid image file'));
    im.src = dataUrl;
  });

  const w = Math.max(4, Math.min(128, Math.round(opts.width)));
  const d = Math.max(4, Math.min(128, Math.round(opts.depth)));
  const maxH = Math.max(2, Math.min(64, Math.round(opts.maxHeight)));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = d;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.drawImage(img, 0, 0, w, d);
  const pixels = ctx.getImageData(0, 0, w, d).data;

  const voxels: Record<string, string> = {};
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const i = (z * w + x) * 4;
      const lum = (pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114) / 255;
      const alpha = pixels[i + 3] / 255;
      if (alpha < 0.05) continue;
      const hNorm = opts.invert ? 1 - lum : lum;
      const h = Math.max(1, Math.round(hNorm * maxH));
      const startY = opts.solidColumn ? 0 : h - 1;
      for (let y = startY; y < h; y++) {
        const t = y / Math.max(1, maxH - 1);
        const col =
          t < 0.5
            ? lerpHex(opts.lowColor, opts.midColor, t * 2)
            : lerpHex(opts.midColor, opts.highColor, (t - 0.5) * 2);
        voxels[voxelKey(x, y, z)] = col;
      }
    }
  }
  return voxels;
}

/**
 * Game-ready greedy-meshed GLB/GLTF export with baked ambient occlusion vertex colors
 */
export async function exportGreedyMeshToGLTF(
  model: VoxelModel,
  binary = true,
  bakeAO = true
): Promise<Blob> {
  const scene = new THREE.Scene();
  scene.name = model.name;
  const disposers: ChunkedVoxelMesh[] = [];
  const tempMaterials: THREE.Material[] = [];

  for (const shape of model.shapes) {
    if (!shape.visible) continue;
    const grp = new THREE.Group();
    grp.name = shape.name;
    grp.position.set(shape.position[0], shape.position[1], shape.position[2]);
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: shape.finish === 'ceramic' ? 0.22 : shape.finish === 'metal' ? 0.28 : 0.72,
      metalness: shape.finish === 'metal' ? 0.72 : 0.05,
      transparent: shape.finish === 'glass',
      opacity: shape.finish === 'glass' ? 0.45 : 1,
    });
    const edgeMat = new THREE.LineBasicMaterial({ visible: false });
    tempMaterials.push(mat, edgeMat);
    const chunked = new ChunkedVoxelMesh(shape.id, grp, mat, edgeMat);
    chunked.rebuildFromVoxels(shape.voxels, shape.pivot, bakeAO, false);
    if (chunked.surfaceMeshes.length === 0) {
      chunked.dispose();
      continue;
    }
    disposers.push(chunked);
    scene.add(grp);
  }

  const exporter = new GLTFExporter();
  const result = await new Promise<ArrayBuffer | Record<string, unknown>>((resolve, reject) => {
    exporter.parse(
      scene,
      (res) => resolve(res as ArrayBuffer | Record<string, unknown>),
      (err) => reject(err),
      { binary }
    );
  });

  disposers.forEach((d) => d.dispose());
  tempMaterials.forEach((m) => m.dispose());

  if (binary && result instanceof ArrayBuffer) {
    return new Blob([result], { type: 'model/gltf-binary' });
  }
  return new Blob([JSON.stringify(result, null, 2)], { type: 'model/gltf+json' });
}

/**
 * Game-ready greedy-meshed OBJ export with per-vertex AO colors (r g b appended)
 */
export function exportGreedyMeshToOBJ(model: VoxelModel, bakeAO = true): string {
  const lines: string[] = [
    `# voxlshape Game-Ready Greedy Mesh OBJ`,
    `# Model: ${model.name}`,
  ];
  let vOffset = 1;

  for (const shape of model.shapes) {
    if (!shape.visible) continue;
    const grp = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true });
    const edgeMat = new THREE.LineBasicMaterial({ visible: false });
    const chunked = new ChunkedVoxelMesh(shape.id, grp, mat, edgeMat);
    chunked.rebuildFromVoxels(shape.voxels, shape.pivot, bakeAO, false);

    if (chunked.surfaceMeshes.length > 0) {
      lines.push(`o ${sanitizeVoxFilename(shape.name, 'shape')}`);
      const ox = shape.position[0];
      const oy = shape.position[1];
      const oz = shape.position[2];

      for (const sm of chunked.surfaceMeshes) {
        const pos = sm.geometry.getAttribute('position');
        const col = sm.geometry.getAttribute('color');
        const idx = sm.geometry.getIndex();
        if (!pos || pos.count === 0) continue;

        for (let i = 0; i < pos.count; i++) {
          const vx = (pos.getX(i) + sm.position.x + ox).toFixed(4);
          const vy = (pos.getY(i) + sm.position.y + oy).toFixed(4);
          const vz = (pos.getZ(i) + sm.position.z + oz).toFixed(4);
          if (col) {
            lines.push(
              `v ${vx} ${vy} ${vz} ${col.getX(i).toFixed(4)} ${col.getY(i).toFixed(4)} ${col.getZ(i).toFixed(4)}`
            );
          } else {
            lines.push(`v ${vx} ${vy} ${vz}`);
          }
        }
        if (idx) {
          for (let i = 0; i < idx.count; i += 3) {
            lines.push(
              `f ${idx.getX(i) + vOffset} ${idx.getX(i + 1) + vOffset} ${idx.getX(i + 2) + vOffset}`
            );
          }
        } else {
          for (let i = 0; i < pos.count; i += 3) {
            lines.push(`f ${i + vOffset} ${i + 1 + vOffset} ${i + 2 + vOffset}`);
          }
        }
        vOffset += pos.count;
      }
    }

    chunked.dispose();
    mat.dispose();
    edgeMat.dispose();
  }

  return lines.join('\n');
}

/**
 * Export horizontal Y-layer PNG blueprints bundled in a single ZIP archive
 */
export async function exportSliceBlueprintsZip(
  shapes: VoxelShape[],
  modelName: string,
  cellSize = 12
): Promise<{ blob: Blob; layerCount: number }> {
  const world = new Map<string, string>();
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;

  for (const s of shapes) {
    if (!s.visible) continue;
    const ox = Math.round(s.position[0] - s.pivot[0]);
    const oy = Math.round(s.position[1] - s.pivot[1]);
    const oz = Math.round(s.position[2] - s.pivot[2]);
    for (const [k, col] of Object.entries(s.voxels)) {
      const [lx, ly, lz] = parseVoxelKey(k);
      const wx = lx + ox;
      const wy = ly + oy;
      const wz = lz + oz;
      if (wx < minX) minX = wx;
      if (wy < minY) minY = wy;
      if (wz < minZ) minZ = wz;
      if (wx > maxX) maxX = wx;
      if (wy > maxY) maxY = wy;
      if (wz > maxZ) maxZ = wz;
      world.set(voxelKey(wx, wy, wz), col);
    }
  }

  if (world.size === 0) throw new Error('No visible voxels to export.');

  const w = maxX - minX + 1;
  const d = maxZ - minZ + 1;
  const pad = cellSize;
  const canvas = document.createElement('canvas');
  canvas.width = w * cellSize + pad * 2;
  canvas.height = d * cellSize + pad * 2;
  const ctx = canvas.getContext('2d')!;

  const files: Array<{ name: string; data: Uint8Array }> = [];
  const layerCount = Math.min(200, maxY - minY + 1);

  for (let li = 0; li < layerCount; li++) {
    const y = minY + li;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle grid
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x++) {
      ctx.beginPath();
      ctx.moveTo(pad + x * cellSize, pad);
      ctx.lineTo(pad + x * cellSize, pad + d * cellSize);
      ctx.stroke();
    }
    for (let z = 0; z <= d; z++) {
      ctx.beginPath();
      ctx.moveTo(pad, pad + z * cellSize);
      ctx.lineTo(pad + w * cellSize, pad + z * cellSize);
      ctx.stroke();
    }

    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        const col = world.get(voxelKey(x, y, z));
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(
          pad + (x - minX) * cellSize + 0.5,
          pad + (z - minZ) * cellSize + 0.5,
          cellSize - 1,
          cellSize - 1
        );
      }
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`Layer ${li + 1} / ${layerCount} (Y=${y})`, pad, 12);

    const pngBlob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/png')
    );
    const bytes = new Uint8Array(await pngBlob.arrayBuffer());
    files.push({
      name: `${sanitizeVoxFilename(modelName, 'model')}_layer_${String(li + 1).padStart(3, '0')}.png`,
      data: bytes,
    });
  }

  const zipBytes = buildZipArchive(files);
  return {
    blob: new Blob([zipBytes.slice()], { type: 'application/zip' }),
    layerCount,
  };
}
