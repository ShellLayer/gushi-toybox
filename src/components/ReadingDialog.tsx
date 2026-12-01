import { voiceClipUrl } from '../utils/assetUrls';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Headphones, X } from 'lucide-react';
import { POEMS, POEM_LIST } from '../data/poems';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import type { PoemId } from '../types';

interface ReadingDialogProps {
  initialPoem: PoemId;
  onClose: () => void;
}

export function ReadingDialog({ initialPoem, onClose }: ReadingDialogProps) {
  const [poemId, setPoemId] = useState(initialPoem);
  const player = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const poem = POEMS[poemId];
  const src = voiceClipUrl(poem.fullVoiceKey);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    voiceManager.stopSpeech();
    return () => {
      el?.close();
      soundEngine.duckBgm(false);
    };
  }, []);

  const changePoem = (id: PoemId) => {
    soundEngine.duckBgm(false);
    setPoemId(id);
    setFailed(false);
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
            {([1, 2] as const).map((grade) => (
              <optgroup label={grade === 1 ? '一年级' : '二年级'} key={grade}>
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
          <p>{poem.lines.map((line) => <span key={line.voiceKey}>{line.text}</span>)}</p>
        </div>
        {poem.readingUrl && (
          <a className="reading-official" target="_blank" rel="noopener noreferrer" href={poem.readingUrl}
            onClick={() => player.current?.pause()} aria-label={`在人教社听《${poem.title}》示范诵读（新窗口）`}>
            <Headphones size={20} aria-hidden="true" />
            <span><strong>在人教社听示范</strong><small>朗读 · {poem.reader}　原页播放</small></span>
            <ArrowUpRight size={17} aria-hidden="true" />
          </a>
        )}
        <div className="reading-player">
          <strong>游戏合成朗读</strong>
          <audio ref={player} key={src} controls preload="none" src={src} aria-label={poem.title + '全诗朗读'}
            onPlay={() => soundEngine.duckBgm(true)} onEnded={() => soundEngine.duckBgm(false)}
            onPause={() => soundEngine.duckBgm(false)}
            onError={() => { setFailed(true); soundEngine.duckBgm(false); }} />
          {failed && <small role="status">这段音频未能载入，请重新打开试试。</small>}
        </div>
      </div>
    </dialog>
  );
}
