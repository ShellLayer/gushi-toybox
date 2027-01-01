import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Ear, Eye, Home, Minus, Move, Play, Plus, Puzzle, RotateCcw, Square, Volume2, VolumeX, X } from 'lucide-react';
import { POEM_LIST, POEMS, STICKERS } from '../data/poems';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import { classroomMuted, inClassroom, requestClassroomSound } from '../classroom';
import type { PlacedSticker, PoemConfig, PoemId, ProgressState, StickerId } from '../types';
import { artworkUrl } from '../utils/assetUrls';
import { clientToSvgPoint } from '../utils/svgPoint';
import { StickerArt, StickerPicture } from './StickerArt';
import { PlayArt } from './play/PlayArt';
import './StickerGarden.css';

interface StickerGardenProps {
  progress: ProgressState;
  initialPoem?: PoemId;
  onUpdatePlaced: (item: PlacedSticker, action: 'add' | 'move' | 'remove') => void;
  onStartPoem: (id: PoemId) => void;
  onStudio: (id: PoemId) => void;
  onBackHome: () => void;
}

type Game = 'find' | 'place';
type Activity = 'idle' | 'full' | 'arrange' | Game;

type Point = { x: number; y: number };

function onPaper(item: PlacedSticker): PlacedSticker {
  return { ...item, x: Math.max(80, Math.min(920, item.x)), y: Math.max(80, Math.min(545, item.y)) };
}

// Keep saved positions whenever possible, including the two-sticker albums created by earlier versions.
function freeSpot(item: PlacedSticker, placed: PlacedSticker[]) {
  const origin = onPaper(item);
  const available = ({ x, y }: Point) => placed.every(other =>
    other.instanceId === item.instanceId || Math.hypot(other.x - x, other.y - y) >= 155);
  if (available(origin)) return origin;
  for (const distance of [160, 320, 480, 640]) {
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      const candidate = onPaper({ ...origin, x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance });
      if (available(candidate)) return candidate;
    }
  }
  // Even the seven-verse page with every duplicate fits a 6 by 4 grid.
  for (let y = 80; y <= 545; y += 155) {
    for (let x = 80; x <= 920; x += 168) {
      if (available({ x, y })) return { ...origin, x, y };
    }
  }
  return origin;
}

interface AlbumProps {
  poem: PoemConfig;
  active: number;
  items: PlacedSticker[];
  onUpdate: StickerGardenProps['onUpdatePlaced'];
  onTap: (id: StickerId) => void;
}

function StickerAlbum({ poem, active, items, onUpdate, onTap }: AlbumProps) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ pointerId: number; item: PlacedSticker; start: Point; moved: boolean } | null>(null);
  const [draft, setDraft] = useState<PlacedSticker | null>(null);
  const placed: PlacedSticker[] = [];
  for (const saved of items) placed.push(freeSpot(saved, placed));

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
    setDraft(dragPosition(event, gesture));
  }

  function endDrag(event: PointerEvent, cancelled = false) {
    const gesture = drag.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    drag.current = null;
    setDraft(null);
    if (cancelled) return;
    if (!gesture.moved) { onTap(gesture.item.stickerId); return; }
    const drop = freeSpot(dragPosition(event, gesture), placed);
    onUpdate(drop, 'move');
    if (active < 0) soundEngine.playByType(STICKERS[drop.stickerId].soundType);
  }

  return (
    <svg ref={svg} viewBox="0 0 1000 625" className="garden-canvas" aria-label={poem.title + '的贴纸画'}
      onPointerMove={move} onPointerUp={e => endDrag(e)} onPointerCancel={e => endDrag(e, true)}
      onLostPointerCapture={e => endDrag(e, true)}>
      <image href={artworkUrl(poem.id)} width="1000" height="625" preserveAspectRatio="xMidYMid slice" />
      {placed.map(item => (
        <g key={item.instanceId} transform={`translate(${item.x} ${item.y})`} role="button"
          aria-label={'画中的' + STICKERS[item.stickerId].name} tabIndex={0} className="garden-sticker"
          data-sticker={item.stickerId} data-lit={STICKERS[item.stickerId].verseIndex === active} opacity={draft?.instanceId === item.instanceId ? .2 : 1}
          onPointerDown={e => startDrag(e, item)} onClick={e => { if (e.detail === 0) onTap(item.stickerId); }}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(item.stickerId); return; }
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
            e.preventDefault();
            const step = e.shiftKey ? 48 : 16;
            const next = onPaper({ ...item,
              x: item.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0),
              y: item.y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0),
            });
            if (placed.every(other => other === item || Math.hypot(other.x - next.x, other.y - next.y) >= 155)) onUpdate(next, 'move');
          }}>
          <circle r="79" fill="transparent" />
          <g transform="translate(-76 -76)"><StickerArt stickerId={item.stickerId} size={152} /></g>
        </g>
      ))}
      {draft && <g transform={`translate(${draft.x - 81} ${draft.y - 81})`} pointerEvents="none" className="garden-lift">
        <StickerArt stickerId={draft.stickerId} size={162} />
      </g>}
    </svg>
  );
}

