import { TEXTBOOK_CLIPS, verseAtTime } from '../data/poems';
import type { VoiceKey } from '../data/voiceManifest';
import bundledCues from '../data/voiceCues.json';

export function verseInRecording(key: VoiceKey, source: 'official' | 'bundled' | 'own', now: number, duration = 0) {
  const clip = TEXTBOOK_CLIPS.get(key);
  if (!clip) return -1;
  if (source === 'bundled') {
    const starts = (bundledCues as Partial<Record<VoiceKey, number[]>>)[key] ?? [0];
    return verseAtTime(starts, now);
  }
  if (source === 'own') {
    // Imported tracks have no verse marks. Fit the reader's known cadence to the duration of this take.
    if (!Number.isFinite(duration) || duration <= 0) return 0;
    // A family's recording never includes the broadcaster's prelude. Keep the same timing estimate.
    const start = clip.verses[0].start;
    now = start + now / duration * (clip.end - start);
  }
  return verseAtTime(clip.verses.map(verse => verse.start), now);
}
