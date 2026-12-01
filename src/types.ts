import type { VoiceKey } from './data/voiceManifest';

export type PoemId = 'yonge' | 'jiangnan' | 'chunxiao' | 'jingyesi' | 'xiaochi' | 'dengquelou' | 'yongliu';

export type StickerId =
  | 'goose'
  | 'lotus_flower'
  | 'red_carp'
  | 'lotus_leaf'
  | 'oriole'
  | 'peach_blossom'
  | 'moonlight'
  | 'hometown_window'
  | 'dragonfly'
  | 'lotus_bud'
  | 'sunset'
  | 'stork_tower'
  | 'willow_tree'
  | 'spring_scissors';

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
  voiceKey: VoiceKey;
  soundType: SoundEffectType;
  defaultX: number;
  defaultY: number;
}

export interface PoemConfig {
  id: PoemId;
  title: string;
  dynastyAuthor: string;
  grade: 1 | 2;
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

export interface EyeCareSettings {
  limitMinutes: number; // 0 means unlimited
  bgmEnabled: boolean;
}

export interface ProgressState {
  completedPoems: PoemId[];
  unlockedStickers: StickerId[];
  placedStickers: PlacedSticker[];
  flowerCount: number;
  settings: EyeCareSettings;
}

export interface PoemSceneProps {
  currentStep: number;
  onAdvanceStep: (nextStep: number) => void;
  onPoemFinish: () => void;
  replaySignal: number;
}

export type AppScreen =
  | { kind: 'home' }
  | { kind: 'poem'; poemId: PoemId }
  | { kind: 'mic'; poemId: PoemId }
  | { kind: 'reward'; poemId: PoemId; newlyUnlocked: StickerId[] }
  | { kind: 'garden' };
