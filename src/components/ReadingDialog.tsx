import { GRADES, GRADE_LABELS } from '../types';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Headphones, Pause, Play, Volume2, X } from 'lucide-react';
import { POEMS, POEM_LIST, verseAtTime } from '../data/poems';
import { voiceManager } from '../audio/voiceManager';
import { readingFailureMessage, type ReadingFailure } from '../audio/textbookPlayer';
import type { PoemId } from '../types';

interface ReadingDialogProps {
  initialPoem: PoemId;
  onClose: () => void;
}

export function ReadingDialog({ initialPoem, onClose }: ReadingDialogProps) {
  const [poemId, setPoemId] = useState(initialPoem);
  const request = useRef(0);
  const [playing, setPlaying] = useState<'full' | number | null>(null);
  const [position, setPosition] = useState<number | null>(null);
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const [failure, setFailure] = useState<ReadingFailure | null>(null);
  const [retrying, setRetrying] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const poem = POEMS[poemId];
  const verses = poem.lines.flatMap((line) => line.verses);
  const activeVerse = position === null ? -1 : verseAtTime(verses.map(verse => verse.start), position);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    voiceManager.stopSpeech();
    return () => {
      request.current += 1;
      voiceManager.stopSpeech();
      el?.close();
    };
  }, []);

  const stop = () => {
    request.current += 1;
    voiceManager.stopSpeech();
    setPlaying(null);
    setPosition(null);
  };

  const changePoem = (id: PoemId) => {
    stop();
    setPoemId(id);
    setResumeAt(null);
    setFailure(null);
  };

  const play = async (part: 'full' | number) => {
    if (part === playing) {
      if (part === 'full') {
        setResumeAt(position ?? resumeAt ?? verses[0].start);
      }
      stop();
      return;
    }
    const currentRequest = ++request.current;
    const start = part === 'full' ? (resumeAt ?? verses[0].start) : verses[part].start;
    const end = part === 'full' ? verses[verses.length - 1].end : verses[part].end;
    setPlaying(part);
    setFailure(null);
    setRetrying(false);
    setPosition(null);
    setResumeAt(null);
    const result = await voiceManager.listenToTextbook({ url: poem.readingAudio, start, end }, (now) => {
      setPosition(now);
      setRetrying(false);
    }, () => setRetrying(true));
    if (request.current !== currentRequest) return;
    setPlaying(null);
    setPosition(null);
    setFailure(result.status === 'failed' ? result : null);
  };

  return (
    <dialog ref={dialog} className="reading-dialog" aria-labelledby="reading-title" onCancel={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="reading-sheet">
        <header>
          <h2 id="reading-title"><Headphones size={21} />听示范</h2>
          <button type="button" className="reading-close" aria-label="关闭示范朗读" onClick={onClose}><X size={20} /></button>
        </header>
        <label className="reading-select">选诗
          <select aria-label="选诗" value={poemId} onChange={(event) => changePoem(event.target.value as PoemId)}>
            {GRADES.map((grade) => (
              <optgroup label={GRADE_LABELS[grade]} key={grade}>
                {POEM_LIST.filter((item) => item.grade === grade).map((item) => (
                  <option value={item.id} key={item.id}>{item.title} · {item.semester}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="reading-poem">
          <h3>{poem.title}</h3>
          <div>{poem.dynastyAuthor}</div>
          <div className="reading-verses" role="group" aria-label="点诗句听朗读">
            {verses.map((verse, index) => (
              <button type="button" key={verse.start} aria-label={`朗读“${verse.text}”`}
                data-active={playing === index || (playing === 'full' && activeVerse === index)}
                onClick={() => void play(index)}>
                <Volume2 size={15} aria-hidden="true" />{verse.text}
              </button>
            ))}
          </div>
        </div>
        <div className="reading-player">
          <button className="reading-play" type="button" onClick={() => void play('full')}>
            {playing === 'full' ? <Pause size={18} /> : <Play size={18} />}
            {playing === 'full' ? '暂停全诗' : resumeAt !== null ? '继续听全诗' : '听全诗'}
          </button>
          <span>教材示范诵读 · {poem.reader}</span>
          <a target="_blank" rel="noopener noreferrer" href={poem.readingUrl}
            onClick={() => { stop(); setResumeAt(null); }}>央广网原录音<ArrowUpRight size={14} /></a>
        </div>
        {failure && <p className="reading-status" role="status">
          {readingFailureMessage(failure)}。也可以
          <a target="_blank" rel="noopener noreferrer"
            href={`https://szyb.smartedu.cn/library/detail?contentType=assets_audio&contentId=${poem.museumRecordingId}&catalogType=library&subCatalog=Zxxywsfsdk&libraryId=18cd1ab4-5560-472f-953a-85de88736aa2`}>
            到中国语言文字数字博物馆听{poem.reader}的原录音
          </a>。
        </p>}
        {playing !== null && (position === null || retrying) && <p className="reading-status" role="status">
          {retrying ? '正在重新连接真人录音…' : '正在载入教材录音…'}
        </p>}
      </div>
    </dialog>
  );
}
