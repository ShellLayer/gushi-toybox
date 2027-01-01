import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Headphones, MessagesSquare, Pause, Play, Repeat2, Square, Volume2, X } from 'lucide-react';
import { ReadingSpeed } from './ReadingSpeed';
import { StickerArt } from './StickerArt';
import { GRADES, GRADE_LABELS, type PoemId } from '../types';
import { creditEnds, POEMS, POEM_LIST, titleStarts, verseAtTime } from '../data/poems';
import audioCues from '../data/voiceCues.json';
import { voiceManager } from '../audio/voiceManager';
import { soundEngine } from '../audio/soundEngine';
import { readingFailureMessage, type ReadingFailure } from '../audio/textbookPlayer';
import { coverUrl, voiceClipUrl } from '../utils/assetUrls';

interface ReadingDialogProps {
  initialPoem: PoemId;
  autoplay: boolean;
  onRelay: (poemId: PoemId) => void;
  onClose: () => void;
}

type Part = 'full' | 'credit' | number;
const backupStarts: Record<string, number[]> = audioCues;

export function ReadingDialog({ initialPoem, autoplay, onRelay, onClose }: ReadingDialogProps) {
  const [poemId, setPoemId] = useState(initialPoem);
  const request = useRef(0);
  const [rate, setRate] = useState(1);
  const resumePosition = useRef<number | null>(null);
  const [playing, setPlaying] = useState<Part | null>(null);
  const [position, setPosition] = useState<number | null>(null);
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const [failure, setFailure] = useState<ReadingFailure | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [backup, setBackup] = useState(() => !navigator.onLine);
  const [entireTrack, setEntireTrack] = useState(false);
  const [slow, setSlow] = useState(false);
  const lastPart = useRef<Part>('full');
  const [practice, setPractice] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const poem = POEMS[poemId];
  const verses = poem.lines.flatMap(line => line.verses);
  const officialStarts = verses.map(verse => verse.start);
  const localStarts = backupStarts[poem.fullVoiceKey];
  const creditEnd = creditEnds[poemId];
  const localCredit = backup || creditEnd === null;
  const afterPoem = playing === 'full' && !backup && position !== null && position >= verses[verses.length - 1].end;
  const activeVerse = afterPoem ? null : playing === 'credit' ? -1 : typeof playing === 'number' ? playing : position !== null
    ? verseAtTime(backup ? localStarts : officialStarts, position) : practice;
  const lastVerse = practice === verses.length - 1;
  const loading = playing !== null && (position === null || retrying);

  useEffect(() => {
    if (!loading || backup) return;
    const timer = window.setTimeout(() => setSlow(true), 1400);
    return () => clearTimeout(timer);
  }, [loading, backup, playing]);

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    if (autoplay) void play('full');
    else voiceManager.stopSpeech();
    const pauseIfHidden = () => {
      if (!document.hidden) return;
      request.current++;
      voiceManager.stopSpeech();
      if (lastPart.current === 'full' && resumePosition.current !== null) setResumeAt(resumePosition.current);
      setPlaying(null);
      setRetrying(false);
      setPosition(null);
    };
    document.addEventListener('visibilitychange', pauseIfHidden);
    return () => {
      document.removeEventListener('visibilitychange', pauseIfHidden);
      request.current++;
      voiceManager.stopSpeech();
      el.close();
    };
  }, [autoplay]);

  function stop() {
    resumePosition.current = null;
    request.current++;
    voiceManager.stopSpeech();
    setPlaying(null);
    setRetrying(false);
    setPosition(null);
  }

  function changePoem(id: PoemId) {
    stop();
    setPoemId(id);
    setResumeAt(null);
    setPractice(null);
    setFailure(null);
    setBackup(!navigator.onLine);
  }

  async function play(part: Part, echo = false, useBackup = backup) {
    if (part === playing && useBackup === backup && echo === (practice !== null)) {
      if (part === 'full') setResumeAt(position ?? (backup || entireTrack ? 0 : titleStarts[poemId]));
      stop();
      return;
    }
    const ticket = ++request.current;
    lastPart.current = part;
    resumePosition.current = null;
    setSlow(false);
    const local = useBackup || (part === 'credit' && creditEnd === null);
    const full = !local && entireTrack && part === 'full';
    let start = local || full ? 0 : titleStarts[poemId];
    let end = local || full ? Infinity : verses[verses.length - 1].end;
    if (part === 'full') {
      if (useBackup === backup) start = resumeAt ?? start;
    } else if (part === 'credit') {
      end = local ? localStarts[0] - .06 : creditEnd!;
    } else {
      start = local ? localStarts[part] : officialStarts[part];
      end = local ? localStarts[part + 1] ?? Infinity : verses[part].end;
    }
    // A one-off auxiliary author prompt must not change the preferred full-poem reader.
    if (part !== 'credit' || creditEnd !== null) setBackup(useBackup);
    setPlaying(part);
    setPractice(echo && typeof part === 'number' ? part : null);
    setFailure(null);
    setRetrying(false);
    setPosition(null);
    setResumeAt(null);
    const url = local ? voiceClipUrl(poem.fullVoiceKey) : poem.readingAudio;
    const result = await voiceManager.listenToTextbook({ url, start, end, rate }, now => {
      if (request.current !== ticket) return;
      resumePosition.current = now;
      setPosition(now);
      setRetrying(false);
    }, () => { if (request.current === ticket) setRetrying(true); });
    if (request.current !== ticket) return;
    resumePosition.current = null;
    setPlaying(null);
    setPosition(null);
    if (result.status === 'failed') { setFailure(result); return; }
    if (!echo || result.status !== 'ended') return;
    if (part === 0) void voiceManager.speakGuidance('echo_turn');
    else if (part === verses.length - 1) void voiceManager.speakGuidance('echo_finish');
    else soundEngine.playPentatonicNote(2);
  }

  return (
    <dialog ref={dialog} className="reading-dialog" aria-labelledby="reading-title" onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="reading-sheet">
        <header>
          <h2 id="reading-title"><Headphones size={21} />听示范</h2>
          <button type="button" className="listen-credit" aria-label={playing === 'credit' ? '停止报读' : '听诗名和作者'}
            onClick={() => void play('credit')}>
            {playing === 'credit' ? <Square size={16} /> : <Volume2 size={18} />}
            {playing === 'credit' ? '停止' : '听作者'}{localCredit && <small>辅助</small>}
          </button>
          <button type="button" className="reading-close" aria-label="关闭示范朗读" onClick={onClose}><X size={20} /></button>
        </header>
        <label className="reading-select">选诗
          <select aria-label="选诗" value={poemId} onChange={event => changePoem(event.target.value as PoemId)}>
            {GRADES.map(grade => (
              <optgroup label={GRADE_LABELS[grade]} key={grade}>
                {POEM_LIST.filter(item => item.grade === grade).map(item => (
                  <option value={item.id} key={item.id}>{item.title} · {item.semester}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="reading-options">
          <ReadingSpeed rate={rate} setRate={setRate} />
          <button type="button" aria-pressed={backup} onClick={() => {
            stop(); setPractice(null); setResumeAt(null); setFailure(null); setBackup(!backup);
          }}>{backup ? '换教材示范' : '换备用朗读'}</button>
        </div>
        <div className="reading-poem">
          <div className="reading-illustration" data-heading={activeVerse === -1} style={{ backgroundImage: `url("${coverUrl(poem.id)}")` }}>
            <div><h3>{poem.title}</h3><span>{poem.dynastyAuthor}</span></div>
          </div>
          <div className="reading-verses" role="group" aria-label="点诗句听朗读">
            {verses.map((verse, index) => (
              <button type="button" key={verse.start} aria-label={`朗读“${verse.text}”`}
                data-active={index === activeVerse} aria-current={index === activeVerse ? 'true' : undefined}
                onClick={() => void play(index, practice !== null)}>
                <StickerArt stickerId={poem.rewardStickers[index]} size={36} />{verse.text}
              </button>
            ))}
          </div>
        </div>
        <div className="reading-player">
          <button className="reading-play" type="button" onClick={() => void play('full')}>
            {playing === 'full' ? <Pause size={18} /> : <Play size={18} />}
            {playing === 'full' ? '暂停全诗' : resumeAt !== null ? '继续听全诗' : '听全诗'}
          </button>
          {practice === null ? <button type="button" className="reading-echo" onClick={() => void play(0, true)}>
            <Repeat2 size={20} />逐句跟读
          </button> : <button type="button" className="reading-echo" disabled={playing !== null}
            onClick={() => void play(lastVerse ? 0 : practice + 1, true)}>
            {lastVerse ? <Repeat2 /> : <ArrowRight />}{lastVerse ? '再练一遍' : '下一句'}
          </button>}
          <button type="button" className="reading-echo reading-relay" aria-label="看图接诗"
            onClick={() => { stop(); onRelay(poemId); }}>
            <MessagesSquare size={18} aria-hidden="true" />接诗
          </button>
        </div>
        <div className="reading-hint" role="status">
          {loading
            ? retrying ? '正在重新连接真人录音…' : '正在载入朗读…'
            : activeVerse === -1 ? `${poem.title} · ${poem.dynastyAuthor}`
            : practice !== null && !failure && (playing !== null ? '听这一句' : lastVerse ? '轮到你读了。读完再听全诗吧！' : '轮到你读了。读完点箭头。')}
        </div>
        {(failure || (slow && loading && !backup)) && <div className="reading-status" role="alert">
          {failure && readingFailureMessage(failure) + '。'}
          {!backup && <button type="button" onClick={() => void play(lastPart.current, practice !== null, true)}>听备用朗读</button>}
          {failure && <a target="_blank" rel="noopener noreferrer"
            href={`https://szyb.smartedu.cn/library/detail?contentType=assets_audio&contentId=${poem.museumRecordingId}&catalogType=library&subCatalog=Zxxywsfsdk&libraryId=18cd1ab4-5560-472f-953a-85de88736aa2`}>
            到中国语言文字数字博物馆听{poem.reader}的原录音
          </a>}
        </div>}
        <div className="reading-credit">
          {playing === 'credit' && localCredit ? <span>诗名和作者 · 普通话合成</span> : backup ? <><span>备用朗读 · 普通话合成</span>
            <button type="button" onClick={() => void play('full', false, false)}>重试教材原声</button></>
            : <><span>教材示范诵读 · {poem.reader}</span>
            <a target="_blank" rel="noopener noreferrer" href={poem.readingUrl}
              onClick={() => { stop(); setResumeAt(null); }}>央广网原录音<ArrowUpRight size={14} /></a></>}
        </div>
        {!backup && <label className="original-track"><input type="checkbox" checked={entireTrack}
          onChange={event => { stop(); setResumeAt(null); setPractice(null); setEntireTrack(event.target.checked); }} />
          播放完整原录音（含年级、课次和片尾）</label>}
      </div>
    </dialog>
  );
}
