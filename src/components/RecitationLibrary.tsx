import { ReadingSpeed } from './ReadingSpeed';
import { classroomMuted, requestClassroomSound } from '../classroom';
import { verseInRecording } from '../audio/poemTiming';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Ear, ExternalLink, Eye, Headphones, Leaf, List, Pause, Play, RotateCcw, Search, Volume2 } from 'lucide-react';
import { LIBRARY, auxiliaryClip, readingLines, recording } from '../data/library';
import { BOOK_GRADES, ENTRY_KINDS, entryKey, type BookGrade, type LibraryEntry } from '../data/libraryTypes';
import { GRADES, type PoemId, type ReadingClip } from '../types';
import { navigate } from '../navigation';
import { voiceManager } from '../audio/voiceManager';
import { soundEngine } from '../audio/soundEngine';
import { decodeRecording } from '../audio/localRecording';
import { startMicSession, type MicSession } from '../audio/micController';
import { readingFailureMessage, type ReadingFailure } from '../audio/textbookPlayer';
import { POEMS } from '../data/poems';
import voiceCues from '../data/voiceCues.json';
import { artworkUrl, coverUrl } from '../utils/assetUrls';
import { deleteParentVoice, saveParentVoice, saveReadingRange, type ReadingRange } from '../storage/parentVoiceDb';
import { useDeviceRecordings, type DeviceRecording, type ReadingKey } from '../storage/useDeviceRecording';
import './RecitationLibrary.css';

type Props = {
  grade: BookGrade;
  onHome: () => void;
  onGame: (id: PoemId) => void;
  practised: string[];
  onPractise: (id: string, marked: boolean) => void;
};

const fileKeyFor = (item: LibraryEntry): ReadingKey => `reading/${entryKey(item)}`;
const passageKeyFor = (item: LibraryEntry): ReadingKey => `${fileKeyFor(item)}/passage`;

const searchable = (text: string) => text.replace(/[\s，。！？、；：“”《》（）()·,.?!]+/gu, '');

