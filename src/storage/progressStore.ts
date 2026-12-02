import type { EyeCareSettings, PlacedSticker, PoemId, ProgressState, StickerId } from '../types';
import { POEMS, STICKERS } from '../data/poems';

const STORAGE_KEY = 'gushi_toybox_v1';

const DEFAULT_PROGRESS: ProgressState = {
  completedPoems: [],
  unlockedStickers: [],
  placedStickers: [],
  flowerCount: 0,
  practisedReadings: [],
  settings: {
    limitMinutes: 15,
    bgmEnabled: true,
  },
};

export function loadProgress(): ProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    return {
      completedPoems: Array.isArray(parsed.completedPoems) ? parsed.completedPoems : [],
      unlockedStickers: Array.isArray(parsed.unlockedStickers) ? parsed.unlockedStickers : [],
      placedStickers: Array.isArray(parsed.placedStickers) ? parsed.placedStickers : [],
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
      },
    };
  } catch {
    return structuredClone(DEFAULT_PROGRESS);
  }
}

export function saveProgress(state: ProgressState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors on restricted storage modes
  }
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
      const def = STICKERS[stickerId];
      nextPlaced.push({
        instanceId: `${stickerId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        stickerId,
        x: def.defaultX,
        y: def.defaultY,
        scale: 1,
      });
    }
  }

  const next: ProgressState = {
    ...prev,
    completedPoems: Array.from(completedSet),
    unlockedStickers: Array.from(unlockedSet),
    placedStickers: nextPlaced,
    flowerCount: prev.flowerCount + 1,
  };
  saveProgress(next);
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
  saveProgress(next);
  return next;
}

export function updatePlacedStickers(
  prev: ProgressState,
  placedStickers: PlacedSticker[],
): ProgressState {
  const next: ProgressState = {
    ...prev,
    placedStickers,
  };
  saveProgress(next);
  return next;
}

export function resetAllProgress(prev: ProgressState): ProgressState {
  const next: ProgressState = {
    ...structuredClone(DEFAULT_PROGRESS),
    practisedReadings: [...prev.practisedReadings],
    settings: { ...prev.settings },
  };
  saveProgress(next);
  return next;
}
