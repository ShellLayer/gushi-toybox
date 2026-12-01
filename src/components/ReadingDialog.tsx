import { GRADES, GRADE_LABELS } from '../types';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Headphones, Pause, Play, Volume2, X } from 'lucide-react';
import { POEMS, POEM_LIST } from '../data/poems';
import { voiceManager } from '../audio/voiceManager';
import { textbookPlayer } from '../audio/textbookPlayer';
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
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const poem = POEMS[poemId];
  const verses = poem.lines.flatMap((line) => line.verses);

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
    setFailed(false);
  };

  const play = async (part: 'full' | number) => {
    if (part === playing) {
      if (part === 'full') {
        const at = position === null ? verses[0].start : textbookPlayer.currentTime;
        setResumeAt(at);
      }
      stop();
      return;
    }
    const currentRequest = ++request.current;
    const start = part === 'full' ? (resumeAt ?? verses[0].start) : verses[part].start;
    const end = part === 'full' ? verses[verses.length - 1].end : verses[part].end;
    setPlaying(part);
    setFailed(false);
    setPosition(null);
    setResumeAt(null);
    const result = await voiceManager.listenToTextbook({ url: poem.readingAudio, start, end }, setPosition);
    if (request.current !== currentRequest) return;
    setPlaying(null);
    setPosition(null);
    setFailed(result === 'failed');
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
                data-active={playing === index || (position !== null && position >= verse.start && position < verse.end)}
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
        {failed && <p className="reading-status" role="status">
          教材录音暂时无法播放。可再点一次，或
          <a target="_blank" rel="noopener noreferrer"
            href={`https://szyb.smartedu.cn/library/detail?contentType=assets_audio&contentId=${poem.museumRecordingId}&catalogType=library&subCatalog=Zxxywsfsdk&libraryId=18cd1ab4-5560-472f-953a-85de88736aa2`}>
            到中国语言文字数字博物馆听{poem.reader}的原录音
          </a>。
        </p>}
        {playing !== null && position === null && <p className="reading-status" role="status">正在载入教材录音…</p>}
      </div>
    </dialog>
  );
}