interface RoundProps {
  poem: PoemConfig;
  kind: Game;
  index: number;
  solved: boolean;
  retry: boolean;
  onChoose: (id: StickerId) => void;
  onReplay: () => void;
}

function pairFor(ids: StickerId[], index: number): StickerId[] {
  const right = ids[index];
  // The same fish appears in five drawings. Contrast its position only when the poem names a direction.
  const contrast: Partial<Record<StickerId, StickerId>> = {
    red_carp: 'lotus_boat', lotus_leaf: 'lotus_boat', lotus_boat: 'red_carp',
    fish_east: 'fish_west', fish_west: 'fish_east', fish_north: 'fish_south', fish_south: 'fish_north',
    goose: 'white_feather', singing_goose: 'lotus_flower',
    wangtianmenshan_companion: 'wangtianmenshan_stamp', green_banks: 'river_bend',
    tixilinbi_stamp: 'tixilinbi_companion', near_far: 'mist_mountain',
    mujiangyin_stamp: 'mujiangyin_companion', pearl_dew: 'two_colors',
  };
  const other = contrast[right] ?? ids[(index + 1 + Math.floor(Math.random() * (ids.length - 1))) % ids.length];
  return Math.random() < .5 ? [right, other] : [other, right];
}

function GardenRound({ poem, kind, index, solved, retry, onChoose, onReplay }: RoundProps) {
  const ids = poem.rewardStickers;
  const [pair] = useState(() => pairFor(ids, index));
  const target = ids[index];
  const goal = STICKERS[target];
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: StickerId; pointerId: number; x: number; y: number } | null>(null);
  const [ghost, setGhost] = useState<Point | null>(null);
  const [hint, setHint] = useState(false);
  const isPuzzle = kind === 'place';
  const pictureClue = classroomMuted && !isPuzzle && !solved;

  useEffect(() => {
    if (solved || retry) return;
    const timer = window.setTimeout(() => setHint(true), isPuzzle ? 6200 : 10500);
    return () => window.clearTimeout(timer);
  }, [isPuzzle, retry, solved]);

  function follow(event: PointerEvent<HTMLButtonElement>) {
    const start = drag.current;
    if (!start || event.pointerId !== start.pointerId || !board.current) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 10 && !ghost) return;
    const rect = board.current.getBoundingClientRect();
    setGhost({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  }

  function release(event: PointerEvent<HTMLButtonElement>, cancel = false) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;
    drag.current = null;
    setGhost(null);
    if (cancel || !board.current) return;
    const rect = board.current.getBoundingClientRect();
    const tap = Math.hypot(event.clientX - start.x, event.clientY - start.y) < 16;
    // Any drop inside the painting snaps to the one open space.
    if (tap || (event.clientY < rect.bottom + 18 && event.clientY >= rect.top - 18
      && event.clientX >= rect.left - 15 && event.clientX <= rect.right + 15)) onChoose(start.id);
  }

  return <>
    <div className="garden-puzzle" ref={board} style={{ backgroundImage: `url("${artworkUrl(poem.id)}")` }}>
      {!pictureClue && ids.slice(0, index + Number(solved)).map(id => {
        const { defaultX, defaultY } = STICKERS[id];
        return <div key={id} className="garden-stuck" style={{ left: defaultX / 10 + '%', top: defaultY / 6.25 + '%' }}>
          <StickerArt stickerId={id} />
        </div>;
      })}
      {!solved && isPuzzle && <button type="button" className="garden-slot" aria-label={goal.name + '的影子'}
        onClick={onReplay} style={{ left: goal.defaultX / 10 + '%', top: goal.defaultY / 6.25 + '%' }}>
        <svg viewBox="0 0 120 120" aria-hidden="true"><StickerPicture id={target} /></svg>
      </button>}
      {pictureClue && <button type="button" className="garden-hear garden-visual-cue" data-sticker={target}
        aria-label={`找一找${goal.name}`} onClick={onReplay}><StickerArt stickerId={target} /></button>}
      {!classroomMuted && !solved && !isPuzzle && <button type="button" className="garden-hear" onClick={onReplay} aria-label="再听这句">
        <Volume2 aria-hidden="true" />
      </button>}
      {ghost && drag.current && <div className="garden-ghost" style={{ left: ghost.x, top: ghost.y }}>
        <StickerArt stickerId={drag.current.id} size={90} />
      </div>}
    </div>
    <div className="garden-choices" role="group" aria-label="选一张贴纸">
      {pair.map(id => <button type="button" key={id} aria-label={STICKERS[id].name}
        data-sticker={id} data-help={(retry || hint) && !solved && id === target} data-success={solved && id === target}
        disabled={solved || (retry && id !== target)}
        onPointerDown={event => {
          if (!isPuzzle || !event.isPrimary || event.button !== 0 || drag.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
        }}
        onPointerMove={follow} onPointerUp={event => release(event)}
        onLostPointerCapture={event => release(event, true)} onPointerCancel={event => release(event, true)}
        onClick={event => { if (!isPuzzle || event.detail === 0) onChoose(id); }}>
        <StickerArt stickerId={id} size={102} />
        {solved && id === target && <Check className="garden-tick" />}
      </button>)}
    </div>
  </>;
}

