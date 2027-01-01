import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Ear, LayoutGrid, SkipForward, Hand, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import { PoemPicker } from './play/PlayShell';
import { classroomMuted } from '../classroom';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import { POEM_LIST } from '../data/poems';
import { actionVoices, replyIndices } from '../data/voiceManifest';
import type { PoemConfig, PoemId } from '../types';
import { coverUrl } from '../utils/assetUrls';
import { StickerArt } from './StickerArt';
import './PictureRelay.css';

interface Props {
  poem: PoemConfig;
  usingBackup: boolean;
  onSelect: (id: PoemId) => void;
  onPlay: () => void;
  onPuzzle: () => void;
  onBack: () => void;
}

type Phase = 'ready' | 'lead' | 'prompt' | 'turn' | 'answer' | 'next' | 'full' | 'end';
type Level = 'word' | 'line';

export function PictureRelay(props: Props) {
  const [level, setLevel] = useState<Level>('word');
  return <RelayPoem key={props.poem.id} {...props} level={level} setLevel={setLevel} />;
}

function RelayPoem({ poem, usingBackup, onSelect, onPlay, onPuzzle, onBack, level, setLevel }:
  Props & { level: Level; setLevel: (level: Level) => void }) {
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<Phase>('ready');
  const [picking, setPicking] = useState(false);
  const [paused, setPaused] = useState(false);
  const sequence = useRef(0);
  const beforeFull = useRef<Phase>('ready');
  const reading = useSyncExternalStore(voiceManager.subscribeVerse, voiceManager.getVerse);
  const muted = classroomMuted;
  const verses = poem.lines.flatMap(line => line.verses);
  const answers = replyIndices(poem.id);
  const target = answers[round];
  const first = round === 0 ? 0 : answers[round - 1] + 1;
  const finalRound = round === answers.length - 1;
  const current = reading?.poemId === poem.id ? reading.index : -1;
  const whole = phase === 'full' || phase === 'end';
  const revealed = phase === 'answer' || phase === 'next';
  const answer = verses[target].text;
  const prompt = level === 'line' ? '……' : answer.slice(0, -2) + '……';
  const poemIndex = POEM_LIST.findIndex(item => item.id === poem.id);

  function cancel() {
    sequence.current++;
    voiceManager.stopSpeech();
  }

  useEffect(() => {
    const pause = () => {
      if (!document.hidden) return;
      cancel();
      setPaused(true);
    };
    document.addEventListener('visibilitychange', pause);
    return () => {
      document.removeEventListener('visibilitychange', pause);
      cancel();
    };
  }, []);

  // An interrupted reading must never count as a finished turn.
  const lastMute = useRef(muted);
  useEffect(() => {
    if (lastMute.current === muted) return;
    lastMute.current = muted;
    cancel();
    if (phase === 'lead' || phase === 'prompt') setPhase('turn');
    if (phase === 'answer' || phase === 'full') setPaused(true);
  }, [muted, phase]);

  function begin() {
    soundEngine.unlockAudio();
    cancel();
    setPaused(false);
    return sequence.current;
  }

  async function cue(index: number, explain = false, difficulty = level) {
    const ticket = begin();
    const start = index === 0 ? 0 : answers[index - 1] + 1;
    setRound(index);
    setPhase('lead');
    if (explain && !muted) await voiceManager.speakGuidance(difficulty === 'word' ? 'relay_word' : 'relay_line');
    // 江南 has an extra introductory verse before the four directions.
    for (let i = start; i < answers[index]; i++) {
      if (ticket !== sequence.current) return;
      await voiceManager.speakVerse(poem.id, i);
    }
    if (ticket !== sequence.current) return;
    if (difficulty === 'word' && !muted) {
      setPhase('prompt');
      await voiceManager.speakGuidance(`relay_${poem.id}_${answers[index]}`);
    }
    if (ticket === sequence.current) setPhase('turn');
  }

  async function hearAll(from = phase) {
    const ticket = begin();
    if (from !== 'full') {
      beforeFull.current = from === 'answer' ? 'next' : from === 'lead' || from === 'prompt' ? 'turn' : from;
    }
    setPhase('full');
    await voiceManager.reviewPoem(poem.id);
    if (ticket !== sequence.current) return;
    setPhase('end');
    if (!muted) void voiceManager.speakGuidance(`act_${poem.id}`);
  }

  async function reveal() {
    if (phase === 'answer' && !paused) return;
    const ticket = begin();
    setPhase('answer');
    await voiceManager.speakVerse(poem.id, target);
    if (ticket !== sequence.current) return;
    setPhase('next');
    if (finalRound && !muted) {
      await hearAll('next');
    } else if (round === 0 && !muted) {
      await voiceManager.speakGuidance('relay_next');
    }
  }

  function switchLevel(next: Level) {
    if (level === next) return;
    setLevel(next);
    if (phase !== 'ready') void cue(round, true, next);
  }

  function stepPoem(direction: number) {
    cancel();
    const next = (poemIndex + direction + POEM_LIST.length) % POEM_LIST.length;
    onSelect(POEM_LIST[next].id);
  }

  function resume() {
    if (phase === 'full') void hearAll();
    else if (phase === 'answer') void reveal();
    else if (phase === 'lead' || phase === 'prompt') void cue(round);
    else setPaused(false);
  }

  const playing = phase === 'lead' || phase === 'prompt' || phase === 'answer';
  const showPrompt = phase === 'turn' || phase === 'prompt';
  const lead = verses.slice(first, target);
  const hint = phase === 'ready' ? '一人一句，轮流来'
    : phase === 'turn' ? '轮到你啦，点图揭晓'
    : phase === 'next' ? (finalRound ? '把整首诗连起来' : '点箭头，接着玩')
    : phase === 'answer' ? '一起读' : '听一听';

  return <section className="picture-relay" aria-label="看图接诗" data-phase={phase} data-round={round}>
    <header className="relay-top" inert={paused}>
      <button type="button" className="relay-icon" aria-label="返回选诗" onClick={onBack}><ArrowLeft /></button>
      <nav aria-label="切换古诗">
        <button type="button" className="relay-icon" aria-label="上一首" onClick={() => stepPoem(-1)}><ChevronLeft /></button>
        <button type="button" className="relay-pick" aria-label="看图选诗" onClick={() => {
          cancel();
          if (phase === 'full') setPhase(beforeFull.current);
          if (playing) setPhase('turn');
          setPicking(true);
        }}><div data-heading={phase === 'full' && current < 0}><h1>{poem.title}</h1><small>{poem.dynastyAuthor}{usingBackup && ' · 备用朗读'}</small></div><LayoutGrid size={17} /></button>
        <button type="button" className="relay-icon" aria-label="下一首" onClick={() => stepPoem(1)}><ChevronRight /></button>
      </nav>
      <button type="button" className="relay-icon" style={{ visibility: finalRound && phase === 'next' ? 'hidden' : 'visible' }}
        aria-label={phase === 'full' && !paused ? '停止全诗' : muted ? '看全诗' : '听全诗'}
        onClick={() => { if (phase === 'full' && !paused) { cancel(); setPhase(beforeFull.current); } else void hearAll(); }}>
        {phase === 'full' && !paused ? <Square /> : <Play />}
      </button>
    </header>
    <div className="relay-body" inert={paused}>
      <div className="relay-picture" data-poem={poem.id} style={{ backgroundImage: `url("${coverUrl(poem.id)}")` }}>
        {!whole && <div className="relay-lead" aria-label="上句">
          {lead.map((verse, i) => <div key={verse.start} data-cued={current === first + i}>
            <StickerArt stickerId={poem.rewardStickers[first + i]} size={50} />
            <span>{verse.text}</span>
          </div>)}
        </div>}
        {phase === 'full' && <div className="relay-picture-verse">
          {current >= 0 && <StickerArt stickerId={poem.rewardStickers[current]} size={140} />}
        </div>}
        {phase === 'end' && <button type="button" className="relay-action" disabled={muted}
          aria-label={muted ? '一起做动作' : '再听一次动作提示'}
          onClick={() => { begin(); void voiceManager.speakGuidance(`act_${poem.id}`); }}>
          {muted ? <Hand /> : <Volume2 />}
          <span>{actionVoices[`act_${poem.id}`]}</span>
        </button>}
      </div>
      <div className="relay-page">
        {whole ? <>
          <div className="relay-summary poem-verses">
            {verses.map((verse, i) => <span key={verse.start} data-active={current === i}
              aria-current={current === i ? 'true' : undefined}>{verse.text}</span>)}
          </div>
          <div className="relay-controls relay-finish">
            <button type="button" className="relay-secondary" onClick={onPlay}><Hand />去玩诗画</button>
            <button type="button" onClick={onPuzzle}>拼诗挑战</button>
            <button type="button" className="relay-primary" onClick={() => void cue(0)}><RotateCcw />再接一遍</button>
          </div>
        </> : <>
          <div className="relay-level" role="group" aria-label="接诗难度">
            <button type="button" aria-pressed={level === 'word'} onClick={() => switchLevel('word')}>接一个字</button>
            <button type="button" aria-pressed={level === 'line'} onClick={() => switchLevel('line')}>接一整句</button>
          </div>
          <button type="button" className="relay-answer" data-sticker={poem.rewardStickers[target]}
            disabled={playing || paused} aria-label={phase === 'ready' ? '开始接诗' : revealed ? '再读下句' : '揭晓下句'}
            onClick={() => phase === 'ready' ? void cue(0, true) : void reveal()}>
            <StickerArt stickerId={poem.rewardStickers[target]} size={163} />
            <i>{phase === 'ready' ? <Play /> : showPrompt ? <Hand /> : <Volume2 />}</i>
          </button>
          <div className="relay-reply" aria-live="polite">
            {revealed ? answer : showPrompt ? prompt : phase === 'ready' ? '看图接诗' : '……'}
          </div>
          <p className="relay-message" role="status">{muted && playing ? '看一看' : hint}</p>
          <div className="relay-controls">
            {phase === 'ready'
              ? <button type="button" className="relay-primary" aria-label="一起开始" onClick={() => void cue(0, true)}><Play />一起开始</button>
              : <>
                {playing ? <button type="button" onClick={() => { cancel(); setPhase(phase === 'answer' ? 'next' : 'turn'); }}>
                  <SkipForward />{phase === 'answer' ? '读好啦' : '我来接'}</button>
                  : <button type="button" className="relay-secondary" onClick={() => void cue(round)}>
                  {muted ? <RotateCcw /> : <Ear />}{muted ? '再看一遍' : '再听一遍'}
                </button>}
                {phase === 'next' ? <button type="button" className="relay-primary"
                  onClick={() => finalRound ? void hearAll() : void cue(round + 1)}>
                  <ArrowRight />{finalRound ? muted ? '看全诗' : '听全诗' : '下一轮'}
                </button> : <button type="button" className="relay-primary" onClick={() => void reveal()} disabled={playing}>
                  <Hand />{muted ? '看下句' : '听下句'}
                </button>}
              </>}
          </div>
          <div className="relay-dots" aria-label={`第${round + 1}轮，共${answers.length}轮`}>
            {answers.map((index, i) => <i key={index} data-on={i <= round} />)}
          </div>
        </>}
      </div>
    </div>
    {picking && <PoemPicker current={poem.id} onClose={() => setPicking(false)}
      onSelect={id => { setPicking(false); if (id !== poem.id) onSelect(id); }} />}
    {paused && <div className="relay-paused">
      <button type="button" className="relay-primary" onClick={resume}><Play />
        {phase === 'full' ? muted ? '从头看全诗' : '从头听全诗' : '接着玩'}</button>
    </div>}
  </section>;
}