export function RecitationLibrary({ grade, onHome, onGame, practised, onPractise }: Props) {
  const params = new URLSearchParams(window.location.search);
  const term = params.get('term') === '下' ? '下' : '上';
  const last = history.state?.libraryFilters;
  const [kind, setKind] = useState<'全部' | LibraryEntry['kind']>(last?.kind ?? '全部');
  const [query, setQuery] = useState<string>(last?.query ?? '');
  const [allBooks, setAllBooks] = useState<boolean>(last?.allBooks ?? false);
  const [filter, setFilter] = useState<'进度不限' | '未练习' | '已练习'>(last?.filter ?? '进度不限');
  const [rate, setRate] = useState(1);
  const key = params.get('entry');
  useEffect(() => {
    history.replaceState({ ...history.state, libraryFilters: { query, kind, allBooks, filter } }, '');
  }, [query, kind, allBooks, filter, key]);
  const [lastEntry, setLastEntry] = useState(key);
  const [shelfPlaying, setShelfPlaying] = useState(false);
  const valid = LIBRARY.filter(item => item.grade === grade && item.term === term);
  const search = searchable(query);
  const pool = allBooks ? LIBRARY : valid;
  const practiceCount = pool.filter(item => practised.includes(entryKey(item))).length;
  const list = pool.filter(item => (kind === '全部' || item.kind === kind)
    && (filter === '进度不限' || practised.includes(entryKey(item)) === (filter === '已练习'))
    && (!search || [item.title, item.location, item.gameId ? POEMS[item.gameId].dynastyAuthor : '', item.scope ?? '', readingLines(item).join('')]
      .some(field => searchable(field).includes(search))));
  const requested = valid.find(item => entryKey(item) === key);
  const openDetail = !!requested;
  const selected = requested ?? list.find(item => entryKey(item) === lastEntry) ?? list[0];
  const selectedIndex = list.indexOf(selected);
  const detailRef = useRef<HTMLElement>(null);
  const indexRef = useRef<HTMLDivElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const firstAudio = list.find(item => recording(item).type === 'official') ?? list.find(item => item.audioSrc || readingLines(item).length) ?? list[0];
  const [audioRevision, setAudioRevision] = useState(0);
  // A shelf tap can select a passage and start the correct recording within one iOS user gesture.
  const shelfKeys = (allBooks ? [selected, firstAudio].filter(Boolean) : valid).filter(item => item.passage).flatMap(item => [fileKeyFor(item), passageKeyFor(item)]);
  if (firstAudio) shelfKeys.push(fileKeyFor(firstAudio));
  const shelfFiles = useDeviceRecordings(shelfKeys, audioRevision);
  const otherFiles = useDeviceRecordings(selected && !shelfKeys.includes(fileKeyFor(selected)) ? [fileKeyFor(selected)] : [], audioRevision);
  const selectedDevice = selected && (shelfFiles?.get(fileKeyFor(selected)) ?? otherFiles?.get(fileKeyFor(selected)));
  const pendingPlay = useRef<string | null>(null);
  useEffect(() => {
    if (classroomMuted || pendingPlay.current !== key) pendingPlay.current = null;
    if (pendingPlay.current && playRef.current && !playRef.current.disabled) {
      pendingPlay.current = null;
      playRef.current.click();
    }
  }, [key, shelfFiles, selectedDevice, classroomMuted]);
  useEffect(() => {
    indexRef.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [selected, openDetail]);
  function reset(newTerm: LibraryEntry['term'], newGrade = grade) {
    pendingPlay.current = null;
    setLastEntry(null);
    voiceManager.stopSpeech();
    indexRef.current?.scrollTo(0, 0);
    detailRef.current?.scrollTo(0, 0);
    navigate({ grade: String(newGrade), term: newTerm, entry: null }, 'replace');
  }
  function select(item: LibraryEntry) {
    pendingPlay.current = null;
    const id = entryKey(item);
    setLastEntry(id);
    navigate({ grade: String(item.grade), term: item.term, entry: id }, openDetail ? 'replace' : 'push');
    requestAnimationFrame(() => { detailRef.current?.scrollTo(0, 0); detailRef.current?.focus({ preventScroll: true }); });
  }
  function selectAndPlay(item: LibraryEntry) {
    soundEngine.unlockAudio();
    if (item === selected && shelfPlaying) {
      playRef.current?.click();
      return;
    }
    flushSync(() => select(item));
    if (playRef.current && !playRef.current.disabled) playRef.current.click();
    else pendingPlay.current = entryKey(item);
  }

  return <main className="rec-library" data-detail={openDetail}>
    <header className="rec-header">
      <button type="button" onClick={onHome}><ArrowLeft size={17} />回首页</button>
      <h1><BookOpen size={24} />课本诵读</h1>
      <span>{allBooks ? '全部八册' : BOOK_GRADES[grade] + term + '册'}<small>已练 {practiceCount} / {pool.length}</small></span>
    </header>
    <div className="rec-columns">
      <section className="rec-index" aria-label="诵读目录">
        <div className="rec-controls">
          <label>年级<select aria-label="年级" value={grade} onChange={event => { setQuery(''); setKind('全部'); setAllBooks(false); setFilter('进度不限'); reset(term, Number(event.target.value) as BookGrade); }}>
            {GRADES.map(g => <option key={g} value={g}>{BOOK_GRADES[g]}</option>)}
          </select></label>
          <div className="rec-terms" role="group" aria-label="选择分册">{(['上', '下'] as const).map(t => <button type="button" key={t} aria-pressed={!allBooks && t === term}
            onClick={() => { setQuery(''); setKind('全部'); setAllBooks(false); setFilter('进度不限'); reset(t); }}>{t}册</button>)}</div>
          <button className="rec-every" type="button" aria-pressed={allBooks}
            onClick={() => { setAllBooks(!allBooks); reset(term); }}>全部八册</button>
          <label className="rec-search"><Search size={16}/><input type="search" aria-label={allBooks ? '在全部八册找篇目' : '在本册找篇目'} placeholder="搜篇名、诗句或作者" value={query}
            onChange={event => { setQuery(event.target.value); reset(term); }} /></label>
        </div>
        <div className="rec-kinds" role="group" aria-label="按内容筛选">{(['全部', ...ENTRY_KINDS] as const).map(k =>
          <button type="button" key={k} aria-pressed={kind === k} onClick={() => { setKind(k); reset(term); }}>{k}</button>)}</div>
        <div className="rec-filters">
          <select aria-label="按练习进度筛选" value={filter} onChange={e => { setFilter(e.target.value as typeof filter); reset(term); }}>
            <option>进度不限</option><option>未练习</option><option>已练习</option>
          </select>
          <span role="status">{list.length} 篇</span>
        {classroomMuted && <button type="button" className="rec-start" onClick={requestClassroomSound}><Volume2 size={18} />开启声音</button>}
        {!classroomMuted && firstAudio && <button type="button" className="rec-start" disabled={!shelfFiles} onClick={() => selectAndPlay(firstAudio)}>
          <Headphones size={18}/>从这里开始听</button>}
        </div>
        <div className="rec-list" aria-label={allBooks ? '全部篇目' : '本册篇目'} ref={indexRef}>
          {list.map(item => {
            const playing = item === selected && shelfPlaying;
            return <div className="rec-row" key={entryKey(item)}>
            <button type="button" className="rec-title" aria-current={item === selected ? 'true' : undefined}
              onClick={() => !classroomMuted && item.passage?.ranges?.length ? selectAndPlay(item) : select(item)}>
              {item.gameId && <img src={coverUrl(item.gameId)} alt="" loading="lazy" />}
              <span><strong>{item.title}</strong><small>{allBooks && BOOK_GRADES[item.grade] + item.term + '册 · '}{item.location}</small></span>
              {practised.includes(entryKey(item)) ? <Check size={17} aria-label="已练习" /> : <ChevronRight size={16}/>}
            </button>
            {!classroomMuted && <button type="button" className="rec-listen" onClick={() => selectAndPlay(item)} data-playing={playing || undefined}
              aria-label={`${playing ? '暂停' : '听'}《${item.title}》${item.passage ? '要背的段落' : recording(item).type === 'guide' ? '跟读提示' : ''}`}>
              {playing ? <Pause size={18} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
            </button>}
          </div>;
          })}
          {list.length === 0 && <div className="rec-empty"><p>没有找到匹配的篇目。</p>
            {!allBooks && <button type="button" onClick={() => { setAllBooks(true); reset(term); }}>在全部八册找</button>}
            <button type="button" onClick={() => { setQuery(''); setKind('全部'); setFilter('进度不限'); reset(term); }}>清除筛选</button></div>}
        </div>
      </section>
      <section className="rec-detail" ref={detailRef} tabIndex={-1} aria-label="诵读练习">
        {selected && <StudyCard key={entryKey(selected) + (openDetail ? '/entry' : '/preview')} item={selected}
          playRef={playRef} onShelfPlaying={setShelfPlaying} rate={rate} setRate={setRate} practised={practised.includes(entryKey(selected))}
          device={selectedDevice} localPassage={shelfFiles?.get(passageKeyFor(selected))} onAudioChange={() => setAudioRevision(n => n + 1)}
          onPractise={() => onPractise(entryKey(selected), !practised.includes(entryKey(selected)))} onGame={onGame}
          onList={() => navigate({ entry: null }, 'up')}
          onPrevious={selectedIndex > 0 ? () => select(list[selectedIndex - 1]) : undefined}
          onNext={selectedIndex >= 0 && selectedIndex + 1 < list.length ? () => select(list[selectedIndex + 1]) : undefined}/>}
      </section>
    </div>
  </main>;
}

type CardProps = {
  rate: number; setRate: (value: number) => void;
  playRef: RefObject<HTMLButtonElement | null>;
  onShelfPlaying: (playing: boolean) => void;
  device?: DeviceRecording; localPassage?: DeviceRecording; onAudioChange: () => void;
  item: LibraryEntry; practised: boolean; onPractise: () => void; onList: () => void;
  onGame: (id: PoemId) => void; onPrevious?: () => void; onNext?: () => void;
};

type ListenMode = 'full' | 'passage' | number;
type ListeningTrack = ReadingClip & { backup?: ReadingClip };

function StudyCard({ item, rate, setRate, playRef, onShelfPlaying, practised, onPractise, onList, onGame, onPrevious, onNext, device, localPassage, onAudioChange }: CardProps) {
  const [playing, setPlaying] = useState<ListenMode | null>(null);
  const [failure, setFailure] = useState<ReadingFailure | null>(null);
  const [loading, setLoading] = useState<'initial' | 'retry' | null>(null);
  const [backupNotice, setBackupNotice] = useState('');
  const [activeVerse, setActiveVerse] = useState(-1);
  const [revealed, setRevealed] = useState<number | null>(null);
  const [fileMessage, setFileMessage] = useState('');
  const [useAuxiliary, setUseAuxiliary] = useState(() =>
    (!navigator.onLine || !!item.preferPractice) && !item.passage && ['official', 'supplement'].includes(recording(item).type));
  const fileKey = `reading/${entryKey(item)}` as const;
  const passageKey = `${fileKey}/passage` as const;
  const options = useRef<HTMLDetailsElement>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [recordingVersion, setRecordingVersion] = useState(0);
  const repeatPassage = useRef(false);
  const pausePreview = useRef<() => void>(() => {});
  const position = useRef<{ mode: ListenMode; index: number; time: number; backup: boolean } | null>(null);
  const request = useRef(0);
  const currentRate = useRef(rate);
  useEffect(() => { currentRate.current = rate; }, [rate]);
  const lines = readingLines(item);
  const primary = recording(item);
  const ownAudio = device?.url;
  const clip = ownAudio ? { url: ownAudio, start: 0, end: Infinity, localFile: device.blob, type: 'own' as const }
    : useAuxiliary ? auxiliaryClip(item) : primary;
  const passage: ListeningTrack[] = localPassage?.url ? [{ url: localPassage.url, localFile: localPassage.blob, start: 0, end: Infinity }]
    : device?.url && device.range ? [{ url: device.url, localFile: device.blob, ...device.range }]
    : (item.passage?.ranges ?? []).map(({ url, start, end, backup }) => ({ url: url ?? primary.url, start, end,
      backup: backup && { url: primary.url, ...backup } }));
  const game = item.gameId && POEMS[item.gameId];
  const verses = game?.lines.flatMap(line => line.verses);
  const cues = game && useAuxiliary ? voiceCues[game.fullVoiceKey as keyof typeof voiceCues] : undefined;
  const textRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    onShelfPlaying(playing === (item.passage ? 'passage' : 'full'));
    return () => onShelfPlaying(false);
  }, [item, onShelfPlaying, playing]);
  useEffect(() => {
    if (playing === 'full' && activeVerse >= 0 && revealed === null) {
      textRef.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
    }
  }, [playing, activeVerse, revealed]);
  const page = game?.readingUrl ?? item.audioPage;
  const listenLabel = { own: '听本机配音', official: item.passage ? '听整课示范' : '听示范朗读', supplement: '听整课范读', practice: '听辅助朗读', guide: '听跟读提示' }[clip.type];

  useEffect(() => {
    const pause = () => {
      if (!document.hidden) return;
      ++request.current;
      pausePreview.current();
      voiceManager.stopSpeech();
      setPlaying(null);
      setLoading(null);
    };
    document.addEventListener('visibilitychange', pause);
    return () => {
      document.removeEventListener('visibilitychange', pause);
      ++request.current;
      voiceManager.stopSpeech();
    };
  }, []);
  useEffect(() => {
    if (classroomMuted) {
      repeatPassage.current = false;
      setOptionsOpen(false);
      stop();
    }
  }, [classroomMuted]);

  function stop() {
    ++request.current;
    voiceManager.stopSpeech();
    setPlaying(null);
    setFailure(null);
    setBackupNotice('');
    setLoading(null);
    position.current = null;
    setActiveVerse(-1);
  }
  async function changeAudio(key: typeof fileKey | typeof passageKey, file?: Blob) {
    stop();
    setRecordingVersion(version => version + 1);
    pausePreview.current();
    try {
      if (file) await saveParentVoice(key, file);
      else await deleteParentVoice(key);
      setFileMessage(file ? '已将录音保存在本机。' : '已移除这段录音。');
      onAudioChange();
    } catch {
      setFileMessage('这台设备暂时无法保存配音，请检查浏览器存储空间。');
    }
  }
  async function listen(mode: ListenMode, tracks: ListeningTrack[], fresh = false) {
    pausePreview.current();
    if (!tracks.length) {
      stop();
      if (options.current) {
        options.current.open = true;
        options.current.scrollIntoView({ block: 'nearest' });
        options.current.querySelector<HTMLInputElement>('[data-passage]')?.focus({ preventScroll: true });
      }
      return;
    }
    setRecordingVersion(version => version + 1);
    const ticket = ++request.current;
    if (!fresh && playing === mode) {
      voiceManager.stopSpeech();
      setPlaying(null);
      setLoading(null);
      return;
    }
    const previous = position.current?.mode === mode ? position.current : null;
    if (typeof mode === 'number') setActiveVerse(mode);
    else if (!previous) setActiveVerse(-1);
    if (!previous) setBackupNotice('');
    setFailure(null);
    setPlaying(mode);
    setLoading('initial');
    let index = previous?.index ?? 0;
    let resumeTime = previous?.time;
    let useBackup = previous?.backup ?? false;
    while (index < tracks.length) {
      const original = tracks[index];
      const track = (useBackup && original.backup) || original;
      const start = resumeTime ?? track.start;
      resumeTime = undefined;
      position.current = { mode, index, time: start, backup: useBackup };
      const result = await voiceManager.listenToTextbook({ ...track, start, rate: ownAudio || localPassage?.url ? 1 : currentRate.current }, (now, duration) => {
        if (ticket !== request.current) return;
        position.current = { mode, index, time: now, backup: useBackup };
        if (mode === 'full' && game) {
          const source = track.localFile ? 'own' : track.url === game.readingAudio ? 'official' : 'bundled';
          setActiveVerse(verseInRecording(game.fullVoiceKey, source, now, duration));
        }
        setLoading(null);
      }, () => { if (ticket === request.current) setLoading('retry'); });
      if (ticket !== request.current) return;
      if (result.status === 'failed' && original.backup && !useBackup && result.reason !== 'blocked' && result.reason !== 'offline') {
        useBackup = true;
        setBackupNotice(`人教社音源加载失败，改从本段开头听${item.readingProvider}范读。`);
        continue;
      }
      if (result.status !== 'ended') {
        if (result.status === 'failed') setFailure(result);
        break;
      }
      index++;
      useBackup = false;
      if (index === tracks.length && mode === 'passage' && repeatPassage.current) index = 0;
    }
    setPlaying(null);
    setLoading(null);
    position.current = null;
    setActiveVerse(-1);
  }
  return <>
    <button type="button" className="rec-list-back" onClick={onList}><List size={17}/>返回目录</button>
    <div className="rec-art" style={{ backgroundImage: `url("${game ? coverUrl(game.id) : artworkUrl('home')}")` }} aria-hidden="true"/>
    <p className="rec-location">{BOOK_GRADES[item.grade]}{item.term}册 · {item.kind} · {item.location}</p>
    <h2 data-heading={!!game && playing === 'full' && activeVerse === -1}>{item.title}</h2>
    {game && <small className="rec-author">{game.dynastyAuthor}</small>}
    {item.scope && revealed === null && <p className="rec-scope">{item.scope}</p>}
    {item.editionNote && revealed === null && <p className="rec-source-type">{item.editionNote}</p>}
    <div className="rec-actions rec-playback">
      {classroomMuted ? <button type="button" onClick={requestClassroomSound}><Volume2 size={18} />开启声音</button> : <>
      {item.passage && <button type="button" className="rec-play" ref={playRef} disabled={!device || !localPassage} onClick={() => void listen('passage', passage)}>
        {playing === 'passage' ? <Pause size={17}/> : <Ear size={17}/>}{playing === 'passage' ? '暂停段落' : position.current?.mode === 'passage' ? '继续听段落' : '只听要背的段落'}</button>}
      <button type="button" ref={item.passage ? undefined : playRef} className={item.passage ? undefined : 'rec-play'} disabled={!device} onClick={() => void listen('full', [clip])}>
        {playing === 'full' ? <Pause size={18}/> : <Headphones size={18}/>}{playing === 'full' ? '暂停朗读' : position.current?.mode === 'full' ? '继续听' : listenLabel}</button></>}
      {lines.length > 0 && <button type="button" aria-pressed={revealed !== null} onClick={() => {
        if (typeof position.current?.mode === 'number') stop();
        setRevealed(revealed === null ? 0 : null);
      }}>
        <Eye size={17}/>{revealed === null ? '遮住文字背一背' : '看全文'}</button>}
    </div>
    {!classroomMuted && <div className="rec-options">
      {!ownAudio && !localPassage?.url && <ReadingSpeed rate={rate} setRate={setRate} />}
      {(clip.type === 'official' || clip.type === 'supplement') && <button type="button" onClick={() => {
        stop();
        setUseAuxiliary(true);
        void listen('full', [auxiliaryClip(item)], true);
      }}>{lines.length ? '听备用朗读' : '听跟读提示'}</button>}
      {useAuxiliary && !ownAudio && <button type="button" onClick={() => { stop(); setUseAuxiliary(false); }}>
        {item.preferPractice ? '切换到示范录音' : '返回示范录音'}
      </button>}
    </div>}
    {item.passage && <p className="rec-source-type">{item.passage.label} · {localPassage?.url || device?.range
      ? '本机段落录音' : item.passage.credit ?? (item.readingProvider ? `人教版同步范读 · ${item.readingProvider}` : passage.length ? '教材示范录音' : '请在下方录下这几段、导入配音，或从本机整课录音选段。')}
      {!classroomMuted && passage.length > 0 && <label className="rec-loop"><input type="checkbox" onChange={e => { repeatPassage.current = e.target.checked; }}/>循环这一段</label>}</p>}
    {loading && <p className="rec-source-type" role="status">{loading === 'retry' ? '正在重新连接录音…' : '正在加载录音…'}</p>}
    {backupNotice && <p className="rec-source-type" role="status">{backupNotice}</p>}
    {failure && <p className="rec-error" role="status">{readingFailureMessage(failure)}。{page ? '也可以打开原录音页。' : ''}</p>}
    {clip.type === 'practice' && <small className="rec-source-type">普通话合成辅助朗读</small>}
    {clip.type === 'guide' && <small className="rec-source-type">这段提示说明读哪一段。可对照教材原文跟家人读，或选用本机教材配音。</small>}
    {lines.length > 0 ? <div className="rec-lines" aria-label="诵读正文" ref={textRef}>
      {revealed === 0 && <p className="rec-clue"><Ear size={20}/>试着背出第一句。</p>}
      {lines.slice(0, revealed ?? lines.length).map((line, i) => {
        const verse = verses?.[i];
        return <p key={i} aria-current={i === activeVerse ? 'true' : undefined}>
          {!classroomMuted && verse && !ownAudio ? <button type="button" className="rec-verse" disabled={!device}
            aria-label={`${playing === i ? '暂停' : '朗读'}“${line}”`} onClick={() => void listen(i, [{
              url: clip.url, start: cues ? cues[i] : verse.start, end: cues ? cues[i + 1] ?? Infinity : verse.end,
            }])}>
            {playing === i ? <Pause size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}{line}
          </button> : line}
        </p>;
      })}
      {revealed !== null && revealed < lines.length && <button type="button" onClick={() => setRevealed(revealed + 1)}><Eye size={16}/>揭晓第 {revealed + 1} 句</button>}
      {revealed === lines.length && <button type="button" onClick={() => { stop(); setRevealed(0); }}><RotateCcw size={16}/>重新背一遍</button>}
    </div> : <div className="rec-book-prompt"><BookOpen size={22}/><a href={item.source} target="_blank" rel="noreferrer">对照课本，读一读指定篇段 <ExternalLink size={14}/></a></div>}
    <div className="rec-actions rec-practice">
      <button type="button" aria-pressed={practised} onClick={onPractise}>{practised ? <Check size={17}/> : <Leaf size={17}/>}{practised ? '已练习' : '记为已练习'}</button>
      {onPrevious && <button type="button" onClick={onPrevious}><ArrowLeft size={16}/>上一篇</button>}
      {onNext && <button type="button" onClick={onNext}>下一篇<ArrowRight size={16}/></button>}
      {item.gameId && <button type="button" onClick={() => onGame(item.gameId!)}><Play size={16}/>玩互动诗画</button>}
    </div>
    <footer className="rec-sources"><a href={item.source} target="_blank" rel="noreferrer">查阅教材<ExternalLink size={13}/></a>
      {page && <a href={page} target="_blank" rel="noreferrer" onClick={() => voiceManager.stopSpeech()}>
        {item.readingProvider ? `${item.readingProvider}原录音` : primary.type === 'official' ? '原录音页' : '参考音频'}<ExternalLink size={13}/></a>}
      {item.readingProvider && <a href="https://rjyst.peeavp.com.cn/yishiting/home/" target="_blank" rel="noreferrer" onClick={stop}>人教社配套音频入口<ExternalLink size={13}/></a>}
      {item.relatedReading && <a href={item.relatedReading.url} target="_blank" rel="noreferrer" onClick={stop}>{item.relatedReading.label}<ExternalLink size={13}/></a>}
      {game && <span>朗读 · {game.reader}</span>}</footer>
    {!classroomMuted && <details className="rec-own" ref={options} onToggle={event => {
      setOptionsOpen(event.currentTarget.open);
      if (!event.currentTarget.open) pausePreview.current();
    }}><summary>使用自家的教材配音</summary>
      <label>选择这篇的音频文件，保存在本机
        <input type="file" accept="audio/*,.m4a,.mp3" onChange={event => {
          const file = event.target.files?.[0];
          if (file) void changeAudio(fileKey, file);
          event.target.value = '';
        }}/></label>
      {ownAudio && <button type="button" onClick={() => void changeAudio(fileKey)}>移除本机配音</button>}
      {item.passage && <>
        {optionsOpen && <PassageRecorder key={recordingVersion} label={item.passage.label}
          onStart={() => { stop(); pausePreview.current(); }}
          onSave={blob => changeAudio(passageKey, blob)}/>}
        <label>单独导入{item.passage.label}的录音
          <input type="file" data-passage accept="audio/*,.m4a,.mp3" onChange={event => {
            const file = event.target.files?.[0];
            if (file) void changeAudio(passageKey, file);
            event.target.value = '';
          }}/></label>
        {localPassage?.url && <button type="button" onClick={() => void changeAudio(passageKey)}>移除段落录音</button>}
        {device?.url && localPassage?.url && <p>当前使用单独保存的段落录音。移除后可改用整课录音选段。</p>}
        {optionsOpen && device?.url && !localPassage?.url && <PassageRangeEditor key={device.url} device={device} pausePreview={pausePreview}
          onPreview={() => { stop(); setRecordingVersion(version => version + 1); }}
          onSave={async range => {
            stop();
            try {
              await saveReadingRange(fileKey, range);
              setFileMessage('已保存本机整课录音的段落范围。');
              onAudioChange();
            } catch { setFileMessage('这台设备暂时无法保存段落范围。'); }
          }}/>}
      </>}
      {fileMessage && <p role="status">{fileMessage}</p>}
    </details>}
  </>;
}

