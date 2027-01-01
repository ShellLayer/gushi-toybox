import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowLeftRight, ArrowRight, Check, Hand, Play, RotateCcw, Volume2 } from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { STICKERS } from '../../data/poems';
import { scenes } from '../../data/poetryPlay';
import type { VoiceKey } from '../../data/voiceManifest';
import { artworkUrl } from '../../utils/assetUrls';
import { StickerPicture } from '../StickerArt';
import { PlayArt } from './PlayArt';
import { PlayShell, type PlayProps } from './PlayShell';
import { usePlayAudio, type Cue } from './usePlayAudio';
import './FamilyTheater.css';

type Side = 0 | 1;
const other = (side: Side): Side => side === 0 ? 1 : 0;

// The poetry stickers sometimes show two characters together. Give each player a distinct prop.
const paintedRoles = new Set(['小水波', '小鱼', '春风', '小蝴蝶', '黄蝴蝶', '小荷叶']);
type Rod = { finger: number; x: number; y: number; moved: boolean };

export function FamilyTheater(props: PlayProps) {
  const { poem } = props;
  const audio = usePlayAudio(poem);
  const { play, muted, busy, review, paused } = audio;
  const [child, setChild] = useState<Side | null>(null);
  const [turn, setTurn] = useState(0);
  const [curtainCall, setCurtainCall] = useState(false);
  const [demonstrate, setDemonstrate] = useState(false);
  const lastPress = useRef(-Infinity);
  const rods = useRef(new Map<Side, Rod>());
  const casting = child === null;
  const { roles, stops } = scenes[poem.id];
  const verses = poem.lines.flatMap(line => line.verses);
  const actor = turn % 2;
  const intro = `cast_${poem.id}` as const;

  useEffect(() => { void play([intro]); }, [intro, play]);
  useEffect(() => {
    if (casting || paused || review || busy || curtainCall || demonstrate) return;
    const timer = window.setTimeout(() => setDemonstrate(true), 3200);
    return () => clearTimeout(timer);
  }, [turn, casting, paused, review, busy, curtainCall, demonstrate]);

  function perform(side: Side, index: number, introduce = false) {
    setDemonstrate(false);
    setTurn(index);
    setChild(side);
    setCurtainCall(false);
    const cues: Cue[] = [];
    if (introduce) cues.push(`pair_${poem.id}_${side}`);
    const invite: VoiceKey = side === index % 2 ? 'stage_child' : 'stage_grown';
    cues.push(index, invite, `actout_${poem.rewardStickers[index]}`);
    if (index === 0) cues.push('stage_next');
    void play(cues);
  }

  function again() {
    if (child === null) void play([intro]);
    else if (curtainCall) void audio.whole('stage_together', 'stage_again');
    else perform(child, turn);
  }
  function exchange(restart = false) {
    if (child !== null) perform(other(child), restart || curtainCall ? 0 : turn, true);
  }
  function takeBow() {
    // Leave the action on screen for as long as the two players need.
    if (busy || child === null || performance.now() - lastPress.current < 520) return;
    lastPress.current = performance.now();
    if (curtainCall) { void audio.whole('stage_together', 'stage_again'); return; }
    soundEngine.playByType(STICKERS[poem.rewardStickers[turn]].soundType);
    if (turn + 1 < verses.length) perform(child, turn + 1);
    else {
      setCurtainCall(true);
      if (!muted) void audio.whole('stage_together', 'stage_again');
    }
  }
  function choose(side: Side) {
    if (casting) { lastPress.current = performance.now(); perform(side, 0, true); return; }
    if (side === actor || curtainCall) takeBow();
    else if (!busy) { setDemonstrate(true); void play(['stage_next']); }
  }
  // The adult can keep a hand on the keyboard while the child operates the mouse.
  // Leave Space on the toolbar, role chooser and other focused controls native.
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.code !== 'Space' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          casting || review || paused || document.querySelector('dialog[open]')) return;
      const el = event.target;
      if (el !== document.body && !(el instanceof Element && el.closest('.puppet, .theater-next'))) return;
      event.preventDefault();
      if (!event.repeat) takeBow();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  // Each hand owns its own rod. A wobble counts as a tap, a performance never skips the verse.
  function hold(event: PointerEvent<HTMLButtonElement>, side: Side) {
    if (event.button !== 0) return;
    rods.current.set(side, { finger: event.pointerId, x: event.clientX, y: event.clientY, moved: false });
    if (!casting) event.currentTarget.setPointerCapture(event.pointerId);
  }
  function puppeteer(event: PointerEvent<HTMLButtonElement>, side: Side) {
    const rod = rods.current.get(side);
    if (casting || !rod || event.pointerId !== rod.finger) return;
    const dx = event.clientX - rod.x, dy = event.clientY - rod.y;
    if (!rod.moved && Math.hypot(dx, dy) < 10) return;
    const button = event.currentTarget;
    if (!rod.moved && !busy) soundEngine.playByType(STICKERS[roles[side][1]].soundType);
    rod.moved = true;
    const tilt = Math.max(-24, Math.min(24, dx * 75 / button.clientHeight));
    const lift = Math.max(-.15, Math.min(.12, dy / button.clientHeight));
    button.dataset.held = 'true';
    button.style.setProperty('--tilt', tilt + 'deg');
    button.style.setProperty('--lift', lift * 100 + '%');
  }
  function release(event: PointerEvent<HTMLButtonElement>, side: Side) {
    const rod = rods.current.get(side);
    if (!rod || event.pointerId !== rod.finger) return;
    delete event.currentTarget.dataset.held;
    // Keep the drag flag until click (which follows pointerup on iOS).
    rod.finger = -1;
  }
  const who = child === actor ? '小朋友' : '大人';
  return <PlayShell {...props} audio={audio} mode="theater" onAgain={casting ? undefined : () => exchange(true)}
    againLabel="换角色再演" onResume={again}>
    <div className="theater-game" data-turn={turn} data-child={child} data-ready={!busy || casting}
      data-casting={casting} data-finished={curtainCall}>
      <div className="theater-stage" style={{ backgroundImage: `url("${artworkUrl(poem.id)}")` }}>
        <div className="theater-valance" aria-hidden="true" />
        <span className="theater-marquee" aria-live="polite">
          {casting ? '你想演谁？' : curtainCall ? '一起谢幕' : `${who}演${roles[actor][0]}`}
        </span>
        <div className="puppets">
          {([0, 1] as const).map(i => {
            const [name, prop] = roles[i];
            const active = !casting && !curtainCall && actor === i;
            const person = child === i ? '小朋友' : '大人';
            return <button type="button" key={prop} className="puppet" data-side={i}
              data-active={active} data-owner={casting ? undefined : person}
              aria-label={casting ? `我演${name}` : `${person}演${name}`}
              onPointerDown={event => hold(event, i)} onPointerMove={event => puppeteer(event, i)}
              onPointerCancel={event => release(event, i)} onPointerUp={event => release(event, i)}
              onLostPointerCapture={event => release(event, i)}
              onClick={event => { if (!event.detail || !rods.current.get(i)?.moved) choose(i); }}>
              <span className="puppet-rod">
                <span className="puppet-pole" />
                <span className="puppet-face">
                  {paintedRoles.has(name) ? <i aria-hidden="true" data-prop={name} /> :
                    <svg viewBox="0 0 120 120" aria-hidden="true"><StickerPicture id={prop} /></svg>}
                  {!casting && <PlayArt name={child === i ? 'child' : 'adult'} />}
                  {active && !busy && <Hand className="puppet-hand" data-hint={demonstrate} />}
                </span>
                <span className="puppet-name">{name}</span>
              </span>
            </button>;
          })}
        </div>
      </div>
      <aside className="theater-book">
        {casting ? <>
          <PlayArt name="theater" />
          <h2>亲子小剧场</h2>
          <p>点一个木偶，另一个给大人</p>
          <button type="button" className="play-solid" onClick={() => muted ? choose(0) : again()}>
            {muted ? <><Hand />我先演{roles[0][0]}</> : <><Volume2 />再听一遍</>}
          </button>
        </> : <>
          <div className="theater-steps" aria-label={`第${turn + 1}句，共${stops.length}句`}>
            {stops.map(([, , clue], i) => <i key={clue} data-done={i < turn || curtainCall} data-now={turn === i}>
              {(turn > i || curtainCall) && <Check size={14} />}
            </i>)}
          </div>
          <div className="theater-cue" role="status">
            <h2 aria-current={audio.active === turn ? 'true' : undefined}>{verses[turn].text}</h2>
            <p>{curtainCall ? '两个人，一起来演整首诗。' : stops[turn][3]}</p>
          </div>
          <button type="button" className="play-solid theater-next" onClick={busy ? audio.stop : takeBow}
            aria-label={curtainCall ? '一起演全诗' : busy ? '跳过这次示范' : '演好啦'}>
            {curtainCall ? <><Play />一起演全诗</> : busy ? <><Hand />我来演</> :
              <>演好啦<ArrowRight /><kbd aria-hidden="true">空格</kbd></>}
          </button>
          <div className="theater-tools">
            <button type="button" onClick={event => {
              if (event.detail) event.currentTarget.blur();
              if (muted) perform(child, 0); else again();
            }}>
              {muted ? <><RotateCcw />重新演</> : <><Volume2 />再听一遍</>}
            </button>
            <button type="button" onClick={event => {
              if (event.detail) event.currentTarget.blur();
              exchange();
            }}><ArrowLeftRight />换角色</button>
          </div>
        </>}
      </aside>
    </div>
  </PlayShell>;
}
