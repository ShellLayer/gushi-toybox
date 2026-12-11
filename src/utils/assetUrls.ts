import type { VoiceKey } from '../data/voiceManifest';
import type { PoemId } from '../types';

export function artworkUrl(id: PoemId | 'home' | 'chunxiao-window'): string {
  return `${import.meta.env.BASE_URL}art/${id}.webp`;
}

export function coverUrl(id: PoemId): string {
  if (id === 'yonge' || id === 'jiangnan' || id === 'chunxiao') {
    return `${import.meta.env.BASE_URL}art/${id}-cover.webp`;
  }
  return artworkUrl(id);
}

export function voiceClipUrl(key: VoiceKey): string {
  return `${import.meta.env.BASE_URL}audio/${key}.mp3`;
}
