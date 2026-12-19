import * as THREE from 'three';
import { MaterialFinish, PaletteSwatch, ShapeGroup, VoxelModel, VoxelShape } from '../types/voxel';
import {
  generateId,
  getShapeBounds,
  integerPivotForBounds,
  parseVoxelKey,
  voxelKey,
} from './voxelMath';

/**
 * Serialize a VoxelModel to a clean downloadable .voxlshape.json string
 */
export function exportModelToJson(model: VoxelModel): string {
  return JSON.stringify(model, null, 2);
}

/**
 * Parse a .voxlshape.json model file and return strictly voxel-perfect shapes & palette
 */
export function parseModelFromJson(raw: string): VoxelModel {
  const parsed = JSON.parse(raw);
  if (!parsed || !Array.isArray(parsed.shapes)) {
    throw new Error('Invalid voxlshape model file: missing shapes array.');
  }

  const shapes: VoxelShape[] = parsed.shapes.map((s: Partial<VoxelShape>, idx: number) => {
    const voxels = s.voxels && typeof s.voxels === 'object' ? { ...s.voxels } : {};
    const bounds = getShapeBounds(voxels);
    const pivot: [number, number, number] =
      Array.isArray(s.pivot) && s.pivot.length === 3
        ? [Math.round(Number(s.pivot[0])), Math.round(Number(s.pivot[1])), Math.round(Number(s.pivot[2]))]
        : integerPivotForBounds(bounds, 'bottom');

    return {
      id: generateId('shape'),
      name: typeof s.name === 'string' && s.name.trim() ? s.name : `Imported Shape ${idx + 1}`,
      visible: s.visible !== false,
      locked: Boolean(s.locked),
      position:
        Array.isArray(s.position) && s.position.length === 3
          ? [Math.round(Number(s.position[0])), Math.round(Number(s.position[1])), Math.round(Number(s.position[2]))]
          : [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      pivot,
      finish:
        s.finish === 'satin' ||
        s.finish === 'ceramic' ||
        s.finish === 'metal' ||
        s.finish === 'emissive' ||
        s.finish === 'glass'
          ? s.finish
          : 'matte',
      groupId: typeof s.groupId === 'string' ? s.groupId : undefined,
      voxels,
      generator: s.generator && typeof s.generator === 'object' ? { ...s.generator } : undefined,
      generatorPainted: Boolean(s.generatorPainted),
      tags: Array.isArray(s.tags) ? s.tags.filter((t): t is string => typeof t === 'string') : undefined,
      props: s.props && typeof s.props === 'object' && !Array.isArray(s.props) ? { ...s.props } : undefined,
    };
  });

  const palette: PaletteSwatch[] = Array.isArray(parsed.palette)
    ? parsed.palette
        .filter((p: Partial<PaletteSwatch>) => typeof p?.hex === 'string')
        .map((p: Partial<PaletteSwatch>) => ({
          id: generateId('sw'),
          hex: p.hex!,
          locked: Boolean(p.locked),
          ramp: p.ramp,
        }))
    : [];

  return {
    version: 1,
    id: generateId('model'),
    name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : 'Imported Model',
    shapes,
    groups: Array.isArray(parsed.groups) ? parsed.groups : undefined,
    palette,
    createdAt: parsed.createdAt || Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * Default MagicaVoxel 256-color fallback palette (used when a .vox file has no RGBA chunk)
 */
function getDefaultVoxPalette(): string[] {
  const pal: string[] = ['#000000'];
  for (let i = 1; i < 256; i++) {
    const r = ((i * 53) % 200) + 45;
    const g = ((i * 97) % 200) + 45;
    const b = ((i * 149) % 200) + 45;
    pal.push(
      '#' +
        r.toString(16).padStart(2, '0') +
        g.toString(16).padStart(2, '0') +
        b.toString(16).padStart(2, '0')
    );
  }
  return pal;
}

function readVoxDict(view: DataView, decoder: TextDecoder, start: number): { dict: Record<string, string>; next: number } {
  let p = start;
  const count = view.getInt32(p, true);
  p += 4;
  const dict: Record<string, string> = {};
  for (let i = 0; i < count; i++) {
    const kLen = view.getInt32(p, true);
    p += 4;
    const k = decoder.decode(new Uint8Array(view.buffer, p, kLen));
    p += kLen;
    const vLen = view.getInt32(p, true);
    p += 4;
    const v = decoder.decode(new Uint8Array(view.buffer, p, vLen));
    p += vLen;
    dict[k] = v;
  }
  return { dict, next: p };
}

/**
 * Parse a binary MagicaVoxel (.vox) file into voxel-perfect VoxelShapes.
 * Supports SIZE, XYZI, RGBA, and multi-model scene graph nTRN/nSHP translations!
 */
type Mat3 = [
  [number, number, number],
  [number, number, number],
  [number, number, number],
];

const IDENTITY_MAT3: Mat3 = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

function decodeVoxRotation(rByte: number): Mat3 {
  const idx0 = rByte & 0x3;
  const idx1 = (rByte >> 2) & 0x3;
  const idx2 = 3 - idx0 - idx1;
  if (idx0 > 2 || idx1 > 2 || idx2 < 0 || idx2 > 2 || idx0 === idx1) {
    return IDENTITY_MAT3;
  }
  const s0 = rByte & (1 << 4) ? -1 : 1;
  const s1 = rByte & (1 << 5) ? -1 : 1;
  const s2 = rByte & (1 << 6) ? -1 : 1;
  const m: Mat3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  m[0][idx0] = s0;
  m[1][idx1] = s1;
  m[2][idx2] = s2;
  return m;
}

function mulMat3(a: Mat3, b: Mat3): Mat3 {
  const out: Mat3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r][c] = a[r][0] * b[0][c] + a[r][1] * b[1][c] + a[r][2] * b[2][c];
    }
  }
  return out;
}

