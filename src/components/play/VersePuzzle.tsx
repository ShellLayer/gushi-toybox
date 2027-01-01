import { useRef, useState } from 'react';
import { ArrowRight, Check, Ear, Lightbulb, RotateCcw, Square, Volume2 } from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { POEM_LIST } from '../../data/poems';
import { scenes } from '../../data/poetryPlay';
import { savePuzzle } from '../../storage/progressStore';
import type { PoemConfig, PuzzleLevel, PuzzleProgress } from '../../types';
import { coverUrl } from '../../utils/assetUrls';
import { StickerArt } from '../StickerArt';
import { PlayShell, type PlayProps } from './PlayShell';
import { usePlayAudio } from './usePlayAudio';
import './VersePuzzle.css';

const characters = (s: string) => Array.from(s).filter(c => /\p{Script=Han}/u.test(c));
function shuffle<T>(values: T[]) {
  const list = values.slice();
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[j], list[i]] = [list[i], list[j]];
  }
  return list;
}

// Keep punctuation in its original position. Identical tiles are interchangeable.
function makeTurn(poem: PoemConfig, index: number, level: PuzzleLevel) {
  const verses = poem.lines.flatMap(l => l.verses);
  const text = verses[index].text;
  const chars = characters(text);
  const choices = shuffle([...new Set(verses.flatMap(v => characters(v.text)))].filter(c => !chars.includes(c)));
  const gap = poem.id === 'jiangnan' && index >= 3 ? chars.length - 1 : Math.floor(Math.random() * chars.length);
  const missing = level === 'word' ? [gap] : chars.map((_, i) => i);
  const answer = missing.map(i => chars[i]);
  const tiles = shuffle([...answer, ...choices.slice(0, level === 'word' || new Set(chars).size === 1 ? 2 : 0)]);
  if (tiles.join('') === answer.join('')) tiles.push(tiles.shift()!);
  return { text, missing, tiles, answer };
}

export function VersePuzzle({ saved, ...props }: PlayProps & { saved?: PuzzleProgress }) {
  const { poem, onPlay } = props;
  const audio = usePlayAudio(poem);
  const verses = poem.lines.flatMap(l => l.verses);
  const all = verses.map((_, i) => i);
  const [run, setRun] = useState(() => ({
    order: all, cursor: saved?.next ?? 0, level: saved?.level ?? (poem.grade <= 2 ? 'word' : 'line') as PuzzleLevel,
    help: saved?.next ? saved.help : [], revision: 0,
  }));
  const { order, cursor, level, help } = run;
  const finished = cursor === order.length;
  const index = order[Math.min(cursor, order.length - 1)];
  const last = cursor === order.length - 1;
  const retry = order.length !== all.length;
  const [solved, setSolved] = useState(false);
  const nextPoem = POEM_LIST[(POEM_LIST.indexOf(poem) + 1) % POEM_LIST.length];

  function markHelp() {
    if (finished || solved || help.includes(index)) return;
    setRun(prev => ({ ...prev, help: Array.from(new Set([...prev.help, index])) }));
  }

  function solve() {
    setSolved(true);
    soundEngine.playPentatonicNote(index % 5);
    void audio.play([index]);
    if (!retry) void savePuzzle(poem.id, { level, next: cursor + 1, help }, last);
  }

  function next() {
    audio.stop();
    if (last) soundEngine.playCelebration();
    setSolved(false);
    setRun(prev => ({ ...prev, cursor: prev.cursor + 1 }));
  }

  function restart(list = all, difficulty = level) {
    audio.stop();
    setSolved(false);
    setRun({ order: list, cursor: 0, level: difficulty, help: [], revision: run.revision + 1 });
  }

  const listen = () => {
    if (audio.busy) { audio.stop(); return; }
    markHelp();
    void audio.play([index]);
  };
  const clue = scenes[poem.id].stops[index][2];
  return <PlayShell {...props} mode="puzzle" audio={audio} onReview={markHelp} onResume={() => {}}>
    <div className="puzzle" data-finished={finished}>
      <div className="puzzle-view" style={{ backgroundImage: `url("${coverUrl(poem.id)}")` }}>
        {!finished && <div className="puzzle-clue" key={index}>
          <StickerArt stickerId={poem.rewardStickers[index]} size={112} />
          <span>{solved ? verses[index].text : clue}</span>
        </div>}
      </div>
      {finished ? <section className="puzzle-result" aria-label="本轮结果">
        <h2>{help.length ? '全都拼好啦！' : '自己拼出来啦！'}</h2>
        <p role="status">共 {order.length} 句，独立拼出 {order.length - help.length} 句</p>
        <div>{order.map(i => <button type="button" key={i} disabled={audio.muted} data-help={help.includes(i)}
          onClick={() => void audio.play([i])}>
          {help.includes(i) ? <Lightbulb aria-label="借助提示或重试" /> : <Check aria-label="独立完成" />}
          {verses[i].text}{!audio.muted && <Volume2 />}</button>)}</div>
        <div className="puzzle-tools">
          <button type="button" onClick={() => restart()}><RotateCcw />再拼一遍</button>
          {help.length > 0 ? <button type="button" className="play-solid" onClick={() => restart(help)}>
            再练这 {help.length} 句<ArrowRight /></button>
            : level === 'word' ? <button className="play-solid" type="button" onClick={() => restart(all, 'line')}>挑战整句<ArrowRight /></button>
              : <button className="play-solid" type="button" onClick={() => onPlay('puzzle', nextPoem.id)}>下一首<ArrowRight /></button>}
        </div>
      </section> : <section className="puzzle-work">
        <div className="puzzle-heading"><h2>{retry ? '再练一练' : '拼诗挑战'}</h2>
          <span>第 {cursor + 1} / {order.length} 句</span>
        </div>
        <div className="puzzle-progress" aria-hidden="true">
          {order.map((i, n) => <i key={i} data-lit={n < cursor || (n === cursor && solved)} />)}
        </div>
        <div className="puzzle-level" role="group" aria-label="拼诗难度">
          {(['word', 'line'] as const).map(value => <button key={value} type="button" aria-pressed={level === value}
            disabled={solved} onClick={() => { if (level !== value) { audio.stop(); setRun({ ...run, level: value }); } }}>
            {value === 'word' ? '补一个字' : '拼一整句'}</button>)}
        </div>
        <Turn key={run.revision + '/' + cursor + level} poem={poem} index={index} level={level}
          solved={solved} onHelp={markHelp} onSolve={solve}>
        <div className="puzzle-tools">
          {!audio.muted && <button type="button" onClick={listen}>{audio.busy ? <><Square />停止</> : <><Ear />听这句</>}</button>}
          {solved && <button type="button" className="play-solid" onClick={next}>{last ? '看成果' : '下一句'}<ArrowRight /></button>}
        </div>
        </Turn>
      </section>}
    </div>
  </PlayShell>;
}

