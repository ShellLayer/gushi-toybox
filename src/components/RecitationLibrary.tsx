import { useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Ear, ExternalLink, Eye, Headphones, Leaf, List, Pause, Play, Search } from 'lucide-react';
import { LIBRARY, auxiliaryClip, readingLines, recording } from '../data/library';
import { BOOK_GRADES, ENTRY_KINDS, entryKey, type BookGrade, type LibraryEntry } from '../data/libraryTypes';
import { GRADES, type PoemId, type ReadingClip } from '../types';
import { navigate } from '../navigation';
import { voiceManager } from '../audio/voiceManager';
import { startMicSession, type MicSession } from '../audio/micController';
import { readingFailureMessage, type ReadingFailure } from '../audio/textbookPlayer';
import { POEMS } from '../data/poems';
import { artworkUrl } from '../utils/assetUrls';
import { deleteParentVoice, saveParentVoice, saveReadingRange, type ReadingRange } from '../storage/parentVoiceDb';
import { useDeviceRecording, type DeviceRecording } from '../storage/useDeviceRecording';
import './RecitationLibrary.css';

type Props = {
  grade: BookGrade;
  onHome: () => void;
  onGame: (id: PoemId) => void;
  practised: string[];
  onPractise: (id: string, marked: boolean) => void;
};

