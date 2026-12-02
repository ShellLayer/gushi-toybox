import { useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Ear, ExternalLink, Eye, Headphones, Leaf, List, Pause, Play, Search } from 'lucide-react';
import { LIBRARY, auxiliaryClip, readingLines, recording } from '../data/library';
import { BOOK_GRADES, ENTRY_KINDS, entryKey, type BookGrade, type LibraryEntry } from '../data/libraryTypes';
import { GRADES, type PoemId } from '../types';
import { voiceManager } from '../audio/voiceManager';
import { readingFailureMessage, type ReadingFailure } from '../audio/textbookPlayer';
import { POEMS } from '../data/poems';
import { artworkUrl } from '../utils/assetUrls';
import { deleteParentVoice, getParentVoice, saveParentVoice } from '../storage/parentVoiceDb';
import './RecitationLibrary.css';

type Props = {
  grade: BookGrade;
  onGrade: (grade: BookGrade) => void;
  onHome: () => void;
  onGame: (id: PoemId) => void;
  practised: string[];
  onPractise: (id: string) => void;
};

export function RecitationLibrary({ grade, onGrade, onHome, onGame, practised, onPractise }: Props) {
  const params = new URLSearchParams(window.location.search);
  const [term, setTerm] = useState<LibraryEntry['term']>(params.get('term') === '下' ? '下' : '上');
  const [kind, setKind] = useState<'全部' | LibraryEntry['kind']>('全部');
  const [query, setQuery] = useState('');
  const [key, setKey] = useState<string | null>(() => params.get('entry'));
  const [openDetail, setOpenDetail] = useState(() => params.has('entry'));
  const valid = LIBRARY.filter(item => item.grade === grade && item.term === term);
  const list = valid.filter(item => (kind === '全部' || item.kind === kind)
    && (item.title + item.location + (item.scope ?? '')).includes(query.trim()));
  const index = list.findIndex(item => entryKey(item) === key);
  const selected = list[index < 0 ? 0 : index];
  const detailRef = useRef<HTMLElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const firstAudio = list.find(item => recording(item).type === 'official') ?? list.find(item => readingLines(item).length) ?? list[0];

  function updateUrl(newTerm: LibraryEntry['term'], id: string | null) {
    const url = new URL(window.location.href);
    url.searchParams.set('term', newTerm);
    if (id) url.searchParams.set('entry', id);
    else url.searchParams.delete('entry');
    window.history.replaceState(window.history.state, '', url);
  }
  function reset(newTerm: LibraryEntry['term']) {
    voiceManager.stopSpeech();
    setOpenDetail(false);
    setKey(null);
    updateUrl(newTerm, null);
  }
  function select(item: LibraryEntry) {
    const id = entryKey(item);
    setKey(id);
    setOpenDetail(true);
    updateUrl(item.term, id);
    requestAnimationFrame(() => { detailRef.current?.scrollTo(0, 0); detailRef.current?.focus({ preventScroll: true }); });
  }

  return <main className="rec-library" data-detail={openDetail}>
    <header className="rec-header">
      <button type="button" onClick={onHome}><ArrowLeft size={17} />回首页</button>
      <h1><BookOpen size={24} />课本诵读</h1>
      <span>{BOOK_GRADES[grade]}{term}册</span>
    </header>
    <div className="rec-columns">
      <section className="rec-index" aria-label="诵读目录">
        <div className="rec-controls">
          <label>年级<select aria-label="年级" value={grade} onChange={event => { onGrade(Number(event.target.value) as BookGrade); setQuery(''); setKind('全部'); reset(term); }}>
            {GRADES.map(g => <option key={g} value={g}>{BOOK_GRADES[g]}</option>)}
          </select></label>
          <div className="rec-terms" role="group" aria-label="选择分册">{(['上', '下'] as const).map(t => <button type="button" key={t} aria-pressed={t === term}
            onClick={() => { setTerm(t); setQuery(''); setKind('全部'); reset(t); }}>{t}册</button>)}</div>
          <label className="rec-search"><Search size={16}/><input aria-label="在本册找篇目" placeholder="在本册找篇目" value={query}
            onChange={event => { setQuery(event.target.value); reset(term); }} /></label>
        </div>
        <div className="rec-kinds" role="group" aria-label="按内容筛选">{(['全部', ...ENTRY_KINDS] as const).map(k =>
          <button type="button" key={k} aria-pressed={kind === k} onClick={() => { setKind(k); reset(term); }}>{k}</button>)}</div>
        {firstAudio && <button type="button" className="rec-start" onClick={() => {
          flushSync(() => select(firstAudio));
          playRef.current?.click();
        }}><Headphones size={18}/>从这里开始听</button>}
        <div className="rec-list" aria-label="本册篇目">
          {list.map(item => <button type="button" key={entryKey(item)} aria-current={item === selected ? 'true' : undefined}
            onClick={() => select(item)}><span><strong>{item.title}</strong><small>{item.location}</small></span>
            {practised.includes(entryKey(item)) ? <Check size={17} aria-label="已练习" /> : <ChevronRight size={16}/>}</button>)}
          {list.length === 0 && <p>本册没有匹配的篇目。可以换个词或选“全部”。</p>}
        </div>
      </section>
      <section className="rec-detail" ref={detailRef} tabIndex={-1} aria-label="诵读练习">
        {selected && <StudyCard key={entryKey(selected)} item={selected} playRef={playRef} practised={practised.includes(entryKey(selected))}
          onPractise={() => onPractise(entryKey(selected))} onGame={onGame} onList={() => reset(term)}
          onNext={list.indexOf(selected) + 1 < list.length ? () => select(list[list.indexOf(selected) + 1]) : undefined}/>}
      </section>
    </div>
  </main>;
}