interface PageProps {
  poem: PoemConfig;
  items: PlacedSticker[];
  onUpdate: StickerGardenProps['onUpdatePlaced'];
  onBack: () => void;
  previous?: () => void;
  next?: () => void;
  demo?: boolean;
  turned: boolean;
  counter: string;
  onStart: () => void;
  onStudio: () => void;
}

function GardenPage({ poem, items, onUpdate, onBack, previous, next, demo, turned, counter, onStart, onStudio }: PageProps) {
  const ids = poem.rewardStickers;
  const verses = poem.lines.flatMap(line => line.verses);
  const reading = useSyncExternalStore(voiceManager.subscribeVerse, voiceManager.getVerse);
  const muted = classroomMuted;
  const [activity, setActivity] = useState<Activity>('idle');
  const [heard, setHeard] = useState<StickerId[]>([]);
  const [round, setRound] = useState(0);
  const [retry, setRetry] = useState(false);
  const [solved, setSolved] = useState(false);
  const [selected, setSelected] = useState<StickerId | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [paused, setPaused] = useState(false);
  const active = muted && selected ? STICKERS[selected].verseIndex
    : reading?.poemId === poem.id ? reading.index : -1;
  const playingAll = activity === 'full';
  const game = activity === 'find' || activity === 'place' ? activity : null;
  const editing = activity === 'arrange';
  const playLabel = muted ? '看全诗' : '听全诗';
  const stopLabel = muted ? '停止展示' : '停止朗读';
  const hintLabel = muted ? '看提示' : game === 'find' ? '再听线索' : '听提示';
  const turn = useRef(0);
  const pending = useRef<Promise<void> | null>(null);
  const clueHeard = useRef(false);
  const locked = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const previousMuted = useRef(muted);

  function later(ms: number, callback: () => void) {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(callback, ms);
  }

  function stopPlayback() {
    ++turn.current;
    window.clearTimeout(timer.current);
    voiceManager.stopSpeech();
    pending.current = null;
    clueHeard.current = false;
    setCelebrating(false);
    setSelected(null);
  }

  function changeMode(next: Activity) {
    stopPlayback();
    locked.current = false;
    setPaused(false);
    setActivity(next);
    setRetry(false);
    setSolved(false);
    setRound(0);
    setHeard([]);
  }

  useEffect(() => {
    const hide = () => {
      if (!document.hidden) return;
      // Keep the current pair and every earned check. A stopped take must never advance the game.
      stopPlayback();
      setPaused(true);
      setActivity(current => current === 'full' ? 'idle' : current);
    };
    if (document.hidden) hide();
    else if (turned && !demo) void voiceManager.speakGuidance(`garden_title_${poem.id}`);
    else void voiceManager.speakGuidance(demo ? 'garden_demo' : 'garden_welcome');
    document.addEventListener('visibilitychange', hide);
    return () => {
      turn.current++;
      window.clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', hide);
      voiceManager.stopSpeech();
    };
  }, [demo, poem.id, turned]);

  // Switching sound must keep the matching pair and all completed rounds on screen.
  useEffect(() => {
    if (previousMuted.current === muted) return;
    previousMuted.current = muted;
    if (locked.current || celebrating || paused) return;
    if (playingAll) { void playFull(); return; }
    ++turn.current;
    window.clearTimeout(timer.current);
    setSelected(null);
    pending.current = null;
    clueHeard.current = false;
    if (!muted && !document.hidden) replay();
  }, [muted]);

  async function playFull() {
    changeMode('full');
    const ticket = turn.current;
    const startedMuted = classroomMuted;
    await voiceManager.reviewPoem(poem.id);
    if (ticket === turn.current && startedMuted === classroomMuted) setActivity('idle');
  }

  async function celebrate(ticket: number, key: 'garden_found' | 'garden_placed' | 'garden_complete') {
    setCelebrating(true);
    if (classroomMuted) {
      later(1000, () => { if (ticket === turn.current) void playFull(); });
      return;
    }
    await voiceManager.speakGuidance(key);
    if (ticket === turn.current) await playFull();
  }

  async function preview(id: StickerId) {
    if (playingAll || celebrating || game || (selected === id && active >= 0)) return;
    setPaused(false);
    const ticket = ++turn.current;
    setSelected(id);
    if (classroomMuted) {
      later(1500, () => setSelected(null));
    } else {
      soundEngine.unlockAudio();
      await voiceManager.speakVerse(poem.id, STICKERS[id].verseIndex);
      if (ticket !== turn.current || classroomMuted) return;
      setSelected(null);
    }
    if (editing || heard.includes(id)) return;
    const completed = [...heard, id];
    setHeard(completed);
    if (completed.length === ids.length) await celebrate(ticket, 'garden_complete');
  }

  async function ask(index: number, first = false, again = false) {
    if (classroomMuted) return;
    const ticket = ++turn.current;
    pending.current = null;
    clueHeard.current = false;
    if (first || again) await voiceManager.speakGuidance(first ? 'garden_find' : 'garden_retry');
    if (ticket !== turn.current || locked.current || classroomMuted) return;
    pending.current = voiceManager.speakVerse(poem.id, index);
    await pending.current;
    if (ticket !== turn.current || locked.current || classroomMuted) return;
    pending.current = null;
    clueHeard.current = true;
    await voiceManager.speakGuidance(`garden_find_${ids[index]}`);
  }

  function startGame(kind: Game) {
    changeMode(kind);
    if (kind === 'find') void ask(0, true);
    else void voiceManager.speakGuidance('garden_place');
  }

  async function choose(id: StickerId) {
    if (!game || locked.current) return;
    setPaused(false);
    soundEngine.unlockAudio();
    if (id !== ids[round]) {
      setRetry(true);
      if (game === 'find') void ask(round, false, true);
      else void voiceManager.speakGuidance('garden_place_retry');
      return;
    }
    locked.current = true;
    setSolved(true);
    const ticket = ++turn.current;
    // If the child has already heard this line, do not repeat it over the next one.
    if (game === 'find' && pending.current) await pending.current;
    else if (game === 'place' || !clueHeard.current) await voiceManager.speakVerse(poem.id, round);
    else voiceManager.stopSpeech();
    if (ticket !== turn.current) return;
    soundEngine.playPentatonicNote(round % 5);
    if (round + 1 === ids.length) {
      await celebrate(ticket, game === 'place' ? 'garden_placed' : 'garden_found');
      return;
    }
    later(classroomMuted ? 880 : 440, () => {
      if (ticket !== turn.current) return;
      locked.current = false;
      setSolved(false);
      setRetry(false);
      setRound(round + 1);
      if (game === 'find') void ask(round + 1);
    });
  }

  function replay() {
    // If the app was hidden while an answer was being read, finish that same verse on a new tap.
    if (paused && game && solved) {
      locked.current = false;
      void choose(ids[round]);
      return;
    }
    if (locked.current || celebrating || playingAll) return;
    setPaused(false);
    if (classroomMuted) {
      if (game) setRetry(true);
      return;
    }
    soundEngine.unlockAudio();
    if (game === 'find') void ask(round);
    else if (game === 'place') void voiceManager.speakGuidance('garden_place');
    else if (editing) void voiceManager.speakGuidance('garden_arrange');
    else {
      ++turn.current;
      setSelected(null);
      void voiceManager.speakGuidance(demo ? 'garden_demo' : 'garden_welcome');
    }
  }

  function edit(id: StickerId) {
    const copies = items.filter(item => item.stickerId === id);
    if (copies[1]) onUpdate(copies[1], 'remove');
    else {
      const { defaultX, defaultY } = STICKERS[id];
      const copy = { instanceId: id + '_' + Date.now() + '_' + Math.random().toString(36).slice(2),
        stickerId: id, x: copies[0]?.x ?? defaultX, y: copies[0]?.y ?? defaultY, scale: 1 };
      const placed: PlacedSticker[] = [];
      for (const item of items) placed.push(freeSpot(item, placed));
      onUpdate(freeSpot(copy, placed), 'add');
    }
    soundEngine.playSoftTap();
  }

  return <section className="sticker-garden" aria-label="古诗百宝园" data-activity={activity}
    data-verse={game ? round : active} data-long={ids.length > 4}>
    <header className="garden-nav">
      <button type="button" className="poem-tool" aria-label={inClassroom ? '回教室' : '返回选诗'} onClick={onBack}><Home /></button>
      <h1>古诗百宝园</h1>
      <button type="button" className="garden-studio" onClick={onStudio}><PlayArt name="studio" />自由贴画</button>
      <button type="button" className="poem-tool" aria-label={muted ? '开启声音' : '播报百宝园说明'}
        onClick={muted ? requestClassroomSound : replay} disabled={!muted && (playingAll || celebrating)}>
        {muted ? <VolumeX /> : <Volume2 />}
      </button>
    </header>
    <div className="garden-spread">
      <div className="garden-picture">
        {game ? <GardenRound key={game + round} kind={game} poem={poem} index={round} solved={solved}
          retry={retry} onChoose={id => void choose(id)} onReplay={replay} />
          : <StickerAlbum poem={poem} active={active} items={items} onUpdate={onUpdate} onTap={id => void preview(id)} />}
      </div>
      <div className="garden-page">
        <nav className="garden-pages" aria-label="选择诗画">
          <button type="button" aria-label="上一首诗画" disabled={!previous} onClick={previous}><ChevronLeft /></button>
          <div data-heading={playingAll && active < 0}><h2>{poem.title}</h2><small>{poem.dynastyAuthor}　{counter}</small></div>
          <button type="button" aria-label="下一首诗画" disabled={!next} onClick={next}><ChevronRight /></button>
        </nav>
        {game ? <div className="garden-round-info">
          <div className="garden-steps" aria-label={`已完成${round + Number(solved)}句，共${ids.length}句`}>
            {ids.map((id, i) => <i key={id} data-current={i === round} data-done={i < round || (solved && i === round)}>
              {(i < round || (solved && i === round)) && <Check size={15} />}</i>)}
          </div>
          <div className="poem-verses"><span aria-current={muted || active === round ? 'true' : undefined}>{verses[round].text}</span></div>
          <p className="garden-prompt" role="status">{paused && solved ? '点箭头接着玩' : celebrating ? '全都找到了！' : solved ? '贴好啦！'
            : retry ? '试试亮起来的那张' : game === 'place' ? '点一点，贴到影子上' : muted ? '找一找，哪张画一样？' : '听一听，找一张画'}</p>
        </div> : <div className="garden-lines poem-verses" aria-label="本诗贴纸">
          {ids.map((id, i) => {
            const extra = items.filter(item => item.stickerId === id).length > 1;
            const def = STICKERS[id];
            const lit = active === i;
            return <div key={id} className="garden-line">
              <button type="button" className="garden-token" aria-label={def.name} data-sticker={id}
                data-lit={lit} data-waiting={selected === id && active < 0} onClick={() => void preview(id)}>
                <StickerArt stickerId={id} size={60} />
                <span data-active={lit} aria-current={lit ? 'true' : undefined}>{verses[i].text}</span>
                {!editing && heard.includes(id) && <Check className="garden-tick" size={17}/>}
              </button>
              {editing && <button className="garden-edit" type="button"
                aria-label={extra ? '收起多贴的' + def.name : '再贴一张' + def.name} onClick={() => edit(id)}>
                {extra ? <Minus /> : <Plus />}
              </button>}
            </div>;
          })}
        </div>}
        <div className="garden-actions">
          <button type="button" className="garden-play" onClick={() => {
            soundEngine.unlockAudio();
            if (playingAll) changeMode('idle');
            else void playFull();
          }}>
            {playingAll ? <Square /> : <Play />}{playingAll ? stopLabel : playLabel}
          </button>
          {game ? <>
            <button type="button" onClick={replay} disabled={solved && !paused}>
              {paused && solved ? <><ArrowRight />接着玩</> : <>{muted ? <Eye /> : <RotateCcw />}{hintLabel}</>}
            </button>
            <button type="button" onClick={() => changeMode('idle')}><X />回贴纸</button>
          </> : <>
            <button type="button" onClick={() => startGame('find')}>{muted ? <><Eye />看图找画</> : <><Ear />听诗找画</>}</button>
            <button type="button" onClick={() => startGame('place')}><Puzzle />贴回画里</button>
          </>}
        </div>
        {!game && <div className="garden-foot">
          <p className="garden-prompt" role="status">{celebrating ? '全都亮过啦！' : playingAll ? '看看哪张画亮了？'
            : editing ? '加一张，或收起一张' : demo ? '体验页 · 读完诗来领贴纸' : muted ? '点图看诗句，拖动摆贴纸' : '点图听一句，拖动摆贴纸'}</p>
          {demo ? <button type="button" onClick={onStart}>玩《咏鹅》</button> :
            !playingAll && !celebrating && <button type="button" aria-pressed={editing} onClick={() => {
              changeMode(editing ? 'idle' : 'arrange');
              if (!editing) void voiceManager.speakGuidance('garden_arrange');
            }}>{editing ? <Check /> : <Move />}{editing ? '完成' : '整理贴纸'}</button>}
        </div>}
      </div>
    </div>
  </section>;
}