export function RecitationLibrary({ grade, onHome, onGame, practised, onPractise }: Props) {
  const params = new URLSearchParams(window.location.search);
  const term = params.get('term') === '下' ? '下' : '上';
  const [kind, setKind] = useState<'全部' | LibraryEntry['kind']>('全部');
  const [query, setQuery] = useState('');
  const key = params.get('entry');
  const openDetail = key !== null;
  const valid = LIBRARY.filter(item => item.grade === grade && item.term === term);
  const list = valid.filter(item => (kind === '全部' || item.kind === kind)
    && (item.title + item.location + (item.scope ?? '')).includes(query.trim()));
  const selected = valid.find(item => entryKey(item) === key) ?? list[0];
  const detailRef = useRef<HTMLElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const firstAudio = list.find(item => recording(item).type === 'official') ?? list.find(item => readingLines(item).length) ?? list[0];
  const [audioRevision, setAudioRevision] = useState(0);
  const firstDevice = useDeviceRecording(firstAudio && `reading/${entryKey(firstAudio)}`, audioRevision);
  const otherDevice = useDeviceRecording(selected && selected !== firstAudio ? `reading/${entryKey(selected)}` : undefined, audioRevision);
  const selectedDevice = selected === firstAudio ? firstDevice : otherDevice;
  function reset(newTerm: LibraryEntry['term'], newGrade = grade) {
    voiceManager.stopSpeech();
    navigate({ grade: String(newGrade), term: newTerm, entry: null }, 'replace');
  }
  function select(item: LibraryEntry) {
    const id = entryKey(item);
    navigate({ term: item.term, entry: id }, openDetail ? 'replace' : 'push');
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
          <label>年级<select aria-label="年级" value={grade} onChange={event => { setQuery(''); setKind('全部'); reset(term, Number(event.target.value) as BookGrade); }}>
            {GRADES.map(g => <option key={g} value={g}>{BOOK_GRADES[g]}</option>)}
          </select></label>
          <div className="rec-terms" role="group" aria-label="选择分册">{(['上', '下'] as const).map(t => <button type="button" key={t} aria-pressed={t === term}
            onClick={() => { setQuery(''); setKind('全部'); reset(t); }}>{t}册</button>)}</div>
          <label className="rec-search"><Search size={16}/><input aria-label="在本册找篇目" placeholder="在本册找篇目" value={query}
            onChange={event => { setQuery(event.target.value); reset(term); }} /></label>
        </div>
        <div className="rec-kinds" role="group" aria-label="按内容筛选">{(['全部', ...ENTRY_KINDS] as const).map(k =>
          <button type="button" key={k} aria-pressed={kind === k} onClick={() => { setKind(k); reset(term); }}>{k}</button>)}</div>
        {firstAudio && <button type="button" className="rec-start" disabled={!firstDevice} onClick={() => {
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
          device={selectedDevice} audioRevision={audioRevision} onAudioChange={() => setAudioRevision(n => n + 1)}
          onPractise={() => onPractise(entryKey(selected), !practised.includes(entryKey(selected)))} onGame={onGame}
          onList={() => navigate({ entry: null }, 'up')}
          onNext={list.indexOf(selected) + 1 < list.length ? () => select(list[list.indexOf(selected) + 1]) : undefined}/>}
      </section>
    </div>
  </main>;
}

type CardProps = {
  playRef: RefObject<HTMLButtonElement | null>;
  device?: DeviceRecording; audioRevision: number; onAudioChange: () => void;
  item: LibraryEntry; practised: boolean; onPractise: () => void; onList: () => void;
  onGame: (id: PoemId) => void; onNext?: () => void;
};

type ListenMode = 'full' | 'passage';

function StudyCard({ item, playRef, practised, onPractise, onList, onGame, onNext, device, audioRevision, onAudioChange }: CardProps) {
  const [playing, setPlaying] = useState<ListenMode | null>(null);
  const [failure, setFailure] = useState<ReadingFailure | null>(null);
  const [loading, setLoading] = useState<'initial' | 'retry' | null>(null);
  const [revealed, setRevealed] = useState<number | null>(null);
  const [fileMessage, setFileMessage] = useState('');
  const [useAuxiliary, setUseAuxiliary] = useState(false);
  const fileKey = `reading/${entryKey(item)}` as const;
  const passageKey = `${fileKey}/passage` as const;
  const localPassage = useDeviceRecording(item.passage ? passageKey : undefined, audioRevision);
  const options = useRef<HTMLDetailsElement>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [recordingVersion, setRecordingVersion] = useState(0);
  const repeatPassage = useRef(false);
  const preview = useRef<HTMLAudioElement>(null);
  const position = useRef<{ mode: ListenMode; index: number; time: number } | null>(null);
  const request = useRef(0);
  const lines = readingLines(item);
  const primary = recording(item);
  const ownAudio = device?.url;
  const clip = ownAudio ? { url: ownAudio, start: 0, end: Infinity, type: 'own' as const }
    : useAuxiliary ? auxiliaryClip(item) : primary;
  const passage: ReadingClip[] = localPassage?.url ? [{ url: localPassage.url, start: 0, end: Infinity }]
    : device?.url && device.range ? [{ url: device.url, ...device.range }]
    : (item.passage?.official ?? []).map(range => ({ url: primary.url, ...range }));
  const game = item.gameId && POEMS[item.gameId];
  const page = game?.readingUrl ?? item.audioPage;
  const listenLabel = { own: '听本机配音', official: item.passage ? '听整课示范' : '听示范朗读', practice: '听辅助朗读', guide: '听跟读提示' }[clip.type];

  useEffect(() => () => { ++request.current; voiceManager.stopSpeech(); }, []);
  function stop() {
    ++request.current;
    voiceManager.stopSpeech();
    setPlaying(null);
    setFailure(null);
    setLoading(null);
    position.current = null;
  }
  async function changeAudio(key: typeof fileKey | typeof passageKey, file?: Blob) {
    stop();
    setRecordingVersion(version => version + 1);
    preview.current?.pause();
    try {
      if (file) await saveParentVoice(key, file);
      else await deleteParentVoice(key);
      setFileMessage(file ? '已将录音保存在本机。' : '已移除这段录音。');
      onAudioChange();
    } catch {
      setFileMessage('这台设备暂时无法保存配音，请检查浏览器存储空间。');
    }
  }
  async function listen(mode: ListenMode, tracks: ReadingClip[]) {
    preview.current?.pause();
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
    if (playing === mode) {
      voiceManager.stopSpeech();
      setPlaying(null);
      setLoading(null);
      return;
    }
    const previous = position.current?.mode === mode ? position.current : null;
    setFailure(null);
    setPlaying(mode);
    setLoading('initial');
    let index = previous?.index ?? 0;
    let resumeTime = previous?.time;
    while (index < tracks.length) {
      const track = tracks[index];
      const start = resumeTime ?? track.start;
      resumeTime = undefined;
      position.current = { mode, index, time: start };
      const result = await voiceManager.listenToTextbook({ ...track, start }, now => {
        if (ticket !== request.current) return;
        position.current = { mode, index, time: now };
        setLoading(null);
      }, () => { if (ticket === request.current) setLoading('retry'); });
      if (ticket !== request.current) return;
      if (result.status !== 'ended') {
        if (result.status === 'failed') setFailure(result);
        break;
      }
      index++;
      if (index === tracks.length && mode === 'passage' && repeatPassage.current) index = 0;
    }
    setPlaying(null);
    setLoading(null);
    position.current = null;
  }
  return <>
    <button type="button" className="rec-list-back" onClick={onList}><List size={17}/>返回本册目录</button>
    <div className="rec-art" style={{backgroundImage: 'url("' + artworkUrl(game ? game.id : 'home') + '")'}} aria-hidden="true"/>
    <p className="rec-location">{item.kind} · {item.location}</p>
    <h2>{item.title}</h2>
    {item.scope && <p className="rec-scope">{item.scope}</p>}
    {item.editionNote && <p className="rec-source-type">{item.editionNote}</p>}
    <div className="rec-actions">
      <button type="button" ref={playRef} className="rec-play" disabled={!device} onClick={() => void listen('full', [clip])}>
        {playing === 'full' ? <Pause size={18}/> : <Headphones size={18}/>}{playing === 'full' ? '暂停朗读' : position.current?.mode === 'full' ? '继续听' : listenLabel}</button>
      {item.passage && <button type="button" disabled={!device || !localPassage} onClick={() => void listen('passage', passage)}>
        {playing === 'passage' ? <Pause size={17}/> : <Ear size={17}/>}{playing === 'passage' ? '暂停段落' : position.current?.mode === 'passage' ? '继续听段落' : '只听要背的段落'}</button>}
      {lines.length > 0 && <button type="button" aria-pressed={revealed !== null} onClick={() => setRevealed(revealed === null ? 0 : null)}>
        <Eye size={17}/>{revealed === null ? '遮住文字背一背' : '看全文'}</button>}
    </div>
    {item.passage && <p className="rec-source-type">{item.passage.label} · {localPassage?.url || device?.range
      ? '本机段落录音' : passage.length ? '教材示范录音' : '请在下方录下这几段、导入配音，或从本机整课录音选段。'}
      {passage.length > 0 && <label className="rec-loop"><input type="checkbox" onChange={e => { repeatPassage.current = e.target.checked; }}/>循环这一段</label>}</p>}
    {loading && <p className="rec-source-type" role="status">{loading === 'retry' ? '正在重新连接真人录音…' : '正在加载录音…'}</p>}
    {failure && <p className="rec-error" role="status">{readingFailureMessage(failure)}。{page ? '也可以打开原录音页。' : ''}</p>}
    {clip.type === 'official' && failure && <button type="button" onClick={() => {
      stop();
      setUseAuxiliary(true);
      void listen('full', [auxiliaryClip(item)]);
    }}><Headphones size={17}/>{lines.length ? '听备用朗读' : '听跟读提示'}</button>}
    {useAuxiliary && <button type="button" onClick={() => {
      stop();
      setUseAuxiliary(false);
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
    <details className="rec-own" ref={options} onToggle={event => {
      setOptionsOpen(event.currentTarget.open);
      if (!event.currentTarget.open) preview.current?.pause();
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
          onStart={() => { stop(); preview.current?.pause(); }}
          onSave={blob => changeAudio(passageKey, blob)}/>}
        <label>单独导入{item.passage.label}的录音
          <input type="file" data-passage accept="audio/*,.m4a,.mp3" onChange={event => {
            const file = event.target.files?.[0];
            if (file) void changeAudio(passageKey, file);
            event.target.value = '';
          }}/></label>
        {localPassage?.url && <button type="button" onClick={() => void changeAudio(passageKey)}>移除段落录音</button>}
        {device?.url && localPassage?.url && <p>当前使用单独保存的段落录音。移除后可改用整课录音选段。</p>}
        {device?.url && !localPassage?.url && <PassageRangeEditor key={device.url} device={device} preview={preview}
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
    </details>
  </>;
}

function PassageRecorder({ label, onStart, onSave }: {
  label: string; onStart: () => void; onSave: (blob: Blob) => Promise<void>;
}) {
  const controller = useRef<AbortController | null>(null);
  const recording = useRef<MicSession | null>(null);
  const [state, setState] = useState<'idle' | 'waiting' | 'recording' | 'saving'>('idle');
  const [notice, setNotice] = useState('');
  useEffect(() => () => controller.current?.abort(), []);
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

function PassageRangeEditor({ device, preview, onPreview, onSave }: {
  device: DeviceRecording; preview: RefObject<HTMLAudioElement | null>; onPreview: () => void;
  onSave: (range: ReadingRange) => Promise<void>;
}) {
  const [start, setStart] = useState(String(device.range?.start ?? ''));
  const [end, setEnd] = useState(String(device.range?.end ?? ''));
  const [duration, setDuration] = useState(0);
  useEffect(() => {
    const el = preview.current;
    return () => el?.pause();
  }, [preview]);
  const valid = !!start.trim() && !!end.trim() && Number(start) >= 0 && Number(end) > Number(start) && Number(end) <= duration;
  return <fieldset className="rec-range"><legend>从本机整课录音选段</legend>
    <audio ref={preview} src={device.url} preload="metadata" controls onPlay={onPreview}
      onLoadedMetadata={event => setDuration(event.currentTarget.duration)}/>
    {([{ label: '起点', value: start, set: setStart }, { label: '终点', value: end, set: setEnd }]).map(field =>
      <div key={field.label}><label>{field.label}（秒）<input type="number" min="0" step="0.1" value={field.value}
        onChange={event => field.set(event.target.value)}/></label>
        <button type="button" onClick={() => field.set(String(Math.floor((preview.current?.currentTime ?? 0) * 10) / 10))}>标记为{field.label}</button></div>)}
    <button type="button" disabled={!valid} onClick={() => { preview.current?.pause(); void onSave({ start: Number(start), end: Number(end) }); }}>保存段落范围</button>
  </fieldset>;
}
