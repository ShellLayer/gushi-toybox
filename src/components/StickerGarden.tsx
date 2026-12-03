import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, Ear, Home, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import { POEM_LIST, STICKERS } from '../data/poems';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import type { PlacedSticker, PoemId, ProgressState, StickerId } from '../types';
import { artworkUrl } from '../utils/assetUrls';
import { clientToSvgPoint } from '../utils/svgPoint';
import { StickerArt } from './StickerArt';
import { PoemVerses } from './PoemHeaderCard';
import './StickerGarden.css';

interface StickerGardenProps {
  progress: ProgressState;
  initialPoem?: PoemId;
  onUpdatePlaced: (item: PlacedSticker, action: 'add' | 'move') => void;
  onStartPoem: (id: PoemId) => void;
  onBackHome: () => void;
}

type Activity = 'idle' | 'full' | 'find' | 'found';

export function StickerGarden({ progress, initialPoem, onUpdatePlaced, onStartPoem, onBackHome }: StickerGardenProps) {
  const albums = POEM_LIST.filter(poem => poem.rewardStickers.some(id => progress.unlockedStickers.includes(id)));
  const lastOwned = progress.unlockedStickers.at(-1);
  const [selected, setSelected] = useState<PoemId>(() => initialPoem
    ?? [...progress.completedPoems].reverse().find(id => albums.some(poem => poem.id === id))
    ?? (lastOwned && STICKERS[lastOwned]?.poemId) ?? 'yonge');
  const poem = albums.find(item => item.id === selected) ?? albums[0];
  const page = albums.findIndex(item => item.id === poem?.id);
  const placed = progress.placedStickers.filter(item => STICKERS[item.stickerId]?.poemId === poem?.id);
  const [activity, setActivity] = useState<Activity>('idle');
  const activityRef = useRef<Activity>('idle');
  const [clue, setClue] = useState<StickerId | null>(null);
  const [feedback, setFeedback] = useState('');
  const sequence = useRef(0);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ pointerId: number; item: PlacedSticker; x: number; y: number; moved: boolean } | null>(null);
  const [draft, setDraft] = useState<PlacedSticker | null>(null);
  const hasAlbum = !!poem;

  function mode(next: Activity) {
    activityRef.current = next;
    setActivity(next);
  }

  useEffect(() => {
    void voiceManager.speakGuidance(hasAlbum ? 'garden_welcome' : 'garden_empty');
    return () => { sequence.current++; voiceManager.stopSpeech(); };
  }, [hasAlbum]);

  function stop() {
    sequence.current++;
    voiceManager.stopSpeech();
    mode('idle');
    setFeedback('');
  }

  function turnPage(direction: number) {
    stop();
    drag.current = null;
    setDraft(null);
    setClue(null);
    setSelected(albums[page + direction].id);
  }

  async function playFull() {
    if (!poem || activityRef.current === 'full') return;
    const turn = ++sequence.current;
    mode('full');
    setFeedback('');
    await voiceManager.speak(poem.fullVoiceKey);
    if (turn === sequence.current) mode('idle');
  }

  async function ask(target: StickerId, again = false) {
    const turn = ++sequence.current;
    mode('find');
    setClue(target);
    setFeedback(again ? '再听听，找一找' : '听诗句，找画里的贴纸');
    if (again) await voiceManager.speakGuidance('garden_retry');
    if (turn !== sequence.current) return;
    await voiceManager.speak(STICKERS[target].voiceKey);
    if (turn === sequence.current) await voiceManager.speakGuidance(`garden_find_${target}`);
  }

  function startGame() {
    if (!poem) return;
    soundEngine.unlockAudio();
    const options = poem.rewardStickers.filter(id => progress.unlockedStickers.includes(id));
    const other = options.filter(id => id !== clue);
    const choices = other.length ? other : options;
    void ask(choices[Math.floor(Math.random() * choices.length)]);
  }

  async function choose(id: StickerId) {
    if (!clue || activityRef.current !== 'find') return;
    if (id !== clue) { await ask(clue, true); return; }
    const turn = ++sequence.current;
    mode('found');
    setFeedback(`找到${STICKERS[id].name}了！`);
    await voiceManager.speakGuidance('garden_found');
    if (turn === sequence.current) await playFull();
  }

  function tapSticker(id: StickerId, fromTray = false) {
    soundEngine.unlockAudio();
    if (activityRef.current === 'find') { void choose(id); return; }
    if (activityRef.current === 'found') return;
    if (fromTray) {
      const copies = placed.filter(item => item.stickerId === id);
      if (copies.length < 2) {
        const def = STICKERS[id];
        const x = copies.length ? (copies[0].x + 125 > 900 ? copies[0].x - 125 : copies[0].x + 125) : def.defaultX;
        onUpdatePlaced({ instanceId: id + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), stickerId: id, x,
          y: copies[0]?.y ?? def.defaultY, scale: 1 }, 'add');
      }
    }
    void playFull();
  }

  function startDrag(event: PointerEvent<SVGGElement>, item: PlacedSticker) {
    if (!event.isPrimary || drag.current) return;
    const point = clientToSvgPoint(svg.current, event.clientX, event.clientY);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, item, ...point, moved: false };
  }

  function move(event: PointerEvent) {
    const gesture = drag.current;
    if (!gesture || gesture.pointerId !== event.pointerId || activityRef.current === 'find') return;
    const point = clientToSvgPoint(svg.current, event.clientX, event.clientY);
    const dx = point.x - gesture.x, dy = point.y - gesture.y;
    if (Math.hypot(dx, dy) <= 10 && !gesture.moved) return;
    gesture.moved = true;
    setDraft({ ...gesture.item, x: Math.max(62, Math.min(938, gesture.item.x + dx)),
      y: Math.max(62, Math.min(563, gesture.item.y + dy)) });
  }

  function endDrag(event: PointerEvent, cancelled = false) {
    const gesture = drag.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    drag.current = null;
    if (!cancelled) {
      if (gesture.moved && draft) {
        onUpdatePlaced(draft, 'move');
        if (activityRef.current === 'idle') {
          soundEngine.unlockAudio();
          soundEngine.playByType(STICKERS[draft.stickerId].soundType);
        }
      }
      else if (!gesture.moved) tapSticker(gesture.item.stickerId);
    }
    setDraft(null);
  }

  return (
    <section className="sticker-garden" aria-label="古诗百宝园">
      <header className="garden-nav">
        <button type="button" className="poem-tool" aria-label="返回选诗" onClick={onBackHome}><Home /></button>
        <h1>古诗百宝园</h1>
        <button type="button" className="poem-tool" aria-label="播报百宝园说明" onClick={() => {
          soundEngine.unlockAudio(); stop(); void voiceManager.speakGuidance(poem ? 'garden_welcome' : 'garden_empty');
        }}><Volume2 /></button>
      </header>
      {poem ? <div className="garden-spread">
        <div className="garden-picture">
          <svg ref={svg} viewBox="0 0 1000 625" className="garden-canvas" aria-label={poem.title + '的贴纸画'}
            onPointerMove={move} onPointerUp={e => endDrag(e)} onPointerCancel={e => endDrag(e, true)}
            onLostPointerCapture={e => endDrag(e, true)}>
            <image href={artworkUrl(poem.id)} width="1000" height="625" preserveAspectRatio="xMidYMid slice" />
            {placed.map(saved => {
              const item = draft?.instanceId === saved.instanceId ? draft : saved;
              return <g key={item.instanceId} transform={`translate(${item.x} ${item.y})`} role="button"
                aria-label={'画中的' + STICKERS[item.stickerId].name} tabIndex={0} className="garden-sticker"
                onPointerDown={e => startDrag(e, saved)} onClick={e => { if (e.detail === 0) tapSticker(item.stickerId); }}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapSticker(item.stickerId); } }}>
                <circle r="61" fill="transparent" /><g transform="translate(-54 -54)"><StickerArt stickerId={item.stickerId} size={108} /></g>
              </g>;
            })}
          </svg>
        </div>
        <div className="garden-page">
          <nav className="garden-pages" aria-label="选择诗画">
            <button type="button" aria-label="上一首诗画" disabled={page === 0} onClick={() => turnPage(-1)}><ChevronLeft /></button>
            <div><h2>{poem.title}</h2><small>{poem.dynastyAuthor}</small></div>
            <button type="button" aria-label="下一首诗画" disabled={page === albums.length - 1} onClick={() => turnPage(1)}><ChevronRight /></button>
          </nav>
          <PoemVerses poem={poem} />
          <div className="garden-actions">
            <button type="button" className="garden-play" onClick={() => { soundEngine.unlockAudio(); if (activity === 'full') stop(); else void playFull(); }}>
              {activity === 'full' ? <Square /> : <Play />}{activity === 'full' ? '停止朗读' : '听全诗'}
            </button>
            <button type="button" onClick={activity === 'find' && clue ? () => { soundEngine.unlockAudio(); void ask(clue); } : startGame}>
              {activity === 'find' ? <RotateCcw /> : <Ear />}{activity === 'find' ? '再听线索' : '听诗找画'}
            </button>
          </div>
          <p className="garden-prompt" role="status">{feedback || '轻点听诗，拖动画中的贴纸'}</p>
          <div className="garden-tray" role="group" aria-label="本诗贴纸">
            {poem.rewardStickers.filter(id => progress.unlockedStickers.includes(id)).map(id =>
              <button key={id} type="button" aria-label={STICKERS[id].name} onClick={() => tapSticker(id, true)}>
                <StickerArt stickerId={id} size={58} /><span>{STICKERS[id].name}</span>
              </button>)}
          </div>
        </div>
      </div> : <div className="garden-empty" style={{ backgroundImage: `url("${artworkUrl('yonge')}")` }}>
        <div><StickerArt stickerId="goose" size={88} /><h2>去找第一张贴纸</h2>
          <button type="button" className="garden-play" onClick={() => { soundEngine.unlockAudio(); onStartPoem('yonge'); }}><Play />玩《咏鹅》</button>
        </div>
      </div>}
    </section>
  );
}