function Turn({ poem, index, level, solved, onHelp, onSolve, children }: {
  poem: PoemConfig; index: number; level: PuzzleLevel; solved: boolean; onHelp: () => void; onSolve: () => void; children: React.ReactNode;
}) {
  const [{ text, missing, tiles, answer }] = useState(() => makeTurn(poem, index, level));
  const [used, setUsed] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number | null>(null);
  const [hint, setHint] = useState(false);
  const done = useRef(false);
  const current = answer[used.length];
  function choose(tile: number) {
    if (done.current || used.includes(tile)) return;
    if (tiles[tile] !== current) {
      onHelp();
      setHint(wrong !== null || hint);
      setWrong(tile);
      return;
    }
    setWrong(null);
    setHint(false);
    setUsed([...used, tile]);
    if (used.length + 1 === answer.length) {
      done.current = true;
      onSolve();
    } else soundEngine.playSoftTap();
  }
  let position = -1;
  return <>
    <div className="puzzle-line" data-solved={solved}>
      {Array.from(text).map((char, i) => {
        if (!characters(char).length) return <small key={i}>{char}</small>;
        const n = missing.indexOf(++position);
        return <span key={i} data-gap={n >= 0} data-now={n === used.length}>
          {n < used.length ? char : <span aria-label="空格"> </span>}</span>;
      })}
    </div>
    <p className="puzzle-instruction" role="status">{solved ? '拼对啦，读一遍吧！' : hint ? '试试亮起来的字'
      : wrong !== null ? '这里还差一点，再选一个字吧' : level === 'word' ? '哪个字藏起来了？' : '按顺序点字，拼出这一句'}</p>
    <div className="puzzle-tiles" data-many={tiles.length > 5}>
      {tiles.map((char, i) => <button type="button" key={i} disabled={used.includes(i) || solved}
        data-used={used.includes(i)} data-wrong={wrong === i} data-hint={hint && !used.includes(i) && char === current}
        onClick={() => choose(i)}>{char}</button>)}
    </div>
    <div className="puzzle-footer">
    {children}
    {!solved && <button className="puzzle-hint" type="button" onClick={() => { onHelp(); setHint(true); }}>
      <Lightbulb />提示</button>}
    </div>
  </>;
}