function mulMat3Vec(m: Mat3, v: [number, number, number]): [number, number, number] {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

function mapVoxMaterialToFinish(dict: Record<string, string>): {
  finish: MaterialFinish;
  alpha?: number;
} {
  const t = (dict._type || '_diffuse').toLowerCase();
  const rough = dict._rough !== undefined ? Number(dict._rough) : 0.85;
  const metal = dict._metal !== undefined ? Number(dict._metal) : 0;
  const emit = dict._emit !== undefined ? Number(dict._emit) : 0;
  const trans = dict._trans !== undefined ? Number(dict._trans) : 0;
  const alphaFloat = dict._alpha !== undefined ? Number(dict._alpha) : undefined;
  const alpha =
    alphaFloat !== undefined && Number.isFinite(alphaFloat)
      ? Math.max(0, Math.min(255, Math.round(alphaFloat * 255)))
      : undefined;

  if (t === '_emit' || emit > 0) return { finish: 'emissive', alpha };
  if (t === '_glass' || trans > 0.1 || (alpha !== undefined && alpha < 235)) {
    return { finish: 'glass', alpha: alpha ?? 140 };
  }
  if (t === '_metal' || metal >= 0.5) return { finish: 'metal', alpha };
  if (Number.isFinite(rough) && rough <= 0.25) return { finish: 'ceramic', alpha };
  if (Number.isFinite(rough) && rough <= 0.55) return { finish: 'satin', alpha };
  return { finish: 'matte', alpha };
}

export function parseMagicaVoxelBuffer(buffer: ArrayBuffer, fileName = 'Vox Model'): VoxelModel {
  const view = new DataView(buffer);
  const decoder = new TextDecoder('ascii');

  const readStr = (offset: number, len: number) =>
    decoder.decode(new Uint8Array(buffer, offset, len));

  if (buffer.byteLength < 20 || readStr(0, 4) !== 'VOX ') {
    throw new Error('Invalid .vox file header.');
  }

  // Store raw MagicaVoxel Z-up coordinates so node rotations (_r) compose accurately before converting to Y-up
  const rawModels: Array<{
    sizeZup: [number, number, number];
    voxelsZup: Array<[number, number, number, number]>;
  }> = [];
  let paletteHex: string[] | null = null;
  let paletteAlpha: number[] | null = null;
  const matlByIndex = new Map<number, { finish: MaterialFinish; alpha?: number }>();
  let pendingSizeZup: [number, number, number] = [16, 16, 16];

  // Full scene graph node maps (nTRN, nGRP, nSHP)
  const trnNodes = new Map<
    number,
    {
      childId: number;
      name?: string;
      hidden?: boolean;
      t: [number, number, number];
      r: Mat3;
    }
  >();
  const grpNodes = new Map<number, number[]>(); // nodeId -> child nodeIds
  const shpNodes = new Map<number, number[]>(); // nodeId -> modelIds
  const referencedChildren = new Set<number>();

  const readChunks = (start: number, end: number) => {
    let pos = start;
    while (pos + 12 <= end) {
      const id = readStr(pos, 4);
      const contentBytes = view.getUint32(pos + 4, true);
      const childBytes = view.getUint32(pos + 8, true);
      const contentStart = pos + 12;
      const childrenStart = contentStart + contentBytes;

      if (id === 'SIZE' && contentBytes >= 12) {
        const sx = view.getInt32(contentStart, true);
        const sy = view.getInt32(contentStart + 4, true);
        const sz = view.getInt32(contentStart + 8, true);
        pendingSizeZup = [sx, sy, sz];
      } else if (id === 'XYZI' && contentBytes >= 4) {
        const numVoxels = view.getUint32(contentStart, true);
        const list: Array<[number, number, number, number]> = [];
        let p = contentStart + 4;
        for (let i = 0; i < numVoxels && p + 4 <= childrenStart; i++) {
          const x = view.getUint8(p);
          const y = view.getUint8(p + 1);
          const z = view.getUint8(p + 2);
          const ci = view.getUint8(p + 3);
          list.push([x, y, z, ci]);
          p += 4;
        }
        rawModels.push({ sizeZup: pendingSizeZup, voxelsZup: list });
      } else if (id === 'RGBA' && contentBytes >= 1024) {
        paletteHex = ['#000000'];
        paletteAlpha = [255];
        for (let i = 0; i < 255; i++) {
          const r = view.getUint8(contentStart + i * 4);
          const g = view.getUint8(contentStart + i * 4 + 1);
          const b = view.getUint8(contentStart + i * 4 + 2);
          const a = view.getUint8(contentStart + i * 4 + 3);
          paletteHex.push(
            '#' +
              r.toString(16).padStart(2, '0') +
              g.toString(16).padStart(2, '0') +
              b.toString(16).padStart(2, '0')
          );
          paletteAlpha.push(a);
        }
      } else if (id === 'MATL' && contentBytes >= 8) {
        try {
          const matId = view.getInt32(contentStart, true);
          const { dict } = readVoxDict(view, decoder, contentStart + 4);
          matlByIndex.set(matId, mapVoxMaterialToFinish(dict));
        } catch {
          // Ignore malformed MATL chunks
        }
      } else if (id === 'nTRN' && contentBytes >= 28) {
        try {
          let p = contentStart;
          const nodeId = view.getInt32(p, true);
          p += 4;
          const attr = readVoxDict(view, decoder, p);
          p = attr.next;
          const childId = view.getInt32(p, true);
          p += 4;
          p += 8; // reservedId + layerId
          const numFrames = view.getInt32(p, true);
          p += 4;
          let t: [number, number, number] = [0, 0, 0];
          let r: Mat3 = IDENTITY_MAT3;
          if (numFrames > 0) {
            const frame = readVoxDict(view, decoder, p);
            if (frame.dict._t) {
              const parts = frame.dict._t.split(' ').map(Number);
              if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
                t = [parts[0], parts[1], parts[2]];
              }
            }
            if (frame.dict._r !== undefined) {
              const rByte = parseInt(frame.dict._r, 10);
              if (!Number.isNaN(rByte)) {
                r = decodeVoxRotation(rByte);
              }
            }
          }
          referencedChildren.add(childId);
          trnNodes.set(nodeId, {
            childId,
            name: attr.dict._name,
            hidden: attr.dict._hidden === '1',
            t,
            r,
          });
        } catch {
          // Ignore malformed optional nTRN chunks
        }
      } else if (id === 'nGRP' && contentBytes >= 12) {
        try {
          let p = contentStart;
          const nodeId = view.getInt32(p, true);
          p += 4;
          const attr = readVoxDict(view, decoder, p);
          p = attr.next;
          const numChildren = view.getInt32(p, true);
          p += 4;
          const children: number[] = [];
          for (let i = 0; i < numChildren && p + 4 <= childrenStart; i++) {
            const cid = view.getInt32(p, true);
            p += 4;
            children.push(cid);
            referencedChildren.add(cid);
          }
          grpNodes.set(nodeId, children);
        } catch {
          // Ignore malformed optional nGRP chunks
        }
      } else if (id === 'nSHP' && contentBytes >= 12) {
        try {
          let p = contentStart;
          const nodeId = view.getInt32(p, true);
          p += 4;
          const attr = readVoxDict(view, decoder, p);
          p = attr.next;
          const numModels = view.getInt32(p, true);
          p += 4;
          const ids: number[] = [];
          for (let i = 0; i < numModels && p + 4 <= childrenStart; i++) {
            ids.push(view.getInt32(p, true));
            p += 4;
            const mAttr = readVoxDict(view, decoder, p);
            p = mAttr.next;
          }
          shpNodes.set(nodeId, ids);
        } catch {
          // Ignore malformed optional nSHP chunks
        }
      }

      if (childBytes > 0) {
        readChunks(childrenStart, childrenStart + childBytes);
      }
      pos = childrenStart + childBytes;
    }
  };

  readChunks(8, buffer.byteLength);

  const pal = paletteHex || getDefaultVoxPalette();
  const palAlpha = paletteAlpha || [];
  const usedColorMeta = new Map<string, { hex: string; alpha?: number; finish?: MaterialFinish }>();
  const baseName = fileName.replace(/\.vox$/i, '');

  const buildShapeFromRawModel = (
    modelIdx: number,
    opts: {
      name?: string;
      visible?: boolean;
      groupId?: string;
      worldT: [number, number, number];
      worldR: Mat3;
    }
  ): VoxelShape | null => {
    const rm = rawModels[modelIdx];
    if (!rm) return null;

    const halfX = Math.floor(rm.sizeZup[0] / 2);
    const halfY = Math.floor(rm.sizeZup[1] / 2);
    const halfZ = Math.floor(rm.sizeZup[2] / 2);
    const isRotIdentity =
      opts.worldR[0][0] === 1 &&
      opts.worldR[1][1] === 1 &&
      opts.worldR[2][2] === 1;

    const map: Record<string, string> = {};
    const finishCounts = new Map<MaterialFinish, number>();

    for (const [x, y, z, ci] of rm.voxelsZup) {
      const hex = pal[ci] || '#9aa5b1';
      const matInfo = matlByIndex.get(ci);
      const rawAlpha = matInfo?.alpha ?? palAlpha[ci];
      const alpha =
        rawAlpha !== undefined && rawAlpha < 255 ? Math.max(0, Math.min(255, rawAlpha)) : undefined;
      const finish = matInfo?.finish;

      if (!usedColorMeta.has(hex)) {
        usedColorMeta.set(hex, { hex, alpha, finish });
      }
      if (finish) {
        finishCounts.set(finish, (finishCounts.get(finish) || 0) + 1);
      }

      if (isRotIdentity) {
        // Preserve standard Y-up orientation: (x, z, sizeY - 1 - y)
        const vx = x;
        const vy = z;
        const vz = rm.sizeZup[1] - 1 - y;
        map[voxelKey(vx, vy, vz)] = hex;
      } else {
        // Rotate centered Z-up voxel around model center by worldR, then map to Y-up
        const rot = mulMat3Vec(opts.worldR, [x - halfX, y - halfY, z - halfZ]);
        const rx = Math.round(rot[0]);
        const ry = Math.round(rot[2]);
        const rz = Math.round(-rot[1]);
        map[voxelKey(rx, ry, rz)] = hex;
      }
    }

    const bounds = getShapeBounds(map);
    const pivot: [number, number, number] = isRotIdentity
      ? integerPivotForBounds(bounds, 'bottom')
      : [0, 0, 0];

    // Pick dominant non-matte material finish if present, otherwise matte
    let shapeFinish: MaterialFinish = 'matte';
    let bestCount = 0;
    for (const [fin, count] of finishCounts.entries()) {
      if (fin !== 'matte' && count > bestCount) {
        shapeFinish = fin;
        bestCount = count;
      }
    }

    // MagicaVoxel Z-up _t -> Three.js / Godot Y-up: (tx, tz, -ty)
    const pos: [number, number, number] = [
      Math.round(opts.worldT[0]),
      Math.round(opts.worldT[2]),
      Math.round(-opts.worldT[1]),
    ];

    return {
      id: generateId('shape'),
      name:
        opts.name ||
        (rawModels.length === 1 ? baseName : `${baseName} Part ${modelIdx + 1}`),
      visible: opts.visible !== false,
      locked: false,
      groupId: opts.groupId,
      position: pos,
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      pivot,
      finish: shapeFinish,
      voxels: map,
    };
  };

  const groups: ShapeGroup[] = [];
  const shapes: VoxelShape[] = [];
  const usedModelIndices = new Set<number>();

  if (trnNodes.size > 0 && (grpNodes.size > 0 || shpNodes.size > 0)) {
    const visited = new Set<number>();
    const walkNode = (
      nodeId: number,
      parentGroupId: string | undefined,
      parentT: [number, number, number],
      parentR: Mat3,
      inheritedName: string | undefined,
      inheritedHidden: boolean
    ) => {
      if (visited.has(nodeId)) return;
      visited.add(nodeId);

      const trn = trnNodes.get(nodeId);
      if (trn) {
        const rotatedT = mulMat3Vec(parentR, trn.t);
        const nextT: [number, number, number] = [
          parentT[0] + rotatedT[0],
          parentT[1] + rotatedT[1],
          parentT[2] + rotatedT[2],
        ];
        const nextR = mulMat3(parentR, trn.r);
        walkNode(
          trn.childId,
          parentGroupId,
          nextT,
          nextR,
          trn.name || inheritedName,
          inheritedHidden || Boolean(trn.hidden)
        );
        return;
      }

      const grpChildren = grpNodes.get(nodeId);
      if (grpChildren) {
        // Skip wrapping an unnamed root group when there are no nested groups
        const createFolder = Boolean(inheritedName) || parentGroupId !== undefined;
        let nextGroupId = parentGroupId;
        if (createFolder) {
          const gid = generateId('grp');
          groups.push({
            id: gid,
            name: inheritedName || `Group ${groups.length + 1}`,
            parentId: parentGroupId,
            visible: !inheritedHidden,
            locked: false,
            collapsed: false,
          });
          nextGroupId = gid;
        }
        for (const cid of grpChildren) {
          walkNode(cid, nextGroupId, parentT, parentR, undefined, inheritedHidden);
        }
        return;
      }

      const shpModelIds = shpNodes.get(nodeId);
      if (shpModelIds) {
        for (const mId of shpModelIds) {
          usedModelIndices.add(mId);
          const created = buildShapeFromRawModel(mId, {
            name: inheritedName,
            visible: !inheritedHidden,
            groupId: parentGroupId,
            worldT: parentT,
            worldR: parentR,
          });
          if (created) shapes.push(created);
        }
      }
    };

    const roots = Array.from(trnNodes.keys()).filter((nid) => !referencedChildren.has(nid));
    for (const rootId of roots) {
      walkNode(rootId, undefined, [0, 0, 0], IDENTITY_MAT3, undefined, false);
    }
  }

  // Fallback for simple single-model or unreferenced models
  for (let idx = 0; idx < rawModels.length; idx++) {
    if (usedModelIndices.has(idx)) continue;
    const created = buildShapeFromRawModel(idx, {
      worldT: [0, 0, 0],
      worldR: IDENTITY_MAT3,
    });
    if (created) shapes.push(created);
  }

  // Ground multi-chunk models cleanly so minimum Y >= 0 if needed
  if (shapes.length > 1) {
    let minWorldY = Infinity;
    for (const s of shapes) {
      const b = getShapeBounds(s.voxels);
      if (b.count > 0) {
        const wy = b.min[1] - s.pivot[1] + s.position[1];
        if (wy < minWorldY) minWorldY = wy;
      }
    }
    if (Number.isFinite(minWorldY) && minWorldY < 0) {
      const lift = Math.ceil(-minWorldY);
      for (const s of shapes) {
        s.position[1] += lift;
      }
    }
  }

  return {
    version: 1,
    id: generateId('model'),
    name: baseName,
    groups: groups.length > 0 ? groups : undefined,
    shapes,
    palette: Array.from(usedColorMeta.values())
      .slice(0, 256)
      .map((entry) => ({
        id: generateId('sw'),
        hex: entry.hex,
        ...(entry.alpha !== undefined ? { alpha: entry.alpha } : {}),
        ...(entry.finish ? { finish: entry.finish } : {}),
      })),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

// ============================================================
// Universal MagicaVoxel (.vox) Binary Exporter (Spec v150)
// ============================================================

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const num = parseInt(full, 16) || 0;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function encodeAscii(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0x7f;
  }
  return bytes;
}

function makeChunk(id: string, content: Uint8Array, children: Uint8Array[] = []): Uint8Array {
  const childBytes = children.reduce((acc, c) => acc + c.byteLength, 0);
  const total = 12 + content.byteLength + childBytes;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);

  out.set(encodeAscii(id), 0);
  view.setUint32(4, content.byteLength, true);
  view.setUint32(8, childBytes, true);
  out.set(content, 12);

  let offset = 12 + content.byteLength;
  for (const child of children) {
    out.set(child, offset);
    offset += child.byteLength;
  }
  return out;
}

