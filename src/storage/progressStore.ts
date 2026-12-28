import type { EyeCareSettings, FreeBoard, PlacedSticker, PoemId, ProgressState, StickerId } from '../types';
import { POEMS, STICKERS } from '../data/poems';

const STORAGE_KEY = 'gushi_toybox_v1';
const CHANGED = 'gushi-progress-changed';
let volatileProgress: ProgressState | null = null;

const DEFAULT_PROGRESS: ProgressState = {
  completedPoems: [],
  unlockedStickers: [],
  placedStickers: [],
  freeBoard: { paper: 'jiangnan', pieces: [], revision: '' },
  flowerCount: 0,
  practisedReadings: [],
  settings: {
    limitMinutes: 15,
    bgmEnabled: true,
    spokenQuizzes: true,
  },
};

function defaultPlacement(stickerId: StickerId, instanceId: string): PlacedSticker {
  const { defaultX: x, defaultY: y } = STICKERS[stickerId];
  return { instanceId, stickerId, x, y, scale: 1 };
}

// The free canvas borrows all motifs without granting ownership of the corresponding poems.
export const BOARD_LIMIT = 126;
function restoreBoard(saved?: FreeBoard): FreeBoard {
  if (!saved || !Array.isArray(saved.pieces)) return structuredClone(DEFAULT_PROGRESS.freeBoard);
  const ids = new Set<string>();
  return {
    paper: typeof saved.paper === 'string' && Object.hasOwn(POEMS, saved.paper) ? saved.paper : 'jiangnan',
    revision: typeof saved.revision === 'string' ? saved.revision : '',
    pieces: saved.pieces.filter(item => {
      if (!item || typeof item.instanceId !== 'string' || !item.instanceId || ids.has(item.instanceId)
        || typeof item.stickerId !== 'string' || !Object.hasOwn(STICKERS, item.stickerId)
        || !Number.isFinite(item.x) || !Number.isFinite(item.y)) return false;
      ids.add(item.instanceId);
      return true;
    }).slice(0, BOARD_LIMIT),
  };
}

function restoreAlbum(saved: Partial<ProgressState>) {
  // A sticker reset deliberately keeps completedPoems. Only actual stickers can restore a page.
  const owned = new Set<PoemId>();
  for (const id of Array.isArray(saved.unlockedStickers) ? saved.unlockedStickers : []) {
    if (typeof id === 'string' && Object.hasOwn(STICKERS, id)) owned.add(STICKERS[id].poemId);
  }
  const placedStickers = Array.isArray(saved.placedStickers) ? saved.placedStickers.filter(item =>
    typeof item?.stickerId === 'string' && Object.hasOwn(STICKERS, item.stickerId)
    && typeof item.instanceId === 'string' && Number.isFinite(item.x) && Number.isFinite(item.y)) : [];
  const placed = new Set(placedStickers.map(item => item.stickerId));
  for (const id of placed) owned.add(STICKERS[id].poemId);

  const unlockedStickers = [...owned].flatMap(poemId => POEMS[poemId].rewardStickers);
  // Preserve existing copies and positions. Stable IDs let a drag or removal resolve on the next locked read.
  for (const id of unlockedStickers) {
    if (!placed.has(id)) placedStickers.push(defaultPlacement(id, id + '_legacy'));
  }
  return { unlockedStickers, placedStickers };
}

export function loadProgress(): ProgressState {
  if (volatileProgress) return volatileProgress;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    return {
      completedPoems: Array.isArray(parsed.completedPoems) ? parsed.completedPoems : [],
      ...restoreAlbum(parsed),
      freeBoard: restoreBoard(parsed.freeBoard),
      flowerCount: typeof parsed.flowerCount === 'number' ? parsed.flowerCount : 0,
      practisedReadings: Array.isArray(parsed.practisedReadings)
        ? parsed.practisedReadings.filter((id): id is string => typeof id === 'string') : [],
      settings: {
        limitMinutes:
          typeof parsed.settings?.limitMinutes === 'number'
            ? parsed.settings.limitMinutes
            : DEFAULT_PROGRESS.settings.limitMinutes,
        bgmEnabled:
          typeof parsed.settings?.bgmEnabled === 'boolean'
            ? parsed.settings.bgmEnabled
            : DEFAULT_PROGRESS.settings.bgmEnabled,
        spokenQuizzes: typeof parsed.settings?.spokenQuizzes === 'boolean'
          ? parsed.settings.spokenQuizzes : DEFAULT_PROGRESS.settings.spokenQuizzes,
      },
    };
  } catch {
    return structuredClone(DEFAULT_PROGRESS);
  }
}