function PassageRecorder({ label, onStart, onSave }: {
  label: string; onStart: () => void; onSave: (blob: Blob) => Promise<void>;
}) {
  const controller = useRef<AbortController | null>(null);
  const recording = useRef<MicSession | null>(null);
  const [state, setState] = useState<'idle' | 'waiting' | 'recording' | 'saving'>('idle');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const away = () => {
      if (!document.hidden || !controller.current || controller.current.signal.aborted) return;
      controller.current.abort();
      recording.current = null;
      setState('idle');
      setNotice('已停止录音，未保存的内容已丢弃。');
    };
    document.addEventListener('visibilitychange', away);
    return () => { document.removeEventListener('visibilitychange', away); controller.current?.abort(); };
  }, []);
  async function toggle() {
    if (state === 'saving') return;
    if (state === 'waiting') {
      controller.current?.abort();
      setState('idle');
      return;
    }
    if (state === 'recording') {
      const signal = controller.current?.signal;
      setState('saving');
      const blob = await recording.current?.stop();
      if (signal?.aborted) return;
      controller.current = null;
      if (blob) await onSave(blob);
      else setNotice('没有录到声音，可以再试一次。');
      if (!signal?.aborted) setState('idle');
      return;
    }
    onStart();
    setNotice('');
    setState('waiting');
    const attempt = controller.current = new AbortController();
    const session = await startMicSession(() => {}, attempt.signal);
    if (attempt.signal.aborted) return;
    recording.current = session;
    setState(session.recordable ? 'recording' : 'idle');
    if (!session.recordable) {
      attempt.abort();
      setNotice('无法使用麦克风，可以选择本机已有的录音文件。');
    }
  }
  return <div className="rec-record">
    <button type="button" disabled={state === 'saving'} onClick={() => void toggle()}>
      {{ idle: '录下' + label, waiting: '取消等待麦克风', recording: '停止并保存段落录音', saving: '正在保存录音…' }[state]}</button>
    {notice && <p role="status">{notice}</p>}
  </div>;
}

