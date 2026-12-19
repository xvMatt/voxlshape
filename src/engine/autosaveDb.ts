import { VoxelModel } from '../types/voxel';
import { exportModelToVxlsAsync, parseVxlsBufferAsync } from './vxlsFormat';

const DB_NAME = 'voxlshape_autosave_db';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';
const SNAPSHOT_KEY = 'latest_vxls';

export interface AutosaveMeta {
  timestamp: number;
  bytes: number;
  name: string;
  voxelCount: number;
  shapeCount: number;
}

interface StoredSnapshot extends AutosaveMeta {
  buffer: ArrayBuffer;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

/**
 * Save the current model as a compressed binary .vxls snapshot in IndexedDB.
 * Handles multi-million-voxel scenes without hitting localStorage's ~5MB JSON quota.
 */
export async function saveModelToIndexedDb(
  model: VoxelModel,
  voxelCount: number
): Promise<AutosaveMeta | null> {
  const db = await openDb();
  if (!db) return null;

  try {
    const buffer = await exportModelToVxlsAsync(model, { compress: true });
    const record: StoredSnapshot = {
      buffer,
      timestamp: Date.now(),
      bytes: buffer.byteLength,
      name: model.name,
      voxelCount,
      shapeCount: model.shapes.length,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record, SNAPSHOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    return {
      timestamp: record.timestamp,
      bytes: record.bytes,
      name: record.name,
      voxelCount: record.voxelCount,
      shapeCount: record.shapeCount,
    };
  } catch {
    return null;
  }
}

export async function loadModelFromIndexedDb(): Promise<{
  model: VoxelModel;
  meta: AutosaveMeta;
} | null> {
  const db = await openDb();
  if (!db) return null;

  try {
    const record = await new Promise<StoredSnapshot | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(SNAPSHOT_KEY);
      req.onsuccess = () => resolve(req.result as StoredSnapshot | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record || !record.buffer) return null;

    const model = await parseVxlsBufferAsync(record.buffer);
    return {
      model,
      meta: {
        timestamp: record.timestamp,
        bytes: record.bytes,
        name: record.name,
        voxelCount: record.voxelCount,
        shapeCount: record.shapeCount,
      },
    };
  } catch {
    return null;
  }
}

export async function getIndexedDbAutosaveMeta(): Promise<AutosaveMeta | null> {
  const db = await openDb();
  if (!db) return null;

  try {
    const record = await new Promise<StoredSnapshot | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(SNAPSHOT_KEY);
      req.onsuccess = () => resolve(req.result as StoredSnapshot | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record) return null;
    return {
      timestamp: record.timestamp,
      bytes: record.bytes,
      name: record.name,
      voxelCount: record.voxelCount,
      shapeCount: record.shapeCount,
    };
  } catch {
    return null;
  }
}

export async function clearIndexedDbAutosave(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(SNAPSHOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore errors
  }
}
