import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { VoxelMaterial, VoxelModel, VoxelShape } from '../types/voxel';
import { parseVoxelKey } from './voxelMath';
import { isEmissiveMaterial, isTransparentMaterial, materialKey, resolveVoxelMaterial } from './voxelMaterials';

const FACE_DEFS: Array<{
  dir: [number, number, number];
  corners: Array<[number, number, number]>;
}> = [
  // +X
  {
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
  },
  // -X
  {
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
  },
  // +Y
  {
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
  },
  // -Y
  {
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
  },
  // +Z
  {
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  },
  // -Z
  {
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  },
];

interface ExportBucket {
  spec: VoxelMaterial;
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
  vertCount: number;
}

function buildShapeExportBuckets(
  shape: VoxelShape,
  modelMaterials?: VoxelMaterial[],
  greedy = true
): ExportBucket[] {
  const scratch = new THREE.Color();
  const [px, py, pz] = shape.pivot;
  const voxels = shape.voxels;
  const matMap = shape.voxelMaterials;
  const hasMatMap = Boolean(matMap && Object.keys(matMap).length > 0);
  const buckets = new Map<string, ExportBucket>();

  const getSpec = (key: string) =>
    resolveVoxelMaterial(hasMatMap ? matMap![key] : null, modelMaterials, shape.finish, shape.materialOverrides);

  const ensureBucket = (spec: VoxelMaterial, key: string): ExportBucket => {
    let b = buckets.get(key);
    if (!b) {
      b = { spec, positions: [], normals: [], colors: [], indices: [], vertCount: 0 };
      buckets.set(key, b);
    }
    return b;
  };

  if (!greedy) {
    for (const key in voxels) {
      const hex = voxels[key];
      scratch.set(hex);
      const [x, y, z] = parseVoxelKey(key);
      const mySpec = getSpec(key);
      const myKey = materialKey(mySpec);
      const myTrans = isTransparentMaterial(mySpec);
      const bucket = ensureBucket(mySpec, myKey);

      for (let f = 0; f < 6; f++) {
        const def = FACE_DEFS[f];
        const [dx, dy, dz] = def.dir;
        const nKey = `${x + dx},${y + dy},${z + dz}`;
        if (voxels[nKey]) {
          if (!hasMatMap) continue;
          const nSpec = getSpec(nKey);
          const nTrans = isTransparentMaterial(nSpec);
          if (!nTrans || (myTrans && materialKey(nSpec) === myKey)) continue;
        }
        const vc = bucket.vertCount;
        for (let c = 0; c < 4; c++) {
          const [cx, cy, cz] = def.corners[c];
          bucket.positions.push(x + cx - px, y + cy - py, z + cz - pz);
          bucket.normals.push(dx, dy, dz);
          bucket.colors.push(scratch.r, scratch.g, scratch.b);
        }
        bucket.indices.push(vc, vc + 1, vc + 2, vc, vc + 2, vc + 3);
        bucket.vertCount = vc + 4;
      }
    }
    return Array.from(buckets.values()).filter((b) => b.vertCount > 0);
  }

  // Greedy quad-merging per face direction, slice, material, and hex color
  // Reduces triangle counts by 5x-20x in exported GLB/GLTF while keeping exact colors & PBR materials.
  const slices = [
    new Map<number, Map<number, Map<number, { hex: string; mKey: string; spec: VoxelMaterial }>>>(),
    new Map<number, Map<number, Map<number, { hex: string; mKey: string; spec: VoxelMaterial }>>>(),
    new Map<number, Map<number, Map<number, { hex: string; mKey: string; spec: VoxelMaterial }>>>(),
    new Map<number, Map<number, Map<number, { hex: string; mKey: string; spec: VoxelMaterial }>>>(),
    new Map<number, Map<number, Map<number, { hex: string; mKey: string; spec: VoxelMaterial }>>>(),
    new Map<number, Map<number, Map<number, { hex: string; mKey: string; spec: VoxelMaterial }>>>(),
  ];

  // Collect visible faces into 2D slice grids: slices[faceIdx] -> planeCoord -> u -> v -> cell
  const pushCell = (
    fIdx: number,
    plane: number,
    u: number,
    v: number,
    hex: string,
    mKey: string,
    spec: VoxelMaterial
  ) => {
    let pMap = slices[fIdx].get(plane);
    if (!pMap) {
      pMap = new Map();
      slices[fIdx].set(plane, pMap);
    }
    let uMap = pMap.get(u);
    if (!uMap) {
      uMap = new Map();
      pMap.set(u, uMap);
    }
    uMap.set(v, { hex, mKey, spec });
  };

  for (const key in voxels) {
    const hex = voxels[key];
    const [x, y, z] = parseVoxelKey(key);
    const mySpec = getSpec(key);
    const myKey = materialKey(mySpec);
    const myTrans = isTransparentMaterial(mySpec);

    for (let f = 0; f < 6; f++) {
      const [dx, dy, dz] = FACE_DEFS[f].dir;
      const nKey = `${x + dx},${y + dy},${z + dz}`;
      if (voxels[nKey]) {
        if (!hasMatMap) continue;
        const nSpec = getSpec(nKey);
        const nTrans = isTransparentMaterial(nSpec);
        if (!nTrans || (myTrans && materialKey(nSpec) === myKey)) continue;
      }
      // Map (x,y,z) to (plane, u, v) matching FACE_DEFS orientation
      if (f === 0 || f === 1) {
        pushCell(f, x, z, y, hex, myKey, mySpec); // +/-X: u=z, v=y
      } else if (f === 2 || f === 3) {
        pushCell(f, y, x, z, hex, myKey, mySpec); // +/-Y: u=x, v=z
      } else {
        pushCell(f, z, x, y, hex, myKey, mySpec); // +/-Z: u=x, v=y
      }
    }
  }

  for (let f = 0; f < 6; f++) {
    const [dx, dy, dz] = FACE_DEFS[f].dir;
    const pMap = slices[f];
    for (const [plane, uMap] of pMap.entries()) {
      const us = Array.from(uMap.keys()).sort((a, b) => a - b);
      // Track bounds of v in this plane for clean greedy expansion
      const vMinMap = new Map<number, number[]>();
      for (const u of us) {
        const vs = Array.from(uMap.get(u)!.keys()).sort((a, b) => a - b);
        vMinMap.set(u, vs);
      }

      for (const u of us) {
        const vMap = uMap.get(u)!;
        const vs = vMinMap.get(u)!;
        for (const v of vs) {
          const cell = vMap.get(v);
          if (!cell) continue;

          // Expand width along +u while identical hex & material
          let w = 1;
          while (true) {
            const nextVMap = uMap.get(u + w);
            const nc = nextVMap?.get(v);
            if (!nc || nc.hex !== cell.hex || nc.mKey !== cell.mKey) break;
            w++;
          }

          // Expand height along +v while entire row [u..u+w) matches
          let h = 1;
          outer: while (true) {
            for (let du = 0; du < w; du++) {
              const nc = uMap.get(u + du)?.get(v + h);
              if (!nc || nc.hex !== cell.hex || nc.mKey !== cell.mKey) break outer;
            }
            h++;
          }

          // Clear consumed cells
          for (let du = 0; du < w; du++) {
            const col = uMap.get(u + du)!;
            for (let dv = 0; dv < h; dv++) {
              col.delete(v + dv);
            }
          }

          // Emit merged quad with correct CCW outward winding matching FACE_DEFS
          const bucket = ensureBucket(cell.spec, cell.mKey);
          scratch.set(cell.hex);
          const vc = bucket.vertCount;
          let p0: [number, number, number];
          let p1: [number, number, number];
          let p2: [number, number, number];
          let p3: [number, number, number];

          if (f === 0) {
            // +X
            const fx = plane + 1 - px;
            p0 = [fx, v - py, u + w - pz];
            p1 = [fx, v - py, u - pz];
            p2 = [fx, v + h - py, u - pz];
            p3 = [fx, v + h - py, u + w - pz];
          } else if (f === 1) {
            // -X
            const fx = plane - px;
            p0 = [fx, v - py, u - pz];
            p1 = [fx, v - py, u + w - pz];
            p2 = [fx, v + h - py, u + w - pz];
            p3 = [fx, v + h - py, u - pz];
          } else if (f === 2) {
            // +Y
            const fy = plane + 1 - py;
            p0 = [u - px, fy, v + h - pz];
            p1 = [u + w - px, fy, v + h - pz];
            p2 = [u + w - px, fy, v - pz];
            p3 = [u - px, fy, v - pz];
          } else if (f === 3) {
            // -Y
            const fy = plane - py;
            p0 = [u - px, fy, v - pz];
            p1 = [u + w - px, fy, v - pz];
            p2 = [u + w - px, fy, v + h - pz];
            p3 = [u - px, fy, v + h - pz];
          } else if (f === 4) {
            // +Z
            const fz = plane + 1 - pz;
            p0 = [u - px, v - py, fz];
            p1 = [u + w - px, v - py, fz];
            p2 = [u + w - px, v + h - py, fz];
            p3 = [u - px, v + h - py, fz];
          } else {
            // -Z
            const fz = plane - pz;
            p0 = [u + w - px, v - py, fz];
            p1 = [u - px, v - py, fz];
            p2 = [u - px, v + h - py, fz];
            p3 = [u + w - px, v + h - py, fz];
          }

          bucket.positions.push(
            p0[0], p0[1], p0[2],
            p1[0], p1[1], p1[2],
            p2[0], p2[1], p2[2],
            p3[0], p3[1], p3[2]
          );
          for (let c = 0; c < 4; c++) {
            bucket.normals.push(dx, dy, dz);
            bucket.colors.push(scratch.r, scratch.g, scratch.b);
          }
          bucket.indices.push(vc, vc + 1, vc + 2, vc, vc + 2, vc + 3);
          bucket.vertCount = vc + 4;
        }
      }
    }
  }

  return Array.from(buckets.values()).filter((b) => b.vertCount > 0);
}

