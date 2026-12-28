import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { ShoppingBasket as BasketIcon, Images, Undo2, Volume2 } from 'lucide-react';
import { STICKERS } from '../../data/poems';
import { BOARD_LIMIT, changeProgress } from '../../storage/progressStore';
import { soundEngine } from '../../audio/soundEngine';
import type { FreeBoard, PlacedSticker, StickerId } from '../../types';
import { artworkUrl } from '../../utils/assetUrls';
import { StickerArt } from '../StickerArt';
import { PlayShell, PoemPicker, type PlayProps } from './PlayShell';
import { PlayArt } from './PlayArt';
import { usePlayAudio } from './usePlayAudio';
import './FreeStudio.css';

type Point = { x: number; y: number };
type Drag = { finger: number; start: Point; id: StickerId; item?: PlacedSticker; moved: boolean };
type Edit = (board: FreeBoard) => FreeBoard;
const newId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
const within = (point: Point, rect: DOMRect, tolerance = 0) =>
  point.x >= rect.left - tolerance && point.x <= rect.right + tolerance &&
  point.y >= rect.top - tolerance && point.y <= rect.bottom + tolerance;

function useCanvasHistory(board: FreeBoard) {
  // Only undo edits made here, never replace another tab's drawing or restore a parent reset.
  const history = useRef<{ last: string; past: FreeBoard[] }>({ last: board.revision, past: [] });
  function commit(edit?: Edit) {
    void changeProgress(progress => {
      const current = progress.freeBoard;
      const stack = history.current;
      if (stack.last !== current.revision) stack.past.length = 0;
      const next = edit ? edit(current) : stack.past.pop();
      if (!next || next === current) return progress;
      if (edit) {
        stack.past.push(current);
        if (stack.past.length > 40) stack.past.shift();
      }
      stack.last = newId();
      return { ...progress, freeBoard: { ...next, revision: stack.last } };
    });
  }
  return { commit, undoable: history.current.last === board.revision && history.current.past.length > 0 };
}

// A tap chooses some empty space. A drag always honours the child's position, even on top of another sticker.
function openSpot(pieces: PlacedSticker[]) {
  const spots = Array.from({ length: 63 }, (_, i) => ({
    x: 10 + ((i * 5 + 4) % 9) * 10, y: 14 + ((i * 3 + 3) % 7) * 12,
  }));
  const distance = (spot: Point) => Math.min(...pieces.map(p => Math.hypot(spot.x - p.x, spot.y - p.y)));
  return pieces.length ? spots.reduce((best, point) => distance(best) >= distance(point) ? best : point) : spots[0];
}