function encodeDict(entries: Array<[string, string]>): Uint8Array {
  let byteLen = 4;
  for (const [k, v] of entries) {
    byteLen += 4 + k.length + 4 + v.length;
  }
  const out = new Uint8Array(byteLen);
  const view = new DataView(out.buffer);
  let p = 0;
  view.setInt32(p, entries.length, true);
  p += 4;
  for (const [k, v] of entries) {
    view.setInt32(p, k.length, true);
    p += 4;
    out.set(encodeAscii(k), p);
    p += k.length;
    view.setInt32(p, v.length, true);
    p += 4;
    out.set(encodeAscii(v), p);
    p += v.length;
  }
  return out;
}

function makeSizeChunk(sx: number, sy: number, sz: number): Uint8Array {
  const buf = new Uint8Array(12);
  const view = new DataView(buf.buffer);
  view.setInt32(0, sx, true);
  view.setInt32(4, sy, true);
  view.setInt32(8, sz, true);
  return makeChunk('SIZE', buf);
}

function makeXyziChunk(voxels: Array<[number, number, number, number]>): Uint8Array {
  const buf = new Uint8Array(4 + voxels.length * 4);
  const view = new DataView(buf.buffer);
  view.setUint32(0, voxels.length, true);
  let p = 4;
  for (let i = 0; i < voxels.length; i++) {
    const [x, y, z, ci] = voxels[i];
    buf[p++] = x & 0xff;
    buf[p++] = y & 0xff;
    buf[p++] = z & 0xff;
    buf[p++] = ci & 0xff;
  }
  return makeChunk('XYZI', buf);
}

