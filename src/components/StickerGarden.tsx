import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { Check, ChevronLeft, ChevronRight, Ear, Home, Minus, Play, Plus, Puzzle, RotateCcw, Square, Volume2, X } from 'lucide-react';
import { POEM_LIST, STICKERS, TEXTBOOK_CLIPS } from '../data/poems';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import type { PlacedSticker, PoemConfig, PoemId, ProgressState, StickerId } from '../types';
import { artworkUrl } from '../utils/assetUrls';
import { clientToSvgPoint } from '../utils/svgPoint';
import { PaintedMotif, StickerArt } from './StickerArt';
import { PoemVerses } from './PoemHeaderCard';
import './StickerGarden.css';

interface StickerGardenProps {
  progress: ProgressState;
  initialPoem?: PoemId;
  onUpdatePlaced: (item: PlacedSticker, action: 'add' | 'move' | 'remove') => void;
  onStartPoem: (id: PoemId) => void;
  onBackHome: () => void;
}

type Activity = 'idle' | 'full' | 'find' | 'found' | 'place' | 'placed';
type Point = { x: number; y: number };

function onPaper(item: PlacedSticker): PlacedSticker {
  return { ...item, x: Math.max(70, Math.min(930, item.x)), y: Math.max(70, Math.min(555, item.y)) };
}

// An album has at most four stickers. Resolve collisions on release or when displaying a stacked legacy album.
function freeSpot(item: PlacedSticker, placed: PlacedSticker[]) {
  const origin = onPaper(item);
  const available = ({ x, y }: Point) => placed.every(other =>
    other.instanceId === item.instanceId || Math.hypot(other.x - x, other.y - y) >= 134);
  if (available(origin)) return origin;
  for (const distance of [142, 284, 426]) {
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      const candidate = onPaper({ ...origin, x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance });
      if (available(candidate)) return candidate;
    }
  }
  return origin;
}

interface BoardProps {
  poem: PoemConfig;
  ids: StickerId[];
}

interface AlbumProps extends BoardProps {
  activity: Activity;
  clue: StickerId | null;
  items: PlacedSticker[];
  onUpdate: StickerGardenProps['onUpdatePlaced'];
  onTap: (id: StickerId) => void;
}

