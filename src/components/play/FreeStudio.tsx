import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { ShoppingBasket as BasketIcon, Check, ChevronLeft, ChevronRight, Download, Images, Redo2, Undo2, Volume2 } from 'lucide-react';
import { POEM_LIST, STICKERS } from '../../data/poems';
import { BOARD_LIMIT, changeProgress } from '../../storage/progressStore';
import { soundEngine } from '../../audio/soundEngine';
import type { FreeBoard, PlacedSticker, StickerId } from '../../types';
import { artworkUrl, coverUrl } from '../../utils/assetUrls';
import { StickerArt } from '../StickerArt';
import { PlayShell, PoemPicker, type PlayProps } from './PlayShell';
import { PlayArt } from './PlayArt';
import { usePlayAudio } from './usePlayAudio';
import { saveDrawing } from './saveDrawing';
import './FreeStudio.css';

type Point = { x: number; y: number };
type Drag = { finger: number; start: Point; id: StickerId; item?: PlacedSticker; moved: boolean };
type Edit = (board: FreeBoard) => FreeBoard;
const newId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
const desktop = () => window.matchMedia('(hover: hover) and (pointer: fine) and (orientation: landscape)').matches;
const onCanvas = (p: Point, rect: DOMRect) => ({
  x: Math.max(0, Math.min(100, (p.x - rect.left) / rect.width * 100)),
  y: Math.max(0, Math.min(100, (p.y - rect.top) / rect.height * 100)),
});
const within = (point: Point, rect: DOMRect, tolerance = 0) =>
  point.x >= rect.left - tolerance && point.x <= rect.right + tolerance &&
  point.y >= rect.top - tolerance && point.y <= rect.bottom + tolerance;

