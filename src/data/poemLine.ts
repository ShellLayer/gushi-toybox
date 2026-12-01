import type { PoemLine } from '../types';
import type { VoiceKey } from './voiceManifest';

export function createPoemLine<K extends VoiceKey>(
  voices: Record<K, string>, voiceKey: K, hintKey: K, start: number, end: number,
): PoemLine {
  const text = voices[voiceKey];
  return { text, voiceKey, hintKey, verses: [{ text, start, end }] };
}