function PassageRangeEditor({ device, pausePreview, onPreview, onSave }: {
  device: DeviceRecording; pausePreview: RefObject<() => void>; onPreview: () => void;
  onSave: (range: ReadingRange) => Promise<void>;
}) {
  const [start, setStart] = useState(String(device.range?.start ?? ''));
  const [end, setEnd] = useState(String(device.range?.end ?? ''));
  const [duration, setDuration] = useState(0);
  const [needDuration, setNeedDuration] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef(0);
  const pause = useCallback(() => {
    if (active.current) {
      active.current = 0;
      voiceManager.stopSpeech();
      setPlaying(false);
    }
  }, []);
  const attempt = useRef(0);
  useEffect(() => {
    pausePreview.current = pause;
    return () => { pause(); pausePreview.current = () => {}; };
  }, [pause, pausePreview]);
  useEffect(() => {
    if (duration) return;
    const timer = window.setTimeout(() => setNeedDuration(true), 2800);
    return () => clearTimeout(timer);
  }, [duration]);
  useEffect(() => {
    if (!needDuration || !device.blob) return;
    let live = true;
    const ctx = soundEngine.recordingContext();
    if (ctx) void decodeRecording(ctx, device.blob).then(b => { if (live) setDuration(b.duration); })
      .catch(() => { if (live) setMessage('无法读取录音时长。可以试试 M4A、MP3 或 WAV 文件。'); });
    return () => { live = false; };
  }, [device.blob, needDuration]);
  async function listen() {
    if (playing) { pause(); return; }
    onPreview();
    setMessage('');
    const ticket = active.current = ++attempt.current;
    setPlaying(true);
    const result = await voiceManager.listenToTextbook({ url: device.url, localFile: device.blob,
      start: seconds >= duration ? 0 : seconds, end: Infinity }, setSeconds);
    if (active.current !== ticket) return;
    active.current = 0;
    setPlaying(false);
    if (result.status === 'ended') setSeconds(duration);
    if (result.status === 'failed') setMessage(readingFailureMessage(result));
  }
  const valid = !!start.trim() && !!end.trim() && Number(start) >= 0 && Number(end) > Number(start) && Number(end) <= duration;
  return <fieldset className="rec-range"><legend>从本机整课录音选段</legend>
    <audio src={device.url} preload="metadata" hidden onError={() => setNeedDuration(true)}
      onLoadedMetadata={event => {
        const length = event.currentTarget.duration;
        if (Number.isFinite(length) && length > 0) setDuration(length);
        else setNeedDuration(true);
      }}/>
    <div><button type="button" onClick={() => void listen()}>{playing ? '暂停试听' : '试听本机录音'}</button>
      <input type="range" aria-label="试听位置" min="0" max={duration} step="0.1" value={seconds} disabled={!duration}
        onChange={event => { pause(); setSeconds(Number(event.target.value)); }}/>
      <span>{seconds.toFixed(1)} 秒</span></div>
    {message && <p role="status">{message}</p>}
    {([{ label: '起点', value: start, set: setStart }, { label: '终点', value: end, set: setEnd }]).map(field =>
      <div key={field.label}><label>{field.label}（秒）<input type="number" min="0" step="0.1" value={field.value}
        onChange={event => field.set(event.target.value)}/></label>
        <button type="button" onClick={() => field.set(String(Math.floor(seconds * 10) / 10))}>标记为{field.label}</button></div>)}
    <button type="button" disabled={!valid} onClick={() => { pause(); void onSave({ start: Number(start), end: Number(end) }); }}>保存段落范围</button>
  </fieldset>;
}