function makeRgbaChunk(paletteRgb: Array<[number, number, number]>): Uint8Array {
  // MagicaVoxel spec: 256 RGBA entries (1024 bytes).
  // Entries 0..254 correspond to colorIndex 1..255; entry 255 is unused zero padding.
  const buf = new Uint8Array(1024);
  for (let i = 0; i < 255; i++) {
    const rgb = paletteRgb[i];
    if (rgb) {
      buf[i * 4] = rgb[0];
      buf[i * 4 + 1] = rgb[1];
      buf[i * 4 + 2] = rgb[2];
      buf[i * 4 + 3] = 255;
    } else {
      buf[i * 4] = 0;
      buf[i * 4 + 1] = 0;
      buf[i * 4 + 2] = 0;
      buf[i * 4 + 3] = 255;
    }
  }
  // Entry 255 is always 0,0,0,0 per MagicaVoxel spec
  return makeChunk('RGBA', buf);
}

function makeTrnChunk(
  nodeId: number,
  childNodeId: number,
  layerId: number,
  translation?: [number, number, number],
  name?: string
): Uint8Array {
  const nodeAttrs = encodeDict(name ? [['_name', name]] : []);
  const frameAttrs = encodeDict(
    translation ? [['_t', `${translation[0]} ${translation[1]} ${translation[2]}`]] : []
  );
  const buf = new Uint8Array(4 + nodeAttrs.byteLength + 16 + frameAttrs.byteLength);
  const view = new DataView(buf.buffer);
  let p = 0;
  view.setInt32(p, nodeId, true);
  p += 4;
  buf.set(nodeAttrs, p);
  p += nodeAttrs.byteLength;
  view.setInt32(p, childNodeId, true);
  p += 4;
  view.setInt32(p, -1, true); // reservedId must be -1
  p += 4;
  view.setInt32(p, layerId, true);
  p += 4;
  view.setInt32(p, 1, true); // numFrames = 1
  p += 4;
  buf.set(frameAttrs, p);
  return makeChunk('nTRN', buf);
}