export function FreeStudio({ board, ...props }: PlayProps & { board: FreeBoard }) {
  const { poem, onPlay } = props;
  const { pieces } = board;
  const audio = usePlayAudio(poem);
  const { play, muted } = audio;
  const listening = audio.review === 'playing';
  const { commit, undoable } = useCanvasHistory(board);
  const [choosingPaper, setChoosingPaper] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = pieces.find(p => p.instanceId === selectedId);
  const canvas = useRef<HTMLDivElement>(null);
  const basket = useRef<HTMLButtonElement>(null);
  const drag = useRef<Drag | null>(null);
  const [draft, setDraft] = useState<(Point & { id: StickerId; item?: PlacedSticker; recycle: boolean }) | null>(null);
  const previousPoem = useRef(poem.id);
  const singing = useRef(false);
  useEffect(() => {
    const switched = previousPoem.current !== poem.id;
    previousPoem.current = poem.id;
    if (singing.current) { singing.current = false; return; }
    if (!switched) void play(['studio_welcome']);
    else void play([`garden_title_${poem.id}`]);
  }, [poem.id, play]);

  function cancel() { drag.current = null; setDraft(null); }
  useEffect(() => {
    window.addEventListener('resize', cancel);
    document.addEventListener('visibilitychange', cancel);
    return () => {
      window.removeEventListener('resize', cancel);
      document.removeEventListener('visibilitychange', cancel);
    };
  }, []);

  function sing(item: PlacedSticker) {
    const sticker = STICKERS[item.stickerId];
    setSelectedId(item.instanceId);
    if (listening) return;
    soundEngine.playByType(sticker.soundType);
    if (sticker.poemId !== poem.id) {
      singing.current = true;
      onPlay('studio', sticker.poemId);
    }
    void play([sticker]);
  }
  function add(id: StickerId, point?: Point) {
    if (pieces.length >= BOARD_LIMIT) { void play(['studio_full']); return; }
    const item = { instanceId: newId(), stickerId: id, scale: 1, ...(point ?? openSpot(pieces)) };
    commit(b => b.pieces.length >= BOARD_LIMIT ? b : { ...b, pieces: [...b.pieces, item] });
    sing(item);
  }
  function remove(item: PlacedSticker) {
    commit(b => ({ ...b, pieces: b.pieces.filter(p => p.instanceId !== item.instanceId) }));
    setSelectedId(null);
    void play(['studio_remove']);
  }
  function down(e: PointerEvent<HTMLButtonElement>, id: StickerId, item?: PlacedSticker) {
    if (!e.isPrimary || e.button !== 0 || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { finger: e.pointerId, start: { x: e.clientX, y: e.clientY }, id, item, moved: false };
  }
  function move(e: PointerEvent) {
    const g = drag.current;
    if (!g || g.finger !== e.pointerId || !basket.current) return;
    const p = { x: e.clientX, y: e.clientY };
    if (!g.moved && Math.hypot(p.x - g.start.x, p.y - g.start.y) < 9) return;
    g.moved = true;
    setDraft({ ...p, id: g.id, item: g.item, recycle: !!g.item && within(p, basket.current.getBoundingClientRect(), 10) });
  }
  function release(e: PointerEvent) {
    const g = drag.current;
    if (!g || g.finger !== e.pointerId || !canvas.current || !basket.current) return;
    cancel();
    if (!g.moved) { if (g.item) sing(g.item); else add(g.id); return; }
    const p = { x: e.clientX, y: e.clientY };
    if (g.item && within(p, basket.current.getBoundingClientRect(), 10)) { remove(g.item); return; }
    const rect = canvas.current.getBoundingClientRect();
    if (!within(p, rect, 14)) return;
    const spot = { x: (p.x - rect.left) / rect.width * 100, y: (p.y - rect.top) / rect.height * 100 };
    if (!g.item) { add(g.id, spot); return; }
    const moved = { ...g.item, ...spot };
    commit(b => !b.pieces.some(item => item.instanceId === moved.instanceId) ? b : {
      ...b, pieces: [...b.pieces.filter(item => item.instanceId !== moved.instanceId), moved],
    });
    setSelectedId(moved.instanceId);
    if (!listening) soundEngine.playSoftTap();
  }
  const selectedSticker = selected && STICKERS[selected.stickerId];
  const index = listening || audio.active >= 0 ? audio.active : selectedSticker?.poemId === poem.id ? selectedSticker.verseIndex : -1;
  const verses = poem.lines.flatMap(l => l.verses);
  const hint = pieces.length ? 'studio_move' : 'studio_welcome';

  return <PlayShell {...props} mode="studio" audio={audio} onResume={() => void play([hint])}>
    <div className="free-studio" onPointerMove={move} onPointerUp={release}
      onPointerCancel={cancel} onLostPointerCapture={e => { if (drag.current?.finger === e.pointerId) cancel(); }}>
      <div className="free-paper" ref={canvas} role="group" aria-label="我的贴画" data-paper={board.paper}
        style={{ backgroundImage: `url("${artworkUrl(board.paper)}")` }}>
        {!pieces.length && !draft && !listening && <div className="free-empty" aria-hidden="true">
          <PlayArt name="studio" /><span>选一张贴纸，放到画里</span>
        </div>}
        {pieces.map(item => <button key={item.instanceId} type="button" className="free-piece" aria-label={'画里的' + STICKERS[item.stickerId].name}
          data-id={item.instanceId} data-sticker={item.stickerId} data-selected={!listening && item === selected}
          data-singing={listening && item.stickerId === poem.rewardStickers[audio.active]}
          data-lifted={item.instanceId === draft?.item?.instanceId}
          style={{ left: `clamp(var(--edge),${item.x}%,100% - var(--edge))`, top: `clamp(var(--edge),${item.y}%,100% - var(--edge))` }}
          onPointerDown={e => down(e, item.stickerId, item)} onClick={e => { if (!e.detail) sing(item); }}>
          <StickerArt stickerId={item.stickerId} size={92} />
        </button>)}
      </div>
      <div className="free-tools">
        <button type="button" aria-label="换画纸" onClick={() => { audio.stop(); setChoosingPaper(true); }}>
          <Images /><span>换画纸</span>
        </button>
        <button type="button" aria-label="撤销" disabled={!undoable} onClick={() => {
          audio.stop(); commit(); setSelectedId(null); soundEngine.playSoftTap();
        }}><Undo2 /><span>撤销</span></button>
        <button type="button" ref={basket} aria-label="收起贴纸" data-over={draft?.recycle}
          onClick={() => { if (selected) remove(selected); else void play(['studio_move']); }}>
          <BasketIcon /><span>收起来</span>
        </button>
        {!muted && <button type="button" aria-label="听贴画玩法" onClick={() => void play([hint])}><Volume2 /></button>}
      </div>
      <aside className="free-tray">
        <div className="free-verse" role="status" aria-live="polite">
          {index >= 0 ? <span aria-current={listening ? 'true' : undefined}>{verses[index].text}</span> :
            listening ? <span className="free-heading">{poem.title} · {poem.dynastyAuthor}</span> :
            <><PlayArt name="studio" />自由贴画</>}
        </div>
        <div className="free-strip" data-long={poem.rewardStickers.length > 4}>
          {poem.rewardStickers.map(id => <button type="button" aria-label={'贴上' + STICKERS[id].name}
            className="free-pick" key={id} data-sticker={id} data-speaking={audio.active === STICKERS[id].verseIndex}
            onPointerDown={e => down(e, id)} onClick={e => { if (!e.detail) add(id); }}>
            <StickerArt stickerId={id} size={104} />
          </button>)}
        </div>
        <small>点一点贴上，拖一拖换位置</small>
      </aside>
      {draft && createPortal(<div className="free-ghost" style={{ left: draft.x, top: draft.y }}>
        <StickerArt stickerId={draft.id} size={86} />
      </div>, document.body)}
      {choosingPaper && <PoemPicker current={board.paper} paper onSelect={id => {
        if (id !== board.paper) commit(b => ({ ...b, paper: id }));
        setChoosingPaper(false);
      }} onClose={() => setChoosingPaper(false)} />}
    </div>
  </PlayShell>;
}