function buildExportScene(model: VoxelModel, greedy = true): { scene: THREE.Scene; dispose: () => void } {
  const scene = new THREE.Scene();
  scene.name = model.name || 'voxlshape_model';
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  for (const shape of model.shapes) {
    if (!shape.visible) continue;
    const buckets = buildShapeExportBuckets(shape, model.materials, greedy);
    if (buckets.length === 0) continue;

    const parent = buckets.length > 1 ? new THREE.Group() : null;
    if (parent) {
      parent.name = shape.name;
      parent.position.set(shape.position[0], shape.position[1], shape.position[2]);
      scene.add(parent);
    }

    for (const b of buckets) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.colors, 3));
      const idxAttr = b.vertCount <= 65535 ? new Uint16Array(b.indices) : new Uint32Array(b.indices);
      geo.setIndex(new THREE.BufferAttribute(idxAttr, 1));
      geo.computeBoundingSphere();

      const transparent = isTransparentMaterial(b.spec);
      const emissive = isEmissiveMaterial(b.spec);
      const mat = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: b.spec.roughness,
        metalness: b.spec.metalness,
        transparent,
        opacity: transparent ? Math.min(0.96, b.spec.opacity) : 1.0,
        clearcoat: b.spec.clearcoat ?? 0,
        clearcoatRoughness: Math.max(0.03, b.spec.roughness * 0.45),
        ior: b.spec.ior ?? 1.5,
        ...(emissive
          ? {
              emissive: new THREE.Color(0xffffff),
              emissiveIntensity: Math.max(0.25, b.spec.emissionStrength * 0.65),
            }
          : {}),
      });
      mat.name = b.spec.name;

      const mesh = new THREE.Mesh(geo, mat);
      if (parent) {
        mesh.name = `${shape.name}_${b.spec.name.replace(/\s+/g, '_')}`;
        parent.add(mesh);
      } else {
        mesh.name = shape.name;
        mesh.position.set(shape.position[0], shape.position[1], shape.position[2]);
        scene.add(mesh);
      }
      geos.push(geo);
      mats.push(mat);
    }
  }

  return {
    scene,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

/**
 * Export all visible shapes to GLB (binary GLTF 2.0) or GLTF (JSON)
 * for direct import into Blender, Godot, Unity, and Unreal Engine.
 * Uses greedy quad merging by default for 5x-20x smaller meshes.
 */
export async function exportModelToGLTF(
  model: VoxelModel,
  binary = true,
  greedy = true
): Promise<Blob> {
  const { scene, dispose } = buildExportScene(model, greedy);
  const exporter = new GLTFExporter();

  try {
    const result = await new Promise<ArrayBuffer | Record<string, unknown>>((resolve, reject) => {
      exporter.parse(
        scene,
        (res) => resolve(res as ArrayBuffer | Record<string, unknown>),
        (err) => reject(err),
        { binary }
      );
    });

    if (binary) {
      return new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' });
    }
    return new Blob([JSON.stringify(result, null, 2)], { type: 'model/gltf+json' });
  } finally {
    dispose();
  }
}

/**
 * Export all visible shapes as a Binary STL file for 3D printing.
 * Scales 1 voxel = 1 mm by default (customizable).
 */
export function exportModelToSTL(model: VoxelModel, voxelSizeMm = 2): ArrayBuffer {
  const triangles: Array<{
    n: [number, number, number];
    a: [number, number, number];
    b: [number, number, number];
    c: [number, number, number];
  }> = [];

  for (const shape of model.shapes) {
    if (!shape.visible) continue;
    const voxels = shape.voxels;
    const ox = shape.position[0] - shape.pivot[0];
    const oy = shape.position[1] - shape.pivot[1];
    const oz = shape.position[2] - shape.pivot[2];

    for (const key in voxels) {
      const [x, y, z] = parseVoxelKey(key);
      for (let f = 0; f < 6; f++) {
        const def = FACE_DEFS[f];
        const [dx, dy, dz] = def.dir;
        if (voxels[`${x + dx},${y + dy},${z + dz}`]) continue;

        // Convert Y-up (Three.js) to Z-up (3D slicers: Prusa/Cura/Bambu)
        const mapPt = (cIdx: number): [number, number, number] => {
          const [cx, cy, cz] = def.corners[cIdx];
          return [
            (x + cx + ox) * voxelSizeMm,
            -(z + cz + oz) * voxelSizeMm,
            (y + cy + oy) * voxelSizeMm,
          ];
        };
        const p0 = mapPt(0);
        const p1 = mapPt(1);
        const p2 = mapPt(2);
        const p3 = mapPt(3);
        const n: [number, number, number] = [dx, -dz, dy];

        triangles.push({ n, a: p0, b: p1, c: p2 });
        triangles.push({ n, a: p0, b: p2, c: p3 });
      }
    }
  }

  const bufLen = 84 + triangles.length * 50;
  const buffer = new ArrayBuffer(bufLen);
  const view = new DataView(buffer);

  // 80-byte ASCII header
  const header = 'voxlshape binary STL export';
  for (let i = 0; i < header.length; i++) {
    view.setUint8(i, header.charCodeAt(i));
  }
  view.setUint32(80, triangles.length, true);

  let offset = 84;
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    view.setFloat32(offset, t.n[0], true);
    view.setFloat32(offset + 4, t.n[1], true);
    view.setFloat32(offset + 8, t.n[2], true);

    view.setFloat32(offset + 12, t.a[0], true);
    view.setFloat32(offset + 16, t.a[1], true);
    view.setFloat32(offset + 20, t.a[2], true);

    view.setFloat32(offset + 24, t.b[0], true);
    view.setFloat32(offset + 28, t.b[1], true);
    view.setFloat32(offset + 32, t.b[2], true);

    view.setFloat32(offset + 36, t.c[0], true);
    view.setFloat32(offset + 40, t.c[1], true);
    view.setFloat32(offset + 44, t.c[2], true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  return buffer;
}
