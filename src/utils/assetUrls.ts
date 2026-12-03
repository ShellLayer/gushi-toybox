import type { VoiceKey } from '../data/voiceManifest';
import type { PoemId } from '../types';

export function artworkUrl(id: PoemId | 'home' | 'chunxiao-window'): string {
  return `${import.meta.env.BASE_URL}art/${id}.webp`;
}

export function voiceClipUrl(key: VoiceKey): string {
  return `${import.meta.env.BASE_URL}audio/${key}.mp3`;
}