function makeGrpChunk(nodeId: number, childIds: number[]): Uint8Array {
  const nodeAttrs = encodeDict([]);
  const buf = new Uint8Array(4 + nodeAttrs.byteLength + 4 + childIds.length * 4);
  const view = new DataView(buf.buffer);
  let p = 0;
  view.setInt32(p, nodeId, true);
  p += 4;
  buf.set(nodeAttrs, p);
  p += nodeAttrs.byteLength;
  view.setInt32(p, childIds.length, true);
  p += 4;
  for (const cid of childIds) {
    view.setInt32(p, cid, true);
    p += 4;
  }
  return makeChunk('nGRP', buf);
}

function makeShpChunk(nodeId: number, modelId: number): Uint8Array {
  const nodeAttrs = encodeDict([]);
  const modelAttrs = encodeDict([]);
  const buf = new Uint8Array(4 + nodeAttrs.byteLength + 4 + 4 + modelAttrs.byteLength);
  const view = new DataView(buf.buffer);
  let p = 0;
  view.setInt32(p, nodeId, true);
  p += 4;
  buf.set(nodeAttrs, p);
  p += nodeAttrs.byteLength;
  view.setInt32(p, 1, true); // numModels = 1
  p += 4;
  view.setInt32(p, modelId, true);
  p += 4;
  buf.set(modelAttrs, p);
  return makeChunk('nSHP', buf);
}

/**
 * Internal helper: builds a spec-compliant MagicaVoxel v150 (.vox) binary buffer
 * from deduplicated integer voxel tuples + color frequency map.
 * Supports single-model <= 256³ and automatic scene-graph chunk tiling for > 256³.
 */