export function StickerGarden({ progress, initialPoem, onUpdatePlaced, onStartPoem, onStudio, onBackHome }: StickerGardenProps) {
  const albums = POEM_LIST.filter(poem => poem.rewardStickers.some(id => progress.unlockedStickers.includes(id)));
  const [selected, setSelected] = useState<PoemId>(() => initialPoem
    ?? [...progress.completedPoems].reverse().find(id => albums.some(poem => poem.id === id))
    ?? albums[0]?.id ?? 'yonge');
  const poem = albums.find(item => item.id === selected) ?? albums[0] ?? POEMS.yonge;
  const [turned, setTurned] = useState(false);
  function turnPage(id: PoemId) { setTurned(true); setSelected(id); }
  const page = albums.findIndex(item => item.id === poem.id);
  const [samples, setSamples] = useState<PlacedSticker[]>(() => POEMS.yonge.rewardStickers.map(id => ({
    instanceId: 'demo-' + id, stickerId: id, x: STICKERS[id].defaultX, y: STICKERS[id].defaultY, scale: 1,
  })));
  const items = page < 0 ? samples : progress.placedStickers.filter(item => poem.rewardStickers.includes(item.stickerId));
  return <GardenPage key={page < 0 ? 'demo' : poem.id} poem={poem} items={items} demo={page < 0} turned={turned}
    counter={page < 0 ? '体验' : (page + 1) + ' / ' + albums.length}
    previous={page > 0 ? () => turnPage(albums[page - 1].id) : undefined}
    next={page >= 0 && page < albums.length - 1 ? () => turnPage(albums[page + 1].id) : undefined}
    onUpdate={page < 0 ? item => setSamples(old => old.map(p => p.instanceId === item.instanceId ? item : p)) : onUpdatePlaced}
    onBack={onBackHome} onStudio={() => onStudio(poem.id)} onStart={() => onStartPoem(poem.id)} />;
}
