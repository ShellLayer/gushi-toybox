import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, LayoutGrid, Play, RotateCcw, Square, X } from 'lucide-react';
import { POEM_LIST } from '../../data/poems';
import { scenes } from '../../data/poetryPlay';
import type { PoemConfig, PoemId, PlayMode } from '../../types';
import { coverUrl } from '../../utils/assetUrls';
import { StickerArt } from '../StickerArt';
import type { PlayAudio } from './usePlayAudio';
import { PlayArt } from './PlayArt';
import './PlayShell.css';

export interface PlayProps {
  poem: PoemConfig;
  usingBackup: boolean;
  onPlay: (mode: PlayMode, id: PoemId) => void;
  onBack: () => void;
}

const names = { puzzle: '拼诗挑战', explore: '诗境探索', theater: '亲子小剧场', studio: '自由贴画' };

export function PoemPicker({ onSelect, onClose, current, paper = false }: {
  onSelect: (id: PoemId) => void; onClose: () => void; current: PoemId; paper?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
    return () => dialog.close();
  }, []);
  return <dialog className="play-picker" ref={ref} onCancel={onClose} aria-label={paper ? '选一张画纸' : '选一首诗'}
    onClick={e => { if (e.target === ref.current) onClose(); }}>
    <div>
      <header><b>{paper ? '选一张画纸' : '选一首诗'}</b>
        <button type="button" className="play-circle" aria-label={paper ? '关闭选画' : '关闭选诗'} onClick={onClose}><X /></button>
      </header>
      <div className="play-choices">{POEM_LIST.map(item => <button key={item.id} type="button"
        aria-label={`${paper ? '画纸' : '选择'}《${item.title}》`} aria-pressed={item.id === current}
        onClick={() => onSelect(item.id)}>
        <img loading="lazy" src={paper ? `${import.meta.env.BASE_URL}art/${item.id}.webp` : coverUrl(item.id)} alt="" />
        {item.title}
      </button>)}</div>
    </div>
  </dialog>;
}

interface ShellProps extends PlayProps {
  mode: PlayMode;
  audio: PlayAudio;
  children: ReactNode;
  onResume: () => void;
  onAgain?: () => void;
  againLabel?: string;
  onReview?: () => void;
}

export function PlayShell({ mode, audio, poem, onBack, onPlay, children, onResume, onAgain, againLabel, onReview, usingBackup }: ShellProps) {
  const [picking, setPicking] = useState(false);
  const { review, active, muted, paused } = audio;
  // The child's own picture is the illustration while listening in the free canvas.
  const showScroll = mode !== 'studio' && !!review;
  const index = POEM_LIST.indexOf(poem);
  const verses = poem.lines.flatMap(l => l.verses);
  const select = (id: PoemId) => {
    setPicking(false);
    audio.stop();
    if (id !== poem.id) onPlay(mode, id);
  };
  const step = (n: number) => select(POEM_LIST[(index + n + POEM_LIST.length) % POEM_LIST.length].id);
  const other = mode === 'explore' ? 'theater' : 'explore';
  const fullLabel = muted ? '看全诗' : '听全诗';
  return <section className={`play-screen play-${mode}`} aria-label={names[mode]} data-review={review ?? undefined}
    data-poem={poem.id} data-voice={muted ? 'off' : 'on'}>
    <header className="play-top" inert={paused}>
      <button className="play-circle" type="button" aria-label={showScroll ? '回到游戏' : '返回'}
        onClick={showScroll ? audio.stop : onBack}><ArrowLeft /></button>
      <nav aria-label="换一首诗">
        <button className="play-circle" type="button" aria-label="上一首" onClick={() => step(-1)}><ChevronLeft /></button>
        <button className="play-title" type="button" aria-label="看图选诗" onClick={() => {
          audio.stop(); setPicking(true); void audio.play(['pick_poem']);
        }}>
          <span>{poem.title}<small role="status">{usingBackup ? '备用朗读' : poem.dynastyAuthor}</small></span><LayoutGrid aria-hidden="true" />
        </button>
        <button className="play-circle" type="button" aria-label="下一首" onClick={() => step(1)}><ChevronRight /></button>
      </nav>
      <button className="play-circle play-hear-all" type="button" aria-label={review === 'playing' ? '停止全诗' : fullLabel}
        onClick={() => {
          if (review === 'playing') audio.stop();
          else { onReview?.(); void audio.whole(); }
        }}>{review === 'playing' ? <Square /> : <Play />}<span>{review === 'playing' ? '停止' : fullLabel}</span></button>
    </header>
    <div className="play-content" inert={paused || showScroll} hidden={showScroll}>{children}</div>
    {showScroll && <div className="play-review" inert={paused}>
      <div className="review-art" style={{ backgroundImage: `url("${coverUrl(poem.id)}")` }}>
        {active >= 0 ? <div className="review-verse" key={active}>
          <StickerArt stickerId={poem.rewardStickers[active]} size={105} />
          {mode === 'theater' && <span>{scenes[poem.id].stops[active][3]}</span>}
        </div> : <div className="review-heading"><strong>{poem.title}</strong><span>{poem.dynastyAuthor}</span></div>}
      </div>
      <div className="review-scroll">
        <div className="poem-verses">{verses.map((v, i) =>
          <span key={v.start} data-active={active === i} aria-current={active === i ? 'true' : undefined}>{v.text}</span>
        )}</div>
        <div className="review-choices">
          {review === 'finished' && onAgain ? <button className="play-solid" type="button" onClick={() => {
            audio.stop(); onAgain();
          }}><RotateCcw />{againLabel}</button> :
            <button className="play-solid" type="button" onClick={audio.stop}><ArrowLeft />接着玩</button>}
          {mode !== 'puzzle' && <button type="button" onClick={() => onPlay('puzzle', poem.id)}>拼诗挑战</button>}
          <button type="button" onClick={() => onPlay(other, poem.id)}><PlayArt name={other} />{names[other]}</button>
        </div>
      </div>
    </div>}
    {paused && <div className="play-paused"><button type="button" className="play-solid" onClick={() => audio.resume(onResume)}>
      <Play />{review === 'playing' ? muted ? '从头看全诗' : '从头听全诗' : '接着玩'}</button></div>}
    {picking && <PoemPicker current={poem.id} onSelect={select} onClose={() => { audio.stop(); setPicking(false); }} />}
  </section>;
}
