import type { EyeCareSettings, FreeBoard, PlacedSticker, PoemId, ProgressState, PuzzleProgress, StickerId } from '../types';
import { POEMS, STICKERS } from '../data/poems';

const STORAGE_KEY = 'gushi_toybox_v1';
const CHANGED = 'gushi-progress-changed';
let volatileProgress: ProgressState | null = null;

const DEFAULT_PROGRESS: ProgressState = {
  completedPoems: [],
  bookmarks: {},
  puzzles: {},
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

export function isTemporaryProgress() { return volatileProgress !== null; }

function count(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function restoreLearning(saved: Partial<ProgressState>) {
  const bookmarks: ProgressState['bookmarks'] = {};
  const puzzles: ProgressState['puzzles'] = {};
  for (const poem of Object.values(POEMS)) {
    const mark = saved.bookmarks?.[poem.id];
    // The step after the final reading opens the flower without starting a recording.
    if (mark && count(mark.step) && mark.step <= poem.lines.length + 1) {
      bookmarks[poem.id] = { step: mark.step, time: count(mark.time) };
    }
    const game = saved.puzzles?.[poem.id];
    if (!game) continue;
    const length = poem.rewardStickers.length;
    puzzles[poem.id] = {
      level: game.level === 'line' ? 'line' : 'word',
      next: count(game.next) < length ? count(game.next) : 0,
      help: Array.isArray(game.help) ? [...new Set(game.help.filter(i => Number.isInteger(i) && i >= 0 && i < length))] : [],
      rounds: count(game.rounds), reviewOn: count(game.reviewOn), interval: Math.min(30, count(game.interval)),
    };
  }
  return { bookmarks, puzzles };
}

// Use local calendar days, including across daylight-saving changes.
export function today() {
  const date = new Date();
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

export function saveStep(id: PoemId, step: number) {
  return changeProgress(prev => {
    const bookmarks = { ...prev.bookmarks };
    if (step) bookmarks[id] = { step, time: Date.now() };
    else delete bookmarks[id];
    return { ...prev, bookmarks };
  });
}

export function savePuzzle(id: PoemId, round: Pick<PuzzleProgress, 'next' | 'help' | 'level'>, finished = false) {
  return changeProgress(prev => {
    const old = prev.puzzles[id];
    const game: PuzzleProgress = {
      ...round, rounds: old?.rounds ?? 0, reviewOn: old?.reviewOn ?? 0, interval: old?.interval ?? 0,
    };
    if (finished) {
      game.rounds++;
      game.next = 0;
      // Multiple replays on the same day shouldn't postpone the next review.
      if (round.help.length || !game.reviewOn || game.reviewOn <= today()) {
        game.interval = round.help.length ? 1 : game.interval === 0 ? 1 : game.interval < 3 ? 3 : 7;
        game.reviewOn = today() + game.interval;
      }
    }
    return { ...prev, puzzles: { ...prev.puzzles, [id]: game } };
  });
}

export function loadProgress(): ProgressState {
  if (volatileProgress) return volatileProgress;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    return {
      ...restoreLearning(parsed),
      completedPoems: Array.isArray(parsed.completedPoems) ? [...new Set(parsed.completedPoems.filter(
        id => typeof id === 'string' && Object.hasOwn(POEMS, id)))] : [],
      ...restoreAlbum(parsed),
      freeBoard: restoreBoard(parsed.freeBoard),
      flowerCount: count(parsed.flowerCount),
      practisedReadings: Array.isArray(parsed.practisedReadings)
        ? parsed.practisedReadings.filter((id): id is string => typeof id === 'string') : [],
      settings: {
        limitMinutes:
          typeof parsed.settings?.limitMinutes === 'number' && parsed.settings.limitMinutes >= 0 && Number.isFinite(parsed.settings.limitMinutes)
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
  if (navigator.locks) {
    let started = false;
    return navigator.locks.request(STORAGE_KEY, () => { started = true; return write(); }).catch(error => {
      if (started) throw error;
      return write();
    });
  }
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

  const bookmarks = { ...prev.bookmarks };
  delete bookmarks[poemId];
  const next: ProgressState = {
    ...prev, bookmarks,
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

type LearningCopy = Omit<ProgressState, 'settings'>;
const BACKUP_FORMAT = 'gushi-learning-1';

export function exportLearning(progress: ProgressState) {
  const { bookmarks, puzzles, completedPoems, unlockedStickers, placedStickers, freeBoard, flowerCount, practisedReadings } = progress;
  const data: LearningCopy = { bookmarks, puzzles, completedPoems, unlockedStickers, placedStickers, freeBoard, flowerCount, practisedReadings };
  return JSON.stringify({ format: BACKUP_FORMAT, data });
}

// Read only the fields the game uses. Never use a backup to change recording,
// sound or eye-care settings, or to preload any user-supplied URLs.
export function readLearningCopy(text: string, entries: Set<string>): LearningCopy {
  const file = JSON.parse(text);
  const saved = file?.data as LearningCopy;
  if (file?.format !== BACKUP_FORMAT || !saved
    || !Array.isArray(saved.completedPoems) || !Array.isArray(saved.unlockedStickers)
    || !Array.isArray(saved.practisedReadings) || !Array.isArray(saved.placedStickers)
    || !Array.isArray(saved.freeBoard?.pieces) || typeof saved.freeBoard.paper !== 'string'
    || !Object.hasOwn(POEMS, saved.freeBoard.paper) || saved.flowerCount !== count(saved.flowerCount)
    || !saved.bookmarks || !saved.puzzles || typeof saved.bookmarks !== 'object' || typeof saved.puzzles !== 'object'
    || saved.completedPoems.some(id => typeof id !== 'string' || !Object.hasOwn(POEMS, id))
    || saved.unlockedStickers.some(id => typeof id !== 'string' || !Object.hasOwn(STICKERS, id))
    || saved.practisedReadings.some(id => !entries.has(id))) throw Error('Unrecognized progress');
  function positions(items: PlacedSticker[], width: number, height: number) {
    const ids = new Set<string>();
    if (items.length > BOARD_LIMIT) throw Error('Too many stickers');
    return items.map(({ instanceId, stickerId, x, y }) => {
      if (typeof instanceId !== 'string' || !instanceId || ids.has(instanceId)
        || typeof stickerId !== 'string' || !Object.hasOwn(STICKERS, stickerId)
        || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > width || y > height) {
        throw Error('Invalid sticker');
      }
      ids.add(instanceId);
      return { instanceId, stickerId, x, y, scale: 1 };
    });
  }
  const placedStickers = positions(saved.placedStickers, 1000, 625);
  const board = positions(saved.freeBoard.pieces, 100, 100);
  return {
    ...restoreLearning(saved),
    ...restoreAlbum({ unlockedStickers: saved.unlockedStickers, placedStickers }),
    completedPoems: [...new Set(saved.completedPoems)],
    practisedReadings: [...new Set(saved.practisedReadings)],
    freeBoard: { paper: saved.freeBoard.paper, pieces: board, revision: 'import-' + Date.now() },
    flowerCount: saved.flowerCount,
  };
}
