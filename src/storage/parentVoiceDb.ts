import type { VoiceKey } from '../data/voiceManifest';

const DB_NAME = 'gushi_parent_voices_db';
const DB_VERSION = 1;
const STORE_NAME = 'recordings';
type RecordingKey = VoiceKey | `reading/${string}`;
export type ReadingRange = { start: number; end: number };
type StoredVoice = { blob: Blob; range?: ReadingRange };

function recordingType(bytes: ArrayBuffer, reported = '') {
  if (reported.startsWith('audio/') && reported !== 'audio/x-m4a') return reported;
  const header = new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength));
  const magic = String.fromCharCode(...header);
  if (magic.slice(4, 8) === 'ftyp' || reported === 'audio/x-m4a') return 'audio/mp4';
  if (magic.startsWith('RIFF') && magic.endsWith('WAVE')) return 'audio/wav';
  if (magic.startsWith('OggS')) return 'audio/ogg';
  if (magic.startsWith('fLaC')) return 'audio/flac';
  if (header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3) return 'audio/webm';
  if (header[0] === 0xff && (header[1] & 0xf6) === 0xf0) return 'audio/aac';
  if (magic.startsWith('ID3') || (header[0] === 0xff && (header[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
  return reported;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveParentVoice(key: RecordingKey, blob: Blob): Promise<void> {
  // Some WebKit storage modes accept ArrayBuffers but reject Blob/File values in IndexedDB.
  const bytes = await blob.arrayBuffer();
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ bytes, type: recordingType(bytes, blob.type) }, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = tx.onabort = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save parent voice'));
    };
  });
}

export async function getDeviceRecording(key: RecordingKey): Promise<StoredVoice | null> {
  try {
    const db = await openDb();
    const stored = await new Promise<StoredVoice | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        db.close();
        const value = req.result;
        if (value?.bytes instanceof ArrayBuffer) {
          resolve({ blob: new Blob([value.bytes], { type: recordingType(value.bytes, value.type) }), range: value.range });
        } else {
          resolve(value instanceof Blob ? { blob: value } : value?.blob instanceof Blob ? value : null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
    if (!stored || (stored.blob.type.startsWith('audio/') && stored.blob.type !== 'audio/x-m4a')) return stored;
    const type = recordingType(await stored.blob.slice(0, 12).arrayBuffer(), stored.blob.type);
    return { ...stored, blob: stored.blob.slice(0, stored.blob.size, type) };
  } catch {
    return null;
  }
}

export async function getParentVoice(key: RecordingKey): Promise<Blob | null> {
  return (await getDeviceRecording(key))?.blob ?? null;
}

export async function saveReadingRange(key: `reading/${string}`, range: ReadingRange) {
  const db = await openDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => {
      const value = req.result instanceof Blob ? { blob: req.result } : req.result;
      if (!(value?.bytes instanceof ArrayBuffer || value?.blob instanceof Blob)) { tx.abort(); return; }
      store.put({ ...value, range }, key);
    };
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error('Recording unavailable')); };
  });
}

export async function deleteParentVoice(key: RecordingKey): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete parent voice'));
    };
  });
}

export async function getAllRecordedKeys(): Promise<VoiceKey[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => {
        db.close();
        resolve(req.result.filter(key => typeof key === 'string' && !key.startsWith('reading/')) as VoiceKey[]);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    });
  } catch {
    return [];
  }
}