function buildMagicaVoxelBuffer(
  entries: Iterable<[number, number, number, string]>,
  colorCounts: Map<string, number>,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  hasAny: boolean
): ArrayBuffer {
  if (!hasAny) {
    const emptyMain = makeChunk('MAIN', new Uint8Array(0), [
      makeSizeChunk(1, 1, 1),
      makeXyziChunk([]),
      makeRgbaChunk([[255, 255, 255]]),
    ]);
    const out = new Uint8Array(8 + emptyMain.byteLength);
    const view = new DataView(out.buffer);
    out.set(encodeAscii('VOX '), 0);
    view.setUint32(4, 150, true);
    out.set(emptyMain, 8);
    return out.buffer;
  }

  // Build optimal <= 255-color palette sorted by frequency, with nearest-color quantization for overflow
  const sortedHexes = Array.from(colorCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([h]) => h);

  const paletteHexes = sortedHexes.slice(0, 255);
  const paletteRgb: Array<[number, number, number]> = paletteHexes.map(parseHexRgb);
  const colorToIndex = new Map<string, number>();
  paletteHexes.forEach((h, i) => colorToIndex.set(h, i + 1)); // 1-based index per MagicaVoxel spec

  const resolveColorIndex = (hex: string): number => {
    const exact = colorToIndex.get(hex);
    if (exact !== undefined) return exact;
    const [r, g, b] = parseHexRgb(hex);
    let bestIdx = 1;
    let bestDist = Infinity;
    for (let i = 0; i < paletteRgb.length; i++) {
      const [pr, pg, pb] = paletteRgb[i];
      const dr = r - pr;
      const dg = g - pg;
      const db = b - pb;
      const dist = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i + 1;
      }
    }
    colorToIndex.set(hex, bestIdx);
    return bestIdx;
  };

  const spanX = maxX - minX + 1;
  const spanY = maxY - minY + 1;
  const spanZ = maxZ - minZ + 1;

  const children: Uint8Array[] = [];

  if (spanX <= 256 && spanY <= 256 && spanZ <= 256) {
    // Standard single-model MagicaVoxel v150 (universally supported everywhere)
    const voxels: Array<[number, number, number, number]> = [];
    for (const [wx, wy, wz, hex] of entries) {
      const lx = wx - minX;
      const ly = wy - minY;
      const lz = wz - minZ;
      // Three.js Y-up -> MagicaVoxel Z-up: (x, depth - 1 - z, y)
      voxels.push([lx, spanZ - 1 - lz, ly, resolveColorIndex(hex)]);
    }

    children.push(makeSizeChunk(spanX, spanZ, spanY));
    children.push(makeXyziChunk(voxels));
    children.push(makeRgbaChunk(paletteRgb));
  } else {
    // Unlimited model > 256³: tile into 256×256×256 chunks with standard v150 scene graph (nTRN/nGRP/nSHP)
    const CHUNK = 256;
    const buckets = new Map<
      string,
      { cx: number; cy: number; cz: number; voxels: Array<[number, number, number, number]> }
    >();

    for (const [wx, wy, wz, hex] of entries) {
      const lx = wx - minX;
      const ly = wy - minY;
      const lz = wz - minZ;
      const mvX = lx;
      const mvY = spanZ - 1 - lz;
      const mvZ = ly;

      const cx = Math.floor(mvX / CHUNK);
      const cy = Math.floor(mvY / CHUNK);
      const cz = Math.floor(mvZ / CHUNK);
      const bk = `${cx},${cy},${cz}`;
      let bucket = buckets.get(bk);
      if (!bucket) {
        bucket = { cx, cy, cz, voxels: [] };
        buckets.set(bk, bucket);
      }
      bucket.voxels.push([
        mvX - cx * CHUNK,
        mvY - cy * CHUNK,
        mvZ - cz * CHUNK,
        resolveColorIndex(hex),
      ]);
    }

    const bucketList = Array.from(buckets.values());
    const chunkSizes: Array<[number, number, number]> = [];

    for (const b of bucketList) {
      let bMaxX = 0, bMaxY = 0, bMaxZ = 0;
      for (const [vx, vy, vz] of b.voxels) {
        if (vx > bMaxX) bMaxX = vx;
        if (vy > bMaxY) bMaxY = vy;
        if (vz > bMaxZ) bMaxZ = vz;
      }
      const sx = bMaxX + 1;
      const sy = bMaxY + 1;
      const sz = bMaxZ + 1;
      chunkSizes.push([sx, sy, sz]);
      children.push(makeSizeChunk(sx, sy, sz));
      children.push(makeXyziChunk(b.voxels));
    }

    const childTrnIds: number[] = [];
    const graphChunks: Uint8Array[] = [];
    let nextNodeId = 2;

    bucketList.forEach((b, modelIdx) => {
      const trnId = nextNodeId++;
      const shpId = nextNodeId++;
      childTrnIds.push(trnId);
      const [sx, sy, sz] = chunkSizes[modelIdx];
      const tx = b.cx * CHUNK + Math.floor(sx / 2);
      const ty = b.cy * CHUNK + Math.floor(sy / 2);
      const tz = b.cz * CHUNK + Math.floor(sz / 2);
      graphChunks.push(makeTrnChunk(trnId, shpId, 0, [tx, ty, tz], `Chunk_${modelIdx + 1}`));
      graphChunks.push(makeShpChunk(shpId, modelIdx));
    });

    children.push(makeTrnChunk(0, 1, -1));
    children.push(makeGrpChunk(1, childTrnIds));
    children.push(...graphChunks);
    children.push(makeRgbaChunk(paletteRgb));
  }

  const mainChunk = makeChunk('MAIN', new Uint8Array(0), children);
  const out = new Uint8Array(8 + mainChunk.byteLength);
  const view = new DataView(out.buffer);
  out.set(encodeAscii('VOX '), 0);
  view.setUint32(4, 150, true);
  out.set(mainChunk, 8);
  return out.buffer;
}

