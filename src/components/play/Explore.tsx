import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Check, Hand, Play, RotateCcw, Volume2 } from 'lucide-react';
import { scenes } from '../../data/poetryPlay';
import { STICKERS } from '../../data/poems';
import { soundEngine } from '../../audio/soundEngine';
import { coverUrl, artworkUrl } from '../../utils/assetUrls';
import { StickerArt, StickerPicture } from '../StickerArt';
import { PlayArt } from './PlayArt';
import { PlayShell, type PlayProps } from './PlayShell';
import { usePlayAudio } from './usePlayAudio';
import './Explore.css';

const clamp = (value: number) => Math.max(0, Math.min(100, value));

export function Explore(props: PlayProps) {
  const { poem } = props;
  const audio = usePlayAudio(poem);
  const { play, review, muted, busy, paused } = audio;
  const scene = scenes[poem.id];
  const verses = poem.lines.flatMap(line => line.verses);
  const ids = poem.rewardStickers;
  const [found, setFound] = useState<number[]>([]);
  const [selected, setSelected] = useState(-1);
  const [hint, setHint] = useState(false);
  const [light, setLight] = useState(false);
  const gesture = useRef<number | null>(null);
  const [seeking, setSeeking] = useState(0);
  const next = found.includes(seeking) ? ids.findIndex((_, i) => !found.includes(i)) : seeking;
  const complete = next === -1;
  const showing = selected >= 0 && (audio.active >= 0 || complete || (muted && !hint));
  const target = showing ? selected : next;
  const clue = (index: number) => `find_${ids[index]}` as const;

  useEffect(() => {
    const pointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    void play([pointer ? 'explore_mouse' : 'explore_welcome', clue(0)]);
  }, [play]);

  useEffect(() => {
    if (busy || paused || review || complete || hint) return;
    const timer = window.setTimeout(() => {
      if (document.hidden || document.querySelector('dialog[open]')) return;
      setHint(true);
      void play([clue(next)]);
    }, muted && selected >= 0 ? 1250 : 4500);
    return () => clearTimeout(timer);
  }, [busy, next, review, muted, complete, hint, selected, play, paused]);

  function help() {
    if (complete) { void audio.whole(); return; }
    setHint(true);
    void play([clue(next), 'explore_hint']);
  }

  function discover(index: number) {
    if (review || paused || (audio.active >= 0 && index === selected)) return;
    const fresh = !found.includes(index);
    setSelected(index);
    setHint(false);
    const now = fresh ? [...found, index] : found;
    if (fresh) setFound(now);
    soundEngine.playByType(STICKERS[ids[index]].soundType);
    void play([index], () => {
      if (fresh && now.length === ids.length && !muted) void audio.whole('explore_done');
    });
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    const r = event.currentTarget.getBoundingClientRect();
    return { x: clamp((event.clientX - r.left) * 100 / r.width), y: clamp((event.clientY - r.top) * 100 / r.height) };
  }
  function shine(event: PointerEvent<HTMLDivElement>) {
    const { x, y } = point(event);
    // The map is a size container. Move the lens without rendering every button on every mousemove.
    const style = event.currentTarget.style;
    style.setProperty('--light-x', x + '%');
    style.setProperty('--light-y', y + '%');
    style.setProperty('--glass-x', -x + '%');
    style.setProperty('--glass-y', -y + '%');
    if (!light) setLight(true);
  }
  function cancelGesture() { gesture.current = null; setLight(false); }
  function release(event: PointerEvent<HTMLDivElement>) {
    if (gesture.current !== event.pointerId) return;
    const { x, y } = point(event);
    const r = event.currentTarget.getBoundingClientRect();
    cancelGesture();
    const distances = scene.stops.map(([cx, cy]) => Math.hypot((x - cx) * r.width / 100, (y - cy) * r.height / 100));
    const closest = Math.min(...distances);
    if (closest < Math.max(36, r.width * .128)) discover(distances.indexOf(closest));
    else if (!complete && audio.active < 0) { setHint(true); void play([clue(next)]); }
  }
  function reset() {
    setFound([]); setSeeking(0); setSelected(-1); setHint(false);
    void play([clue(0)]);
  }

  const paper = poem.id === 'jiangnan' ? artworkUrl(poem.id) : coverUrl(poem.id);
  const glow = (x: number, y: number, size: number) =>
    `radial-gradient(circle at ${x}% ${y}%, black ${size}%, transparent ${size * 1.95}%)`;
  const windows = found.map(i => glow(scene.stops[i][0], scene.stops[i][1], 15));
  if (light) windows.push('radial-gradient(circle at var(--light-x) var(--light-y), black 18%, transparent 35%)');
  const mask = complete ? 'none' : windows.join(', ') || 'linear-gradient(transparent, transparent)';
  const pond = poem.id === 'jiangnan' && <span className="explore-pond" aria-hidden="true">
    {ids.map((id, i) => {
      const [x, y] = scene.stops[i];
      return <svg key={id} viewBox="0 0 120 120" data-visible={found.includes(i)}
        style={{ left: x + '%', top: y + '%' }}><StickerPicture id={id} /></svg>;
    })}
  </span>;

  return <PlayShell {...props} audio={audio} mode="explore" onAgain={reset} againLabel="再找一遍" onResume={help}>
    <div className="explore-game" data-found={found.length} data-total={ids.length}>
      <div className="explore-paper">
        <div className="explore-map" role="group" aria-label="照一照，找一找"
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0 || gesture.current !== null) return;
            gesture.current = event.pointerId;
            const origin = (event.target as Element).closest('button') ?? event.currentTarget;
            origin.setPointerCapture(event.pointerId);
            shine(event);
          }}
          onPointerMove={event => {
            if (gesture.current === event.pointerId || (event.pointerType === 'mouse' && !event.buttons)) {
              shine(event);
            }
          }}
          onPointerLeave={() => { if (gesture.current === null) setLight(false); }}
          onPointerUp={release} onPointerCancel={cancelGesture} onLostPointerCapture={cancelGesture}>
          <img className="explore-mist" src={paper} alt="" draggable={false} />
          <img className="explore-clear" src={paper} alt="" draggable={false} style={{ maskImage: mask, WebkitMaskImage: mask }} />
          {pond}
          {light && <span className="explore-lens" aria-hidden="true">
            <span className="lens-glass"><span style={{ backgroundImage: `url("${paper}")` }}>{pond}</span></span>
          </span>}
          {ids.map((id, i) => {
            const [x, y] = scene.stops[i];
            const seen = found.includes(i);
            const focus = !seen && i === next && !showing;
            const effect = STICKERS[id].soundType;
            return <button key={id} type="button" aria-label={'找一找' + STICKERS[id].name}
              className="explore-dot" data-index={i} data-seen={seen} data-lit={focus}
              data-speaking={i === audio.active || (showing && i === selected)}
              style={{ left: x + '%', top: y + '%' }}
              onClick={e => { if (!e.detail) discover(i); }}>
              {seen ? <Check strokeWidth={3.5} /> : <span className="firefly" />}
              {focus && hint && <span className="guide-lamp"><PlayArt name="lamp" /><Hand /></span>}
              {seen && selected === i && <i className="discovery-spark" data-effect={effect}>
                {Array.from({ length: 8 }, (_, k) => <i key={k} style={{ transform: `rotate(${k * 45}deg)` }} />)}
              </i>}
            </button>;
          })}
        </div>
      </div>
      <aside className="explore-card">
        <div className="explore-status" role="status">
          <PlayArt name="explore" />诗境探索
          <span>{found.length} / {ids.length}</span>
        </div>
        <button type="button" className="explore-clue" aria-label={complete ? '重听发现的诗句' : '再听线索'}
          onClick={() => complete ? discover(selected) : help()}>
          {target >= 0 && <StickerArt stickerId={ids[target]} size={132} />}
          <span>{showing ? verses[selected].text : scene.stops[next]?.[2]}</span>
          {!muted && <Volume2 />}
        </button>
        <div className="explore-collection" data-long={ids.length > 4}>
          {ids.map((id, i) => <button type="button" key={id} aria-label={(found.includes(i) ? '看看' : '线索，找一找') + STICKERS[id].name}
            data-seen={found.includes(i)} data-current={target === i}
            onClick={() => {
              if (found.includes(i)) discover(i);
              else { setSeeking(i); setHint(true); void play([clue(i), 'explore_hint']); }
            }}><StickerArt stickerId={id} size={72} /></button>)}
        </div>
        <div className="explore-actions">
          {complete ? <>
            <button type="button" onClick={reset}><RotateCcw />重新找</button>
            <button type="button" className="play-solid" onClick={() => void audio.whole()}><Play />{muted ? '连起来看' : '连起来听'}</button>
          </> : <button type="button" className="play-solid" onClick={help}>
            <PlayArt name="lamp" />帮我照一照</button>}
        </div>
      </aside>
    </div>
  </PlayShell>;
}