export function subscribeProgress(refresh: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) refresh();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGED, refresh);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGED, refresh);
  };
}

// A read-write IndexedDB transaction also serializes tabs in browsers without Web Locks.
function withDatabaseLock<T>(write: () => T): Promise<T> {
  return new Promise(resolve => {
    let opening: IDBOpenDBRequest;
    try { opening = indexedDB.open('gushi_progress_lock', 1); }
    catch { resolve(write()); return; }
    opening.onupgradeneeded = () => opening.result.createObjectStore('writes');
    opening.onerror = () => resolve(write());
    opening.onsuccess = () => {
      const db = opening.result;
      const tx = db.transaction('writes', 'readwrite');
      let result: { value: T } | undefined;
      tx.objectStore('writes').get(0).onsuccess = () => { result = { value: write() }; };
      const finish = () => { db.close(); resolve(result ? result.value : write()); };
      tx.oncomplete = finish;
      tx.onabort = finish;
    };
  });
}

export function changeProgress(update: (current: ProgressState) => ProgressState): Promise<ProgressState> {
  const write = () => {
    const next = update(loadProgress());
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      volatileProgress = null;
    } catch {
      volatileProgress = next;
    }
    window.dispatchEvent(new Event(CHANGED));
    return next;
  };
  if (navigator.locks) return navigator.locks.request(STORAGE_KEY, write);
  if (typeof indexedDB !== 'undefined') return withDatabaseLock(write);
  return Promise.resolve(write());
}

export function recordPoemCompletion(
  prev: ProgressState,
  poemId: PoemId,
): { next: ProgressState; newlyUnlocked: StickerId[] } {
  const poem = POEMS[poemId];
  const completedSet = new Set<PoemId>(prev.completedPoems);
  completedSet.add(poemId);

  const unlockedSet = new Set<StickerId>(prev.unlockedStickers);
  const newlyUnlocked: StickerId[] = [];
  const nextPlaced: PlacedSticker[] = [...prev.placedStickers];

  for (const stickerId of poem.rewardStickers) {
    if (!unlockedSet.has(stickerId)) {
      unlockedSet.add(stickerId);
      newlyUnlocked.push(stickerId);
      const instanceId = `${stickerId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      nextPlaced.push(defaultPlacement(stickerId, instanceId));
    }
  }

  const next: ProgressState = {
    ...prev,
    completedPoems: Array.from(completedSet),
    unlockedStickers: Array.from(unlockedSet),
    placedStickers: nextPlaced,
    flowerCount: prev.flowerCount + 1,
  };
  return { next, newlyUnlocked };
}

export function updateEyeCareSettings(
  prev: ProgressState,
  patch: Partial<EyeCareSettings>,
): ProgressState {
  const next: ProgressState = {
    ...prev,
    settings: {
      ...prev.settings,
      ...patch,
    },
  };
  return next;
}

export function updatePlacedStickers(
  prev: ProgressState,
  item: PlacedSticker,
  action: 'add' | 'move' | 'remove',
): ProgressState {
  if (!prev.unlockedStickers.includes(item.stickerId)) return prev;
  if (action === 'move') return { ...prev, placedStickers: prev.placedStickers.map(
    p => p.instanceId === item.instanceId ? { ...p, x: item.x, y: item.y } : p) };
  const copies = prev.placedStickers.filter(p => p.stickerId === item.stickerId);
  if (action === 'remove') {
    // A second tab may already have put this copy away. Keep the original sticker on the page.
    if (!copies.slice(1).some(copy => copy.instanceId === item.instanceId)) return prev;
    return { ...prev, placedStickers: prev.placedStickers.filter(p => p.instanceId !== item.instanceId) };
  }
  if (copies.length >= 2 || prev.placedStickers.some(p => p.instanceId === item.instanceId)) return prev;
  return { ...prev, placedStickers: [...prev.placedStickers, item] };
}

export function resetProgress(prev: ProgressState, scope: 'stickers' | 'all'): ProgressState {
  if (scope === 'stickers') return { ...prev, unlockedStickers: [], placedStickers: [], freeBoard: structuredClone(DEFAULT_PROGRESS.freeBoard) };
  return { ...structuredClone(DEFAULT_PROGRESS), settings: { ...prev.settings } };
}
