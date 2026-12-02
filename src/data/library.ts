import { library12 } from './library12';
import { library3 } from './library3';
import { library4 } from './library4';
import { POEMS } from './poems';
import { entryKey, type LibraryEntry } from './libraryTypes';
import { voiceClipUrl } from '../utils/assetUrls';

export const LIBRARY = [...library12, ...library3, ...library4];

export function readingLines(entry: LibraryEntry) {
  return entry.lines ?? (entry.gameId ? POEMS[entry.gameId].lines.flatMap(line => line.verses.map(verse => verse.text)) : []);
}

export function auxiliaryReading(entry: LibraryEntry) {
  if (entry.gameId) return null;
  const lines = readingLines(entry);
  const text = lines.length
    ? [entry.title, ...lines].join('　')
    : `翻开课本，跟家人一起读《${entry.title}》。${entry.scope ?? entry.location}`.replace(/官方录音朗读整课。?/g, '');
  // Include the words in the filename so revising a reading invalidates the old audio cache.
  let hash = 2166136261;
  for (const char of entryKey(entry) + text) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  return { text, file: `r${(hash >>> 0).toString(16)}.mp3`, type: lines.length ? 'practice' as const : 'guide' as const };
}

export function recording(entry: LibraryEntry) {
  const game = entry.gameId && POEMS[entry.gameId];
  if (game) {
    const verses = game.lines.flatMap(line => line.verses);
    return { url: game.readingAudio, start: verses[0].start, end: verses[verses.length - 1].end, type: 'official' as const };
  }
  if (entry.audioSrc) return { url: entry.audioSrc, start: 0, end: Infinity,
    type: entry.readingProvider ? 'supplement' as const : 'official' as const };
  return auxiliaryClip(entry);
}

export function auxiliaryClip(entry: LibraryEntry) {
  const auxiliary = auxiliaryReading(entry);
  if (!auxiliary && entry.gameId) {
    return { url: voiceClipUrl(POEMS[entry.gameId].fullVoiceKey), start: 0, end: Infinity, type: 'practice' as const };
  }
  if (!auxiliary) throw new Error('Missing auxiliary reading for ' + entry.title);
  return { url: `${import.meta.env.BASE_URL}reading-practice/${auxiliary.file}`, start: 0, end: Infinity, type: auxiliary.type };
}
