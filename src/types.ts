import type { VoiceKey } from './data/voiceManifest';

export type UpperPoemId = 'shanxing' | 'wangtianmenshan' | 'jueju' | 'huichong'
  | 'mujiangyin' | 'tixilinbi' | 'sishitianyuan' | 'suxinshi';
export type PoemId = 'yonge' | 'jiangnan' | 'chunxiao' | 'jingyesi' | 'xiaochi' | 'dengquelou' | 'yongliu' | UpperPoemId;

export const GRADES = [1, 2, 3, 4] as const;
export const GRADE_LABELS = { 1: '一年级', 2: '二年级', 3: '三年级', 4: '四年级' } as const;

export type StickerId = import('./data/stickers').GardenStickerId;

export type SoundEffectType = 'goose' | 'water' | 'bird' | 'pentatonic' | 'wind';

export interface TimedVerse {
  text: string;
  start: number;
  end: number;
}

export interface ReadingClip {
  url: string;
  start: number;
  end: number;
  localFile?: Blob;
  rate?: number;
}

export interface PoemLine {
  text: string;
  voiceKey: VoiceKey;
  hintKey: VoiceKey;
  verses: TimedVerse[];
}

export interface StickerDef {
  id: StickerId;
  name: string;
  poemId: PoemId;
  verseIndex: number;
  soundType: SoundEffectType;
  defaultX: number;
  defaultY: number;
}

export interface PoemConfig {
  id: PoemId;
  title: string;
  dynastyAuthor: string;
  grade: (typeof GRADES)[number];
  semester: '上册' | '下册';
  sourceUrl: string;
  textbookPage: number;
  readingUrl: string;
  museumRecordingId: string;
  readingAudio: string;
  reader: string;
  introVoiceKey: VoiceKey;
  fullVoiceKey: VoiceKey;
  lines: PoemLine[];
  rewardStickers: StickerId[];
  themeColor: string;
  accentColor: string;
  bgGradient: [string, string];
}

export interface PlacedSticker {
  instanceId: string;
  stickerId: StickerId;
  x: number;
  y: number;
  scale: number;
}

export interface FreeBoard {
  paper: PoemId;
  pieces: PlacedSticker[];
  revision: string;
}

export interface EyeCareSettings {
  limitMinutes: number; // 0 means unlimited
  bgmEnabled: boolean;
  spokenQuizzes: boolean;
}

export type PuzzleLevel = 'word' | 'line';
export interface PuzzleProgress {
  level: PuzzleLevel;
  next: number;
  help: number[];
  rounds: number;
  reviewOn: number;
  interval: number;
}

export interface ProgressState {
  bookmarks: Partial<Record<PoemId, { step: number; time: number }>>;
  puzzles: Partial<Record<PoemId, PuzzleProgress>>;
  completedPoems: PoemId[];
  unlockedStickers: StickerId[];
  placedStickers: PlacedSticker[];
  freeBoard: FreeBoard;
  flowerCount: number;
  practisedReadings: string[];
  settings: EyeCareSettings;
}

export interface PoemSceneProps {
  currentStep: number;
  onAdvanceStep: (nextStep: number) => void;
  onPoemFinish: () => void;
  replaySignal: number;
}

export type PlayMode = 'explore' | 'theater' | 'studio' | 'puzzle';

export type AppScreen =
  | { kind: 'home' }
  | { kind: 'library' }
  | { kind: 'relay'; poemId: PoemId }
  | { kind: PlayMode; poemId: PoemId }
  | { kind: 'poem'; poemId: PoemId }
  | { kind: 'mic'; poemId: PoemId }
  | { kind: 'reward'; poemId: PoemId; newlyUnlocked: StickerId[] }
  | { kind: 'garden' };
