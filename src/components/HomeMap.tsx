import { classroomMuted, requestClassroomSound } from '../classroom';
import { GRADES, GRADE_LABELS } from '../types';
import { artworkUrl, coverUrl } from '../utils/assetUrls';
import React, { useState } from 'react';
import { ReadingDialog } from './ReadingDialog';
import { ArrowUpRight, BookOpen, Check, ChevronRight, Flower2, Headphones, LockKeyhole, MessagesSquare, Volume2, VolumeX } from 'lucide-react';
import { POEM_LIST, STICKER_LIST } from '../data/poems';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import type { PlayMode, PoemConfig, PoemId, ProgressState } from '../types';
import { PlayArt } from './play/PlayArt';
import './HomeMap.css';

type Grade = PoemConfig['grade'];

interface HomeMapProps {
  grade: Grade;
  onSelectGrade: (grade: Grade) => void;
  progress: ProgressState;
  onSelectPoem: (poemId: PoemId) => void;
  onRelay: (poemId: PoemId) => void;
  onPlay: (mode: PlayMode, id: PoemId) => void;
  onOpenGarden: () => void;
  onOpenLibrary: () => void;
  onOpenParentGate: () => void;
}

export const HomeMap: React.FC<HomeMapProps> = ({
  grade, onSelectGrade, progress, onSelectPoem, onRelay, onPlay, onOpenGarden, onOpenLibrary, onOpenParentGate,
}) => {
  const [listening, setListening] = useState<{ poemId: PoemId; autoplay: boolean } | null>(null);
  React.useEffect(() => {
    if (classroomMuted) setListening(null);
  }, [classroomMuted]);
  const poems = POEM_LIST.filter((poem) => poem.grade === grade);
  const nextPoem = poems.find((poem) => !progress.completedPoems.includes(poem.id)) ?? poems[0];
  const startPoem = (id: PoemId) => {
    soundEngine.unlockAudio();
    onSelectPoem(id);
  };

  return (
    <main className="library-home">
      <section className="library-cover" aria-labelledby="library-title">
        <img className="library-painting" src={artworkUrl('home')} alt="" fetchPriority="high" />
        <header className="library-top">
          <span className="library-series"><BookOpen size={17} aria-hidden="true" />小学语文 · 有声绘本</span>
          <div className="library-tools">
            {classroomMuted ? <button type="button" onClick={requestClassroomSound}>
              <VolumeX size={17} /><span>开启声音</span></button> : <>
            <button type="button" onClick={() => setListening({ poemId: nextPoem.id, autoplay: false })}><Headphones size={16} /><span>听示范</span></button>
            <button className="library-welcome" type="button" aria-label="播放欢迎语音" onClick={() => {
              soundEngine.unlockAudio();
              void voiceManager.speak('welcome');
            }}><Volume2 size={17} /><span>听引导</span></button></>}
            <button type="button" aria-label="家长中心" onClick={onOpenParentGate}><LockKeyhole size={15} /><span>家长中心</span></button>
          </div>
        </header>
        <div className="library-title-block">
          <h1 id="library-title">古诗小乐园</h1>
          <p>{progress.flowerCount > 0
            ? `已读 ${progress.completedPoems.length} / ${POEM_LIST.length} 首 · 小红花 ${progress.flowerCount} 朵`
            : classroomMuted ? '点一幅画，看看诗里的景物。' : '点画入诗，点小喇叭听朗读。'}</p>
          <div className="home-reading-actions">
            <button type="button" className="home-relay" onClick={() => onRelay(nextPoem.id)}>
              <MessagesSquare size={20} aria-hidden="true" />看图接诗
            </button>
            <button className="library-read" type="button" onClick={onOpenLibrary}>
              <Headphones size={18} />课本诵读<ChevronRight size={17} />
            </button>
            <button className="home-adventure" type="button" onClick={() => startPoem(nextPoem.id)}>
              <BookOpen size={18} />读《{nextPoem.title}》<ChevronRight size={17} />
            </button>
          </div>
        </div>
      </section>
      <nav className="play-entries" aria-label="一起玩">
        <button type="button" onClick={() => onPlay('explore', poems[0].id)}><PlayArt name="explore" />诗境探索</button>
        <button type="button" aria-label="亲子小剧场" onClick={() => onPlay('theater', poems[0].id)}><PlayArt name="theater" />亲子小剧场</button>
        <button type="button" onClick={() => onPlay('studio', poems[0].id)}><PlayArt name="studio" />自由贴画</button>
      </nav>
      <section className="library-shelf" aria-label="按年级选诗">
        <div className="library-shelf-heading">
          <h2>选一首诗</h2>
          <div className="library-grades" role="group" aria-label="年级">
            {GRADES.map((value) => (
              <button key={value} type="button" aria-pressed={grade === value}
                onClick={() => onSelectGrade(value)}>{GRADE_LABELS[value]}</button>
            ))}
          </div>
          <button className="library-garden" type="button" onClick={onOpenGarden}>
            <Flower2 size={18} /><span>百宝园</span>
            <span className="garden-count">{progress.unlockedStickers.length}/{STICKER_LIST.length}</span>
          </button>
        </div>
        <div className="library-books" style={{ '--book-count': poems.length } as React.CSSProperties}>
          {poems.map((poem) => (
            <article className="book-entry" key={poem.id}>
              <button className="poem-book" type="button" onClick={() => startPoem(poem.id)}
                aria-label={`进入《${poem.title}》`}>
                <span className="book-picture">
                  <img src={coverUrl(poem.id)} alt="" />
                  {progress.completedPoems.includes(poem.id) && (
                    <span className="book-complete" aria-label="已读"><Check size={14} /></span>
                  )}
                </span>
                <span className="book-title">{poem.title}<ArrowUpRight size={15} /></span>
                <span className="book-meta">{poem.dynastyAuthor} <i /> {poem.semester}</span>
              </button>
              {!classroomMuted && <button className="book-listen" type="button" aria-label={`听《${poem.title}》`}
                onClick={() => {
                  soundEngine.unlockAudio();
                  setListening({ poemId: poem.id, autoplay: true });
                }}><Volume2 size={20} aria-hidden="true" /></button>}
            </article>
          ))}
        </div>
      </section>
      {listening && <ReadingDialog initialPoem={listening.poemId} autoplay={listening.autoplay}
        onRelay={onRelay} onClose={() => setListening(null)} />}
    </main>
  );
};