function StickerAlbum({ poem, ids, activity, clue, items, onUpdate, onTap }: AlbumProps) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ pointerId: number; item: PlacedSticker; start: Point; moved: boolean } | null>(null);
  const [draft, setDraft] = useState<PlacedSticker | null>(null);
  const verse = useSyncExternalStore(voiceManager.subscribeVerse, voiceManager.getVerse);
  const placed: PlacedSticker[] = [];
  for (const saved of items) placed.push(freeSpot(saved, placed));

  function highlighted(id: StickerId) {
    if (activity === 'found') return id === clue;
    if (activity !== 'full' || verse?.poemId !== poem.id) return false;
    const line = TEXTBOOK_CLIPS.get(STICKERS[id].voiceKey);
    return line && verse.index >= line.firstVerse && verse.index < line.firstVerse + line.verses.length;
  }

  function tapTray(id: StickerId) {
    const copies = placed.filter(item => item.stickerId === id);
    if (activity === 'idle' && copies.length < 2) {
      const { defaultX, defaultY } = STICKERS[id];
      const copy = { instanceId: `${id}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        stickerId: id, x: copies[0]?.x ?? defaultX, y: copies[0]?.y ?? defaultY, scale: 1 };
      onUpdate(freeSpot(copy, placed), 'add');
    }
    onTap(id);
  }

  function startDrag(event: PointerEvent<SVGGElement>, item: PlacedSticker) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, item, start: { x: event.clientX, y: event.clientY }, moved: false };
  }

  function dragPosition(event: PointerEvent, gesture: NonNullable<typeof drag.current>) {
    const start = clientToSvgPoint(svg.current, gesture.start.x, gesture.start.y);
    const point = clientToSvgPoint(svg.current, event.clientX, event.clientY);
    const item = gesture.item;
    return onPaper({ ...item, x: item.x + point.x - start.x, y: item.y + point.y - start.y });
  }

  function move(event: PointerEvent) {
    const gesture = drag.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    // Count finger jitter in screen pixels, independent of the painting's scale.
    if (!gesture.moved && Math.hypot(event.clientX - gesture.start.x, event.clientY - gesture.start.y) < 8) return;
    gesture.moved = true;
    if (activity === 'idle' || activity === 'full') setDraft(dragPosition(event, gesture));
  }

  function endDrag(event: PointerEvent, cancelled = false) {
    const gesture = drag.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    drag.current = null;
    setDraft(null);
    if (cancelled) return;
    if (!gesture.moved) { onTap(gesture.item.stickerId); return; }
    if (activity === 'find' || activity === 'found') return;
    const drop = freeSpot(dragPosition(event, gesture), placed);
    onUpdate(drop, 'move');
    if (activity === 'idle') soundEngine.playByType(STICKERS[drop.stickerId].soundType);
  }

  return <>
    <svg ref={svg} viewBox="0 0 1000 625" className="garden-canvas" aria-label={poem.title + '的贴纸画'}
      onPointerMove={move} onPointerUp={e => endDrag(e)} onPointerCancel={e => endDrag(e, true)}
      onLostPointerCapture={e => endDrag(e, true)}>
      <image href={artworkUrl(poem.id)} width="1000" height="625" preserveAspectRatio="xMidYMid slice" />
      {placed.map(item => (
        <g key={item.instanceId} transform={`translate(${item.x} ${item.y})`} role="button"
          aria-label={'画中的' + STICKERS[item.stickerId].name} tabIndex={0} className="garden-sticker"
          data-lit={highlighted(item.stickerId)} opacity={draft?.instanceId === item.instanceId ? .2 : 1}
          onPointerDown={e => startDrag(e, item)} onClick={e => { if (e.detail === 0) onTap(item.stickerId); }}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(item.stickerId); } }}>
          <circle r="69" fill="transparent" />
          <g transform="translate(-63 -63)"><StickerArt stickerId={item.stickerId} size={126} /></g>
        </g>
      ))}
      {draft && <g transform={`translate(${draft.x - 69} ${draft.y - 69})`} pointerEvents="none" className="garden-lift">
        <StickerArt stickerId={draft.stickerId} size={138} />
      </g>}
    </svg>
    <div className="garden-tray" role="group" aria-label="本诗贴纸">
      {ids.map(id => {
        const copies = placed.filter(item => item.stickerId === id);
        const extra = copies[1];
        const name = STICKERS[id].name;
        return <div className="garden-tray-item" key={id}>
          <button type="button" aria-label={name} className="garden-token" data-lit={highlighted(id)} onClick={() => tapTray(id)}>
            <StickerArt stickerId={id} size={54} /><span>{name}</span>
            {activity === 'idle' && !extra && <Plus className="garden-plus" aria-hidden="true" />}
            {activity === 'found' && id === clue && <Check className="garden-tick" aria-hidden="true" />}
          </button>
          {extra && (activity === 'idle' || activity === 'full') && <button type="button" className="garden-put-away"
            aria-label={`收起多贴的${name}`} onClick={() => onUpdate(extra, 'remove')}><Minus aria-hidden="true" /></button>}
        </div>;
      })}
    </div>
  </>;
}

interface PuzzleProps extends BoardProps {
  onFeedback: (message: string) => void;
  onComplete: () => void;
}

// Percentage positions in the original paintings, independent of the album's saved sticker positions.
const puzzleSpots: Record<StickerId, [number, number]> = {
  goose: [42, 61], lotus_flower: [88, 37],
  red_carp: [47, 64], lotus_leaf: [18, 47],
  oriole: [69, 50], peach_blossom: [22, 19],
  moonlight: [81, 17], hometown_window: [45, 30],
  dragonfly: [83, 39], lotus_bud: [67, 58],
  sunset: [22, 34], stork_tower: [88, 25],
  willow_tree: [17, 46], spring_scissors: [65, 40],
  shanxing_stamp: [80, 49], shanxing_companion: [53, 20],
  wangtianmenshan_stamp: [55, 57], wangtianmenshan_companion: [33, 35],
  jueju_stamp: [37, 49], jueju_companion: [74, 75],
  huichong_stamp: [68, 43], huichong_companion: [30, 16],
  mujiangyin_stamp: [86, 15], mujiangyin_companion: [21, 41],
  tixilinbi_stamp: [74, 27], tixilinbi_companion: [36, 75],
  sishitianyuan_stamp: [21, 66], sishitianyuan_companion: [24, 19],
  suxinshi_stamp: [71, 29], suxinshi_companion: [28, 71],
};

// A puzzle is a temporary picture. Finishing it never overwrites a child's own arrangement.
function PicturePuzzle({ poem, ids, onFeedback, onComplete }: PuzzleProps) {
  const [selected, setSelected] = useState<StickerId | null>(null);
  const [matched, setMatched] = useState<StickerId[]>([]);
  const [ghost, setGhost] = useState<Point | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; x: number; y: number; moved: boolean } | null>(null);

  function match(target: StickerId, token: StickerId | null) {
    if (!token) { onFeedback('先点下面的贴纸'); void voiceManager.speakGuidance('garden_place'); return; }
    if (matched.includes(token)) return;
    if (target !== token) {
      onFeedback('再看看影子的形状');
      void voiceManager.speakGuidance('garden_place_retry');
      return;
    }
    voiceManager.stopSpeech();
    setSelected(null);
    setMatched([...matched, target]);
    if (matched.length + 1 === ids.length) onComplete();
    else {
      soundEngine.playByType(STICKERS[target].soundType);
      onFeedback('贴好一张，再找一张');
    }
  }

  function pick(id: StickerId) {
    setSelected(id);
    onFeedback('点画里一样的影子');
  }

  function dragToken(event: PointerEvent<HTMLButtonElement>) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId || !board.current) return;
    if (!start.moved && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) return;
    start.moved = true;
    const rect = board.current.getBoundingClientRect();
    setGhost({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  }

  function drop(event: PointerEvent<HTMLButtonElement>, id: StickerId) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;
    drag.current = null;
    setGhost(null);
    if (!start.moved || !board.current) return;
    const rect = board.current.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 1000;
    const y = (event.clientY - rect.top) / rect.height * 625;
    const slot = ids.find(other => {
      const [left, top] = puzzleSpots[other];
      return Math.hypot(x - left * 10, y - top * 6.25) < 96;
    });
    if (slot) match(slot, id);
    else onFeedback('也可以点一下画里的影子');
  }

  return <>
    <div className="garden-puzzle" ref={board} style={{ backgroundImage: `url("${artworkUrl(poem.id)}")` }}>
      {ids.map(id => {
        const { name } = STICKERS[id];
        const [left, top] = puzzleSpots[id];
        const done = matched.includes(id);
        return <button key={id} type="button" className="garden-slot" disabled={done}
          aria-label={name + (done ? '已贴好' : '的影子')} onClick={() => match(id, selected)}
          style={{ left: left + '%', top: top + '%' }}>
          <svg viewBox="0 0 120 120" aria-hidden="true"><PaintedMotif id={id} x={8} y={8} width={104} /></svg>
          {done && <Check className="garden-tick" aria-hidden="true" />}
        </button>;
      })}
      {ghost && selected && <div className="garden-ghost" style={{ left: ghost.x, top: ghost.y }}>
        <StickerArt stickerId={selected} size={58} />
      </div>}
    </div>
    <div className="garden-tray" role="group" aria-label="拼图贴纸">
      {ids.map(id => (
        <button key={id} type="button" className="garden-token" aria-label={STICKERS[id].name}
          disabled={matched.includes(id)} aria-pressed={selected === id}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0 || drag.current) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
            pick(id);
          }}
          onPointerMove={dragToken} onPointerUp={e => drop(e, id)}
          onLostPointerCapture={e => {
            if (drag.current?.pointerId === e.pointerId) { drag.current = null; setGhost(null); }
          }}
          onClick={e => { if (e.detail === 0) pick(id); }}>
          <StickerArt stickerId={id} size={54} /><span>{STICKERS[id].name}</span>
          {matched.includes(id) && <Check className="garden-tick" aria-hidden="true" />}
        </button>
      ))}
    </div>
  </>;
}

export function StickerGarden({ progress, initialPoem, onUpdatePlaced, onStartPoem, onBackHome }: StickerGardenProps) {
  const albums = POEM_LIST.filter(poem => poem.rewardStickers.some(id => progress.unlockedStickers.includes(id)));
  const lastOwned = progress.unlockedStickers.at(-1);
  const [selected, setSelected] = useState<PoemId>(() => initialPoem
    ?? [...progress.completedPoems].reverse().find(id => albums.some(poem => poem.id === id))
    ?? (lastOwned && STICKERS[lastOwned]?.poemId) ?? 'yonge');
  const poem = albums.find(item => item.id === selected) ?? albums[0];
  const page = albums.findIndex(item => item.id === poem?.id);
  const ids = poem?.rewardStickers.filter(id => progress.unlockedStickers.includes(id)) ?? [];
  const items = progress.placedStickers.filter(item => ids.includes(item.stickerId));
  const [activity, setActivity] = useState<Activity>('idle');
  const [clue, setClue] = useState<StickerId | null>(null);
  const [feedback, setFeedback] = useState('');
  const sequence = useRef(0);
  const hasAlbum = !!poem;
  const inPuzzle = activity === 'place' || activity === 'placed';

  function stop() {
    sequence.current++;
    voiceManager.stopSpeech();
    setActivity('idle');
    setFeedback('');
  }

  useEffect(() => {
    setClue(null);
    setActivity('idle');
    setFeedback('');
    return () => { sequence.current++; voiceManager.stopSpeech(); };
  }, [poem?.id]);

  useEffect(() => {
    void voiceManager.speakGuidance(hasAlbum ? 'garden_welcome' : 'garden_empty');
  }, [hasAlbum]);

  async function playFull() {
    if (!poem || activity === 'full') return;
    const turn = ++sequence.current;
    setActivity('full');
    setFeedback('');
    await voiceManager.speak(poem.fullVoiceKey);
    if (turn === sequence.current) setActivity('idle');
  }

  async function ask(target: StickerId, again = false) {
    const turn = ++sequence.current;
    setActivity('find');
    setClue(target);
    setFeedback(again ? '再听听，找一找' : '听诗句，找画里的贴纸');
    if (again) await voiceManager.speakGuidance('garden_retry');
    if (turn !== sequence.current) return;
    await voiceManager.speak(STICKERS[target].voiceKey);
    if (turn !== sequence.current) return;
    setFeedback(`找一找${STICKERS[target].name.replace('画印', '')}`);
    await voiceManager.speakGuidance(`garden_find_${target}`);
  }

  function startGame() {
    soundEngine.unlockAudio();
    if (activity === 'find' && clue) { void ask(clue); return; }
    const other = ids.filter(id => id !== clue);
    const choices = other.length ? other : ids;
    void ask(choices[Math.floor(Math.random() * choices.length)]);
  }

  function togglePuzzle() {
    stop();
    if (inPuzzle) return;
    setActivity('place');
    setFeedback('把贴纸放到一样的影子上');
    void voiceManager.speakGuidance('garden_place');
  }

  async function celebrate(result: 'found' | 'placed') {
    const turn = ++sequence.current;
    setActivity(result);
    setFeedback(result === 'found' && clue ? `找到${STICKERS[clue].name}了！` : '全部贴好啦！');
    await voiceManager.speakGuidance(result === 'found' ? 'garden_found' : 'garden_placed');
    if (turn === sequence.current) await playFull();
  }

  function tapSticker(id: StickerId) {
    soundEngine.unlockAudio();
    if (activity === 'find' && clue) {
      if (id === clue) void celebrate('found');
      else void ask(clue, true);
    } else if (activity === 'idle') void playFull();
  }

  function explain() {
    soundEngine.unlockAudio();
    if (activity === 'place') { void voiceManager.speakGuidance('garden_place'); return; }
    if (activity === 'find' && clue) { void ask(clue); return; }
    stop();
    void voiceManager.speakGuidance(poem ? 'garden_welcome' : 'garden_empty');
  }

  return (
    <section className="sticker-garden" aria-label="古诗百宝园" data-activity={activity}>
      <header className="garden-nav">
        <button type="button" className="poem-tool" aria-label="返回选诗" onClick={onBackHome}><Home /></button>
        <h1>古诗百宝园</h1>
        <button type="button" className="poem-tool" aria-label="播报百宝园说明" onClick={explain}><Volume2 /></button>
      </header>
      {poem ? <div className="garden-spread" key={poem.id}>
        <div className="garden-picture">
          {inPuzzle ? <PicturePuzzle poem={poem} ids={ids} onFeedback={setFeedback} onComplete={() => void celebrate('placed')} />
            : <StickerAlbum poem={poem} ids={ids} items={items} activity={activity} clue={clue}
                onUpdate={onUpdatePlaced} onTap={tapSticker} />}
        </div>
        <div className="garden-page">
          <nav className="garden-pages" aria-label="选择诗画">
            <button type="button" aria-label="上一首诗画" disabled={page === 0} onClick={() => setSelected(albums[page - 1].id)}><ChevronLeft /></button>
            <div><h2>{poem.title}</h2><small>{poem.dynastyAuthor}</small></div>
            <button type="button" aria-label="下一首诗画" disabled={page === albums.length - 1} onClick={() => setSelected(albums[page + 1].id)}><ChevronRight /></button>
          </nav>
          <PoemVerses poem={poem} />
          <div className="garden-actions">
            <button type="button" className="garden-play" onClick={() => { soundEngine.unlockAudio(); if (activity === 'full') stop(); else void playFull(); }}>
              {activity === 'full' ? <Square /> : <Play />}{activity === 'full' ? '停止朗读' : '听全诗'}
            </button>
            <button type="button" aria-pressed={activity === 'find'} onClick={startGame}>
              {activity === 'find' ? <RotateCcw /> : <Ear />}{activity === 'find' ? '再听线索' : '听诗找画'}
            </button>
            <button type="button" aria-pressed={inPuzzle} onClick={togglePuzzle}>
              {inPuzzle ? <X /> : <Puzzle />}{inPuzzle ? '收起拼图' : '贴回画里'}
            </button>
          </div>
          <p className="garden-prompt" role="status">{feedback || (activity === 'full' ? '听一听，哪张贴纸亮了？' : '轻点听全诗，拖动摆贴纸')}</p>
        </div>
      </div> : <div className="garden-empty" style={{ backgroundImage: `url("${artworkUrl('yonge')}")` }}>
        <div><StickerArt stickerId="goose" size={88} /><h2>去找第一张贴纸</h2>
          <button type="button" className="garden-play" onClick={() => { soundEngine.unlockAudio(); onStartPoem('yonge'); }}><Play />玩《咏鹅》</button>
        </div>
      </div>}
    </section>
  );
}