/**
 * Exports all visible shapes to a 100% spec-compliant MagicaVoxel v150 (.vox) binary buffer.
 */
export function exportModelToMagicaVoxel(model: VoxelModel): ArrayBuffer {
  const deduped = new Map<string, [number, number, number, string]>();
  const colorCounts = new Map<string, number>();

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const shape of model.shapes) {
    if (!shape.visible) continue;
    const px = Math.round(shape.position[0]);
    const py = Math.round(shape.position[1]);
    const pz = Math.round(shape.position[2]);
    const pivX = Math.round(shape.pivot[0]);
    const pivY = Math.round(shape.pivot[1]);
    const pivZ = Math.round(shape.pivot[2]);
    const vox = shape.voxels;

    for (const k in vox) {
      const [vx, vy, vz] = parseVoxelKey(k);
      const wx = vx - pivX + px;
      const wy = vy - pivY + py;
      const wz = vz - pivZ + pz;
      const hex = vox[k].toLowerCase();
      deduped.set(`${wx},${wy},${wz}`, [wx, wy, wz, hex]);
      colorCounts.set(hex, (colorCounts.get(hex) || 0) + 1);

      if (wx < minX) minX = wx;
      if (wy < minY) minY = wy;
      if (wz < minZ) minZ = wz;
      if (wx > maxX) maxX = wx;
      if (wy > maxY) maxY = wy;
      if (wz > maxZ) maxZ = wz;
    }
  }

  return buildMagicaVoxelBuffer(
    deduped.values(),
    colorCounts,
    minX,
    minY,
    minZ,
    maxX,
    maxY,
    maxZ,
    deduped.size > 0
  );
}

/**
 * Exports a single standalone VoxelShape to a 100% spec-compliant MagicaVoxel v150 (.vox) file.
 * Fast path: skips deduplication map since keys inside one shape are already unique.
 */
export function exportShapeToMagicaVoxel(shape: VoxelShape): ArrayBuffer {
  const colorCounts = new Map<string, number>();
  const list: Array<[number, number, number, string]> = [];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const vox = shape.voxels;

  for (const k in vox) {
    const [vx, vy, vz] = parseVoxelKey(k);
    const hex = vox[k].toLowerCase();
    list.push([vx, vy, vz, hex]);
    colorCounts.set(hex, (colorCounts.get(hex) || 0) + 1);
    if (vx < minX) minX = vx;
    if (vy < minY) minY = vy;
    if (vz < minZ) minZ = vz;
    if (vx > maxX) maxX = vx;
    if (vy > maxY) maxY = vy;
    if (vz > maxZ) maxZ = vz;
  }

  return buildMagicaVoxelBuffer(
    list,
    colorCounts,
    minX,
    minY,
    minZ,
    maxX,
    maxY,
    maxZ,
    list.length > 0
  );
}

// ============================================================
// Zero-Dependency Spec-Compliant PKZIP Writer (STORE + IEEE CRC-32)
// Used to bundle every shape as its own standalone .vox file reliably
// ============================================================
let _crcTable: Uint32Array | null = null;
function getCrc32Table(): Uint32Array {
  if (_crcTable) return _crcTable;
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  _crcTable = table;
  return table;
}

function crc32(bytes: Uint8Array): number {
  const table = getCrc32Table();
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = table[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipArchive(
  files: Array<{ name: string; data: Uint8Array }>
): Uint8Array {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const prepared = files.map((f) => {
    const nameBytes = encoder.encode(f.name);
    const checksum = crc32(f.data);
    return { nameBytes, data: f.data, checksum };
  });

  let localTotal = 0;
  let centralTotal = 0;
  for (const item of prepared) {
    localTotal += 30 + item.nameBytes.length + item.data.length;
    centralTotal += 46 + item.nameBytes.length;
  }

  const out = new Uint8Array(localTotal + centralTotal + 22);
  const view = new DataView(out.buffer);
  const offsets: number[] = [];

  let pos = 0;
  // 1. Local file headers + payloads
  for (const item of prepared) {
    offsets.push(pos);
    view.setUint32(pos, 0x04034b50, true); // Local header signature
    view.setUint16(pos + 4, 20, true); // Version needed (2.0)
    view.setUint16(pos + 6, 0x0800, true); // UTF-8 filename flag
    view.setUint16(pos + 8, 0, true); // Compression method 0 = STORE
    view.setUint16(pos + 10, dosTime, true);
    view.setUint16(pos + 12, dosDate, true);
    view.setUint32(pos + 14, item.checksum, true);
    view.setUint32(pos + 18, item.data.length, true); // Compressed size
    view.setUint32(pos + 22, item.data.length, true); // Uncompressed size
    view.setUint16(pos + 26, item.nameBytes.length, true);
    view.setUint16(pos + 28, 0, true); // Extra length
    out.set(item.nameBytes, pos + 30);
    pos += 30 + item.nameBytes.length;
    out.set(item.data, pos);
    pos += item.data.length;
  }

  const centralStart = pos;
  // 2. Central directory records
  for (let i = 0; i < prepared.length; i++) {
    const item = prepared[i];
    view.setUint32(pos, 0x02014b50, true); // Central dir signature
    view.setUint16(pos + 4, 20, true); // Version made by
    view.setUint16(pos + 6, 20, true); // Version needed
    view.setUint16(pos + 8, 0x0800, true); // UTF-8 flag
    view.setUint16(pos + 10, 0, true); // STORE
    view.setUint16(pos + 12, dosTime, true);
    view.setUint16(pos + 14, dosDate, true);
    view.setUint32(pos + 16, item.checksum, true);
    view.setUint32(pos + 20, item.data.length, true);
    view.setUint32(pos + 24, item.data.length, true);
    view.setUint16(pos + 28, item.nameBytes.length, true);
    view.setUint16(pos + 30, 0, true); // Extra length
    view.setUint16(pos + 32, 0, true); // Comment length
    view.setUint16(pos + 34, 0, true); // Disk number
    view.setUint16(pos + 36, 0, true); // Internal attrs
    view.setUint32(pos + 38, 0, true); // External attrs
    view.setUint32(pos + 42, offsets[i], true); // Relative offset of local header
    out.set(item.nameBytes, pos + 46);
    pos += 46 + item.nameBytes.length;
  }

  // 3. End of Central Directory (EOCD)
  view.setUint32(pos, 0x06054b50, true);
  view.setUint16(pos + 4, 0, true); // Disk number
  view.setUint16(pos + 6, 0, true); // Disk with central dir
  view.setUint16(pos + 8, prepared.length, true);
  view.setUint16(pos + 10, prepared.length, true);
  view.setUint32(pos + 12, centralTotal, true);
  view.setUint32(pos + 16, centralStart, true);
  view.setUint16(pos + 20, 0, true); // Comment length

  return out;
}

export function sanitizeVoxFilename(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_\-\s]/g, '')
    .replace(/\s+/g, '_')
    .toLowerCase();
  return cleaned || fallback;
}

