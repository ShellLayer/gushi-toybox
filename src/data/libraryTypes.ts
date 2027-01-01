import type { PoemId, PoemConfig } from '../types';

export { GRADE_LABELS as BOOK_GRADES } from '../types';
export type BookGrade = PoemConfig['grade'];
export const ENTRY_KINDS = ['古诗词', '背诵篇段', '日积月累'] as const;

export interface LibraryEntry {
  grade: BookGrade;
  term: '上' | '下';
  title: string;
  kind: typeof ENTRY_KINDS[number];
  location: string;
  lines?: string[];
  source: string;
  audioPage?: string;
  audioSrc?: string;
  /** Start with the bundled reading when a demonstration uses a historical pronunciation. */
  preferPractice?: boolean;
  readingProvider?: string;
  relatedReading?: { label: string; url: string };
  passage?: {
    label: string;
    credit?: string;
    ranges?: { start: number; end: number; url?: string; backup?: { start: number; end: number } }[];
  };
  editionNote?: string;
  scope?: string;
  gameId?: PoemId;
}

export function entryKey(item: LibraryEntry) {
  return [item.grade, item.term, item.kind, item.title].join('/');
}
