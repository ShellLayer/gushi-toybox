import { POEMS } from './data/poems';
import { inClassroom } from './classroom';
import { GRADES, type AppScreen, type PoemId } from './types';

type Parameters = Partial<Record<'view' | 'poem' | 'grade' | 'term' | 'entry', string | null>>;
export type Navigate = (params: Parameters, mode?: 'push' | 'replace' | 'up') => void;

export function readScreen(): AppScreen {
  const params = new URLSearchParams(location.search);
  const poem = params.get('poem');
  const view = params.get('view');
  if (view === 'relay' || view === 'explore' || view === 'theater' || view === 'studio' || view === 'puzzle') {
    return { kind: view, poemId: poem && Object.hasOwn(POEMS, poem) ? poem as PoemId : 'yonge' };
  }
  if (poem && Object.hasOwn(POEMS, poem)) return { kind: 'poem', poemId: poem as PoemId };
  if (params.get('view') === 'garden') return { kind: 'garden' };
  return { kind: params.get('view') === 'library' ? 'library' : 'home' };
}

export function readGrade() {
  const value = new URLSearchParams(location.search).get('grade');
  if (value || inClassroom) return GRADES.find(g => String(g) === value) ?? 1;
  try { return GRADES.find(g => String(g) === localStorage.getItem('gushi_grade')) ?? 1; }
  catch { return 1; }
}

function level(url: URL) {
  const view = url.searchParams.get('view');
  if (view === 'relay' || view === 'explore' || view === 'theater' || view === 'studio' || view === 'puzzle') return view;
  if (url.searchParams.has('poem')) return 'poem';
  if (url.searchParams.get('view') === 'library') return url.searchParams.has('entry') ? 'entry' : 'library';
  return url.searchParams.get('view') === 'garden' ? 'garden' : 'home';
}

// Only traverse entries created inside the game. Direct links also have a working in-game back button.
export function navigate(params: Parameters, mode: 'push' | 'replace' | 'up' = 'push') {
  // Visiting a poem should not leave hidden entries in the street map's browser history.
  if (inClassroom) mode = 'replace';
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(params)) {
    if (value == null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  if (url.href === location.href) return;
  const trail: string[] = history.state?.gushiTrail ?? [];
  if (mode === 'up') {
    const index = trail.lastIndexOf(level(url));
    if (index >= 0) { history.go(index - trail.length); return; }
  }
  if (mode === 'push') {
    history.pushState({ gushiTrail: [...trail, level(new URL(location.href))] }, '', url);
  } else {
    history.replaceState({ ...history.state, gushiTrail: trail }, '', url);
  }
  window.dispatchEvent(new Event('gushi-navigate'));
}