/**
 * Exports every visible non-empty shape in the model as its own standalone spec-compliant
 * MagicaVoxel (.vox) file, cleanly named and bundled inside a single downloadable .zip archive.
 */
export function exportEachShapeToSeparateVoxZip(model: VoxelModel): {
  buffer: ArrayBuffer;
  count: number;
  fileNames: string[];
} {
  const hasVoxels = (s: VoxelShape) => {
    for (const _k in s.voxels) return true;
    return false;
  };

  let targets = model.shapes.filter((s) => s.visible && hasVoxels(s));
  if (targets.length === 0) {
    targets = model.shapes.filter(hasVoxels);
  }

  const usedNames = new Map<string, number>();
  const files: Array<{ name: string; data: Uint8Array }> = [];
  const fileNames: string[] = [];

  for (let i = 0; i < targets.length; i++) {
    const shape = targets[i];
    const base = sanitizeVoxFilename(shape.name, `shape_${i + 1}`);
    const seen = usedNames.get(base) || 0;
    usedNames.set(base, seen + 1);
    const filename = seen === 0 ? `${base}.vox` : `${base}_${seen + 1}.vox`;
    const voxBuf = exportShapeToMagicaVoxel(shape);
    files.push({ name: filename, data: new Uint8Array(voxBuf) });
    fileNames.push(filename);
  }

  const zipBytes = buildZipArchive(files);
  const buffer = zipBytes.buffer.slice(
    zipBytes.byteOffset,
    zipBytes.byteOffset + zipBytes.byteLength
  ) as ArrayBuffer;
  return {
    buffer,
    count: files.length,
    fileNames,
  };
}

/**
 * Export all visible shapes to Wavefront OBJ with per-vertex RGB colors (exact integer voxel grid)
 */
export function exportModelToObj(model: VoxelModel): string {
  const lines: string[] = [
    `# voxlshape OBJ Export`,
    `# Model: ${model.name}`,
    `# Shapes: ${model.shapes.filter((s) => s.visible).length}`,
    '',
  ];

  const faceDirs: Array<{ dir: [number, number, number]; corners: [number, number, number][] }> = [
    { dir: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
    { dir: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
    { dir: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
    { dir: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    { dir: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
    { dir: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  ];

  const col = new THREE.Color();
  let vertexOffset = 1;

  for (const shape of model.shapes) {
    if (!shape.visible) continue;
    lines.push(`o ${shape.name.replace(/\s+/g, '_')}`);

    const px = Math.round(shape.position[0]);
    const py = Math.round(shape.position[1]);
    const pz = Math.round(shape.position[2]);
    const pivX = Math.round(shape.pivot[0]);
    const pivY = Math.round(shape.pivot[1]);
    const pivZ = Math.round(shape.pivot[2]);
    const vox = shape.voxels;

    for (const k in vox) {
      const [vx, vy, vz] = parseVoxelKey(k);
      col.set(vox[k]);
      const r = col.r.toFixed(4);
      const g = col.g.toFixed(4);
      const b = col.b.toFixed(4);

      for (const face of faceDirs) {
        const [dx, dy, dz] = face.dir;
        if (vox[`${vx + dx},${vy + dy},${vz + dz}`]) continue;

        for (const c of face.corners) {
          const wx = vx + c[0] - pivX + px;
          const wy = vy + c[1] - pivY + py;
          const wz = vz + c[2] - pivZ + pz;
          lines.push(`v ${wx} ${wy} ${wz} ${r} ${g} ${b}`);
        }
        lines.push(`f ${vertexOffset} ${vertexOffset + 1} ${vertexOffset + 2} ${vertexOffset + 3}`);
        vertexOffset += 4;
      }
    }
  }

  return lines.join('\n');
}