type CardProps = {
  playRef: RefObject<HTMLButtonElement | null>;
  item: LibraryEntry; practised: boolean; onPractise: () => void; onList: () => void;
  onGame: (id: PoemId) => void; onNext?: () => void;
};

function StudyCard({ item, playRef, practised, onPractise, onList, onGame, onNext }: CardProps) {
  const [playing, setPlaying] = useState(false);
  const [failure, setFailure] = useState<ReadingFailure | null>(null);
  const [loading, setLoading] = useState<'initial' | 'retry' | null>(null);
  const [revealed, setRevealed] = useState<number | null>(null);
  const [ownAudio, setOwnAudio] = useState('');
  const [fileMessage, setFileMessage] = useState('');
  const [audioRevision, setAudioRevision] = useState(0);
  const [useAuxiliary, setUseAuxiliary] = useState(false);
  const fileKey = `reading/${entryKey(item)}` as const;
  const resume = useRef<number | null>(null);
  const position = useRef<number | null>(null);
  const request = useRef(0);
  const lines = readingLines(item);
  const primary = recording(item);
  const clip = ownAudio ? { url: ownAudio, start: 0, end: Infinity, type: 'own' as const }
    : useAuxiliary ? auxiliaryClip(item) : primary;
  const game = item.gameId && POEMS[item.gameId];
  const page = game?.readingUrl ?? item.audioPage;
  const listenLabel = { own: '听本机配音', official: '听示范朗读', practice: '听辅助朗读', guide: '听跟读提示' }[clip.type];

  useEffect(() => () => { ++request.current; voiceManager.stopSpeech(); }, []);
  useEffect(() => {
    let active = true;
    let url = '';
    void getParentVoice(fileKey).then(blob => {
      if (!active) return;
      if (blob) url = URL.createObjectURL(blob);
      setOwnAudio(url);
    });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [fileKey, audioRevision]);
  async function changeAudio(file?: File) {
    ++request.current;
    voiceManager.stopSpeech();
    setPlaying(false);
    setFailure(null);
    setLoading(null);
    resume.current = null;
    position.current = null;
    try {
      if (file) await saveParentVoice(fileKey, file);
      else await deleteParentVoice(fileKey);
      setFileMessage(file ? '已在这台设备保存，可以点“听本机配音”。' : '已移除本机配音。');
      setAudioRevision(previous => previous + 1);
    } catch {
      setFileMessage('这台设备暂时无法保存配音，请检查浏览器存储空间。');
    }
  }
  async function listen(track = clip) {
    const ticket = ++request.current;
    if (playing) {
      resume.current = position.current ?? resume.current ?? track.start;
      voiceManager.stopSpeech();
      setPlaying(false);
      setLoading(null);
      return;
    }
    setFailure(null);
    setPlaying(true);
    setLoading('initial');
    const result = await voiceManager.listenToTextbook({ ...track, start: resume.current ?? track.start }, (now) => {
      position.current = now;
      setLoading(null);
    }, () => setLoading('retry'));
    if (ticket !== request.current) return;
    setPlaying(false);
    setLoading(null);
    resume.current = null;
    position.current = null;
    setFailure(result.status === 'failed' ? result : null);
  }
  return <>
    <button type="button" className="rec-list-back" onClick={onList}><List size={17}/>返回本册目录</button>
    <div className="rec-art" style={{backgroundImage: 'url("' + artworkUrl(game ? game.id : 'home') + '")'}} aria-hidden="true"/>
    <p className="rec-location">{item.kind} · {item.location}</p>
    <h2>{item.title}</h2>
    {item.scope && <p className="rec-scope">{item.scope}</p>}
    <div className="rec-actions">
      <button type="button" ref={playRef} className="rec-play" onClick={() => void listen()}>
        {playing ? <Pause size={18}/> : <Headphones size={18}/>}{playing ? '暂停朗读' : resume.current !== null ? '继续听' : listenLabel}</button>
      {lines.length > 0 && <button type="button" aria-pressed={revealed !== null} onClick={() => setRevealed(revealed === null ? 0 : null)}>
        <Eye size={17}/>{revealed === null ? '遮住文字背一背' : '看全文'}</button>}
    </div>
    {loading && <p className="rec-source-type" role="status">{loading === 'retry' ? '正在重新连接真人录音…' : '正在加载录音…'}</p>}
    {failure && <p className="rec-error" role="status">{readingFailureMessage(failure)}。{page ? '也可以打开原录音页。' : ''}</p>}
    {clip.type === 'official' && failure && <button type="button" onClick={() => {
      setUseAuxiliary(true);
      void listen(auxiliaryClip(item));
    }}><Headphones size={17}/>{lines.length ? '听备用朗读' : '听跟读提示'}</button>}
    {useAuxiliary && <button type="button" onClick={() => {
      voiceManager.stopSpeech();
      setUseAuxiliary(false);
      setPlaying(false);
      setLoading(null);
      resume.current = null;
      position.current = null;
      setFailure(null);
    }}>返回真人录音</button>}
    {clip.type === 'practice' && <small className="rec-source-type">普通话合成辅助朗读</small>}
    {clip.type === 'guide' && <small className="rec-source-type">这段提示说明读哪一段。可对照教材原文跟家人读，或选用本机教材配音。</small>}
    {lines.length > 0 ? <div className="rec-lines" aria-label="诵读正文">
      {revealed === 0 && <p className="rec-clue"><Ear size={20}/>试着背出第一句。</p>}
      {lines.slice(0, revealed ?? lines.length).map((line, i) => <p key={i}>{line}</p>)}
      {revealed !== null && revealed < lines.length && <button type="button" onClick={() => setRevealed(revealed + 1)}><Eye size={16}/>揭晓第 {revealed + 1} 句</button>}
    </div> : <div className="rec-book-prompt"><BookOpen size={22}/><a href={item.source} target="_blank" rel="noreferrer">对照课本，读一读指定篇段 <ExternalLink size={14}/></a></div>}
    <div className="rec-actions rec-practice">
      <button type="button" aria-pressed={practised} onClick={onPractise}>{practised ? <Check size={17}/> : <Leaf size={17}/>}{practised ? '已练习' : '记为已练习'}</button>
      {onNext && <button type="button" onClick={onNext}>下一篇<ArrowRight size={16}/></button>}
      {item.gameId && <button type="button" onClick={() => onGame(item.gameId!)}><Play size={16}/>玩互动诗画</button>}
    </div>
    <footer className="rec-sources"><a href={item.source} target="_blank" rel="noreferrer">查阅教材<ExternalLink size={13}/></a>
      {page && <a href={page} target="_blank" rel="noreferrer" onClick={() => voiceManager.stopSpeech()}>
        {primary.type === 'official' ? '原录音页' : '参考音频'}<ExternalLink size={13}/></a>}
      {game && <span>朗读 · {game.reader}</span>}</footer>
    <details className="rec-own"><summary>使用自家的教材配音</summary>
      <label>选择这篇的音频文件，保存在本机
        <input type="file" accept="audio/*,.m4a,.mp3" onChange={event => {
          const file = event.target.files?.[0];
          if (file) void changeAudio(file);
          event.target.value = '';
        }}/></label>
      {ownAudio && <button type="button" onClick={() => void changeAudio()}>移除本机配音</button>}
      {fileMessage && <p role="status">{fileMessage}</p>}
    </details>
  </>;
}