function useCanvasHistory(board: FreeBoard) {
  // Only undo edits made here, never replace another tab's drawing or restore a parent reset.
  const history = useRef<{ last: string; past: FreeBoard[]; future: FreeBoard[] }>({ last: board.revision, past: [], future: [] });
  function commit(edit?: Edit | 'redo') {
    void changeProgress(progress => {
      const current = progress.freeBoard;
      const stack = history.current;
      if (stack.last !== current.revision) {
        stack.past.length = stack.future.length = 0;
      }
      const next = edit === 'redo' ? stack.future.pop() : edit ? edit(current) : stack.past.pop();
      if (!next || next === current) return progress;
      if (edit) {
        stack.past.push(current);
        if (stack.past.length > 40) stack.past.shift();
        if (edit !== 'redo') stack.future.length = 0;
      } else stack.future.push(current);
      stack.last = newId();
      return { ...progress, freeBoard: { ...next, revision: stack.last } };
    });
  }
  const own = history.current.last === board.revision;
  return { commit, undoable: own && history.current.past.length > 0, redoable: own && history.current.future.length > 0 };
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
  const { commit, undoable, redoable } = useCanvasHistory(board);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [choosingPaper, setChoosingPaper] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [aiming, setAiming] = useState(false);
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
    if (!switched) void play([desktop() ? 'studio_mouse' : 'studio_welcome']);
    else { setAiming(false); setSelectedId(null); void play([`garden_title_${poem.id}`]); }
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
    setAiming(!listening);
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
    setAiming(false);
    void play(['studio_remove']);
  }
  function position(item: PlacedSticker, spot: Point) {
    const moved = { ...item, ...spot };
    commit(b => !b.pieces.some(other => other.instanceId === item.instanceId) ? b : {
      ...b, pieces: [...b.pieces.filter(other => other.instanceId !== item.instanceId), moved],
    });
    setSelectedId(item.instanceId);
    setAiming(false);
    if (!listening) soundEngine.playSoftTap();
  }
  async function save() {
    if (!canvas.current || saving) return;
    setSaving(true);
    setMessage('正在生成图片…');
    try {
      await saveDrawing(board.paper, canvas.current);
      setMessage('已生成图片，请查看下载');
    } catch { setMessage('未能生成图片，画作仍在，可以重试'); }
    finally { setSaving(false); }
  }
  useEffect(() => {
    if (!message || saving) return;
    const timer = setTimeout(() => setMessage(''), 3200);
    return () => clearTimeout(timer);
  }, [message, saving]);
  function historyStep(redo: boolean) {
    audio.stop(); commit(redo ? 'redo' : undefined); setSelectedId(null); setAiming(false); soundEngine.playSoftTap();
  }
  useEffect(() => {
    const keyboard = (e: KeyboardEvent) => {
      if (audio.paused || e.repeat || drag.current || document.querySelector('dialog[open]')) return;
      if (e.ctrlKey || e.metaKey) {
        const redo = e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z');
        if (redo ? redoable : e.key.toLowerCase() === 'z' && undoable) {
          e.preventDefault();
          historyStep(redo);
        }
      }
    };
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  });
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
    const spot = onCanvas(p, rect);
    if (!g.item) { add(g.id, spot); setAiming(false); return; }
    position(g.item, spot);
  }
  const selectedSticker = selected && STICKERS[selected.stickerId];
  const index = listening || audio.active >= 0 ? audio.active : selectedSticker?.poemId === poem.id ? selectedSticker.verseIndex : -1;
  const verses = poem.lines.flatMap(l => l.verses);
  const hint = desktop() ? 'studio_listen' : pieces.length ? 'studio_move' : 'studio_welcome';
  const canPlace = aiming && selected && !draft && !listening;
  const first = Math.floor(POEM_LIST.indexOf(poem) / 5) * 5;
  const group = (direction: number) => onPlay('studio', POEM_LIST[(first + direction*5 + POEM_LIST.length) % POEM_LIST.length].id);

  return <PlayShell {...props} mode="studio" audio={audio} onResume={() => void play([hint])} onReview={() => setAiming(false)}>
    <div className="free-studio" onPointerMove={move} onPointerUp={release}
      onPointerCancel={cancel} onLostPointerCapture={e => { if (drag.current?.finger === e.pointerId) cancel(); }}>
      <div className="free-paper" ref={canvas} role="group" aria-label="我的贴画" data-paper={board.paper}
        data-aiming={!!canPlace}
        onPointerMove={event => {
          if (!canPlace || event.pointerType !== 'mouse' || event.buttons) return;
          const box = event.currentTarget.getBoundingClientRect();
          event.currentTarget.style.setProperty('--cursor-x', (event.clientX - box.left) + 'px');
          event.currentTarget.style.setProperty('--cursor-y', (event.clientY - box.top) + 'px');
        }}
        onClick={event => {
          if (!canPlace || event.target !== event.currentTarget || event.detail !== 1) return;
          position(selected, onCanvas({ x: event.clientX, y: event.clientY }, event.currentTarget.getBoundingClientRect()));
        }}
        style={{ backgroundImage: `url("${artworkUrl(board.paper)}")` }}>
        {!pieces.length && !draft && !listening && <div className="free-empty" aria-hidden="true">
          <PlayArt name="studio" /><span>选一张贴纸，放到画里</span>
        </div>}
        {pieces.map(item => <button key={item.instanceId} type="button" className="free-piece" aria-label={'画里的' + STICKERS[item.stickerId].name}
          data-id={item.instanceId} data-sticker={item.stickerId} data-selected={!listening && item === selected}
          data-singing={listening && item.stickerId === poem.rewardStickers[audio.active]}
          data-lifted={item.instanceId === draft?.item?.instanceId}
          style={{ left: `clamp(var(--edge),${item.x}%,100% - var(--edge))`, top: `clamp(var(--edge),${item.y}%,100% - var(--edge))` }}
          onKeyDown={e => {
            if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(item); return; }
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) || !canvas.current) return;
            e.preventDefault();
            const paper = canvas.current.getBoundingClientRect();
            const pos = e.currentTarget.getBoundingClientRect();
            const step = e.shiftKey ? 24 : 8;
            position(item, onCanvas({
              x: pos.x + pos.width / 2 + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0),
              y: pos.y + pos.height / 2 + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0),
            }, paper));
          }}
          onPointerDown={e => down(e, item.stickerId, item)} onClick={e => { if (!e.detail) sing(item); }}>
          <StickerArt stickerId={item.stickerId} size={92} />
        </button>)}
        {canPlace && <span className="free-preview" aria-hidden="true"><StickerArt stickerId={selected.stickerId} /></span>}
      </div>
      <nav className="free-sources" aria-label="看图换贴纸">
        <button type="button" aria-label="上一组贴纸" onClick={() => group(-1)}><ChevronLeft /></button>
        {POEM_LIST.slice(first, first + 5).map(p => <button type="button" key={p.id}
          aria-pressed={poem.id === p.id} aria-label={`换成《${p.title}》的贴纸`}
          onClick={() => onPlay('studio', p.id)}>
          <img src={coverUrl(p.id)} alt="" draggable={false} />
          {p.id === poem.id && <Check size={21} />}
        </button>)}
        <button type="button" aria-label="下一组贴纸" onClick={() => group(1)}><ChevronRight /></button>
      </nav>
      <div className="free-tools">
        <button type="button" aria-label="换画纸" onClick={() => { audio.stop(); setChoosingPaper(true); }}>
          <Images /><span>换画纸</span>
        </button>
        <button type="button" aria-label="撤销" aria-keyshortcuts="Control+Z Meta+Z" disabled={!undoable} onClick={() => historyStep(false)}>
          <Undo2 /><span>撤销</span></button>
        <button type="button" aria-label="重做" aria-keyshortcuts="Control+Y Control+Shift+Z Meta+Shift+Z"
          disabled={!redoable} onClick={() => historyStep(true)}><Redo2 /><span>重做</span></button>
        <button type="button" ref={basket} aria-label="收起贴纸" data-over={draft?.recycle}
          onClick={() => { if (selected) remove(selected); else void play(['studio_move']); }}>
          <BasketIcon /><span>收起</span>
        </button>
        <button type="button" aria-label="保存贴画为图片" disabled={!pieces.length || saving} onClick={() => void save()}>
          <Download /><span>保存</span></button>
        {!muted && <button type="button" aria-label="听贴画玩法" onClick={() => void play([hint])}><Volume2 /></button>}
      </div>
      {message && <span className="free-notice" role="status">{message}</span>}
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
        <small>{canPlace ? '再点画里的空白处，贴到那里' : desktop() ? '拖动贴纸或用方向键移动' : '点一点贴上，拖一拖换位置'}</small>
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
