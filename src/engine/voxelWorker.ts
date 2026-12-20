/// <reference lib="webworker" />

export type WorkerRequest =
  | {
      id: number;
      type: 'boolean';
      op: 'union' | 'subtract' | 'intersect';
      aCoords: Int32Array;
      aColors: Uint32Array;
      aPalette: string[];
      bCoords: Int32Array;
      bColors: Uint32Array;
      bPalette: string[];
    }
  | {
      id: number;
      type: 'stats';
      coords: Int32Array;
      paletteLength: number;
    };

export type WorkerResponse =
  | {
      id: number;
      type: 'boolean';
      coords: Int32Array;
      colors: Uint32Array;
      palette: string[];
      count: number;
    }
  | {
      id: number;
      type: 'stats';
      count: number;
      uniqueColors: number;
      bounds: [number, number, number, number, number, number];
    };

function keyOf(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  if (msg.type === 'stats') {
    const n = msg.coords.length / 3;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      const x = msg.coords[o], y = msg.coords[o + 1], z = msg.coords[o + 2];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }
    const resp: WorkerResponse = {
      id: msg.id,
      type: 'stats',
      count: n,
      uniqueColors: msg.paletteLength,
      bounds: n > 0 ? [minX, minY, minZ, maxX, maxY, maxZ] : [0, 0, 0, 0, 0, 0],
    };
    self.postMessage(resp);
    return;
  }

  if (msg.type === 'boolean') {
    const palette: string[] = [];
    const colorMap = new Map<string, number>();
    const intern = (hex: string): number => {
      let idx = colorMap.get(hex);
      if (idx === undefined) {
        idx = palette.length;
        palette.push(hex);
        colorMap.set(hex, idx);
      }
      return idx;
    };

    const out = new Map<string, number>();
    const aCount = msg.aCoords.length / 3;
    const bCount = msg.bCoords.length / 3;

    if (msg.op === 'union') {
      for (let i = 0; i < aCount; i++) {
        const o = i * 3;
        out.set(
          keyOf(msg.aCoords[o], msg.aCoords[o + 1], msg.aCoords[o + 2]),
          intern(msg.aPalette[msg.aColors[i]])
        );
      }
      for (let i = 0; i < bCount; i++) {
        const o = i * 3;
        out.set(
          keyOf(msg.bCoords[o], msg.bCoords[o + 1], msg.bCoords[o + 2]),
          intern(msg.bPalette[msg.bColors[i]])
        );
      }
    } else if (msg.op === 'subtract') {
      const cut = new Set<string>();
      for (let i = 0; i < bCount; i++) {
        const o = i * 3;
        cut.add(keyOf(msg.bCoords[o], msg.bCoords[o + 1], msg.bCoords[o + 2]));
      }
      for (let i = 0; i < aCount; i++) {
        const o = i * 3;
        const k = keyOf(msg.aCoords[o], msg.aCoords[o + 1], msg.aCoords[o + 2]);
        if (!cut.has(k)) out.set(k, intern(msg.aPalette[msg.aColors[i]]));
      }
    } else {
      const keep = new Set<string>();
      for (let i = 0; i < bCount; i++) {
        const o = i * 3;
        keep.add(keyOf(msg.bCoords[o], msg.bCoords[o + 1], msg.bCoords[o + 2]));
      }
      for (let i = 0; i < aCount; i++) {
        const o = i * 3;
        const k = keyOf(msg.aCoords[o], msg.aCoords[o + 1], msg.aCoords[o + 2]);
        if (keep.has(k)) out.set(k, intern(msg.aPalette[msg.aColors[i]]));
      }
    }

    const count = out.size;
    const coords = new Int32Array(count * 3);
    const colors = new Uint32Array(count);
    let idx = 0;
    out.forEach((ci, k) => {
      const c1 = k.indexOf(',');
      const c2 = k.indexOf(',', c1 + 1);
      const o = idx * 3;
      coords[o] = parseInt(k.slice(0, c1), 10);
      coords[o + 1] = parseInt(k.slice(c1 + 1, c2), 10);
      coords[o + 2] = parseInt(k.slice(c2 + 1), 10);
      colors[idx] = ci;
      idx++;
    });

    const resp: WorkerResponse = { id: msg.id, type: 'boolean', coords, colors, palette, count };
    self.postMessage(resp, [coords.buffer, colors.buffer]);
  }
};
