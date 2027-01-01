import { useEffect, useRef, useState } from 'react';
import { BookOpen, BookOpenText, Check, ChevronRight, Flower2, Headphones, LayoutGrid, LockKeyhole, Music2, Music4, Play, Volume2, VolumeX, X } from 'lucide-react';
import { classroomMuted, inClassroom, requestClassroomSound } from '../classroom';
import { GRADES, GRADE_LABELS, type PlayMode, type PoemConfig, type PoemId, type ProgressState } from '../types';
import { artworkUrl, coverUrl } from '../utils/assetUrls';
import { POEMS, POEM_LIST, STICKER_LIST } from '../data/poems';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import { today } from '../storage/progressStore';
import { PlayArt } from './play/PlayArt';
import { ReadingDialog } from './ReadingDialog';
import './HomeMap.css';

interface HomeMapProps {
  grade: PoemConfig['grade'];
  onSelectGrade: (grade: PoemConfig['grade']) => void;
  progress: ProgressState;
  onSelectPoem: (poemId: PoemId) => void;
  onRelay: (poemId: PoemId) => void;
  onPlay: (mode: PlayMode, id: PoemId) => void;
  onOpenGarden: () => void;
  onOpenLibrary: () => void;
  onOpenParentGate: () => void;
  onMusic: () => void;
}

const activities = [
  ['relay', '看图接诗', '你一句，我一句'],
  ['puzzle', '拼诗挑战', '选字拼出诗句'],
  ['explore', '诗境探索', '照一照，找一找'],
  ['theater', '亲子小剧场', '和家人演古诗'],
  ['studio', '自由贴画', '贴出你的诗画'],
] as const;

function ActivityArt({ mode }: { mode: PlayMode | 'relay' }) {
  if (mode === 'relay') return <i className="play-art" data-art="relay" aria-hidden="true" />;
  if (mode === 'puzzle') return <i className="play-art" data-art="puzzle" aria-hidden="true"><b>春</b><b>晓</b></i>;
  return <PlayArt name={mode} />;
}

function PoemMenu({ poem, onClose, onStart, onActivity, progress }: {
  poem: PoemConfig; onClose: () => void; onStart: () => void; progress: ProgressState;
  onActivity: (mode: PlayMode | 'relay') => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    voiceManager.stopSpeech();
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const record = progress.puzzles[poem.id];
  return <dialog ref={ref} aria-label={`《${poem.title}》的玩法`} className="poem-menu" onCancel={onClose}
    onClick={e => { if (e.target === ref.current) onClose(); }}>
    <div>
      <header style={{ backgroundImage: `linear-gradient(90deg, #fff7e8 6%,#fff7e8aa 44%,transparent), url("${coverUrl(poem.id)}")` }}>
        <button type="button" className="menu-close" aria-label="关闭玩法" onClick={onClose}><X /></button>
        <h2>{poem.title}</h2>
        <span>{poem.dynastyAuthor}</span>
      </header>
      <section>
        <button type="button" onClick={onStart}><BookOpen />{progress.bookmarks[poem.id] && !inClassroom ? '继续互动诗画' : '玩互动诗画'}<ChevronRight /></button>
        {activities.map(([mode, name]) => <button key={mode} type="button" onClick={() => onActivity(mode)}>
          <ActivityArt mode={mode} />{name}
          {mode === 'puzzle' && record && <small>{record.next ? `接着拼第 ${record.next + 1} 句` : `已完成 ${record.rounds} 轮`}</small>}
          <ChevronRight /></button>)}
      </section>
    </div>
  </dialog>;
}

export function HomeMap({
  grade, onSelectGrade, progress, onSelectPoem, onRelay, onPlay, onOpenGarden, onOpenLibrary, onOpenParentGate, onMusic,
}: HomeMapProps) {
  const [listening, setListening] = useState<{ poemId: PoemId; autoplay: boolean } | null>(null);
  const [menu, setMenu] = useState<PoemId | null>(null);
  const [guiding, setGuiding] = useState(false);
  useEffect(() => {
    if (classroomMuted) setListening(null);
  }, [classroomMuted]);
  const poems = POEM_LIST.filter(poem => poem.grade === grade);
  const unfinished = inClassroom ? [] : poems.filter(p => progress.bookmarks[p.id])
    .sort((a, b) => progress.bookmarks[b.id]!.time - progress.bookmarks[a.id]!.time);
  const next = unfinished[0] ?? poems.find(poem => !progress.completedPoems.includes(poem.id)) ?? poems[0];
  const ongoing = poems.find(p => progress.puzzles[p.id]?.next);
  const due = poems.filter(p => (progress.puzzles[p.id]?.reviewOn || Infinity) <= today())
    .sort((a, b) => progress.puzzles[a.id]!.reviewOn - progress.puzzles[b.id]!.reviewOn);
  const challenge = ongoing ?? due[0] ?? poems.find(p => progress.completedPoems.includes(p.id) && !progress.puzzles[p.id]?.rounds) ?? next;
  const activity = (mode: PlayMode | 'relay', id: PoemId) => mode === 'relay' ? onRelay(id) : onPlay(mode, id);
  const startPoem = (id: PoemId) => { soundEngine.unlockAudio(); onSelectPoem(id); };
  const music = progress.settings.bgmEnabled;
  const label = unfinished.length ? '继续' : progress.completedPoems.includes(next.id) ? '重读' : '读';
  const shortTitle = next.title.split('（')[0];

  return <main className="library-home">
    <section className="library-cover" aria-labelledby="library-title">
      <img className="library-painting" src={artworkUrl('home')} alt="" fetchPriority="high" />
      <header className="library-top">
        <span className="library-series"><BookOpenText strokeWidth={1.7} />小学语文<i /><span>有声绘本</span></span>
        <div className="library-tools">
          {classroomMuted ? <button type="button" onClick={requestClassroomSound}><VolumeX />开启声音</button> : <>
            <button type="button" onClick={() => setListening({ poemId: next.id, autoplay: false })}><Headphones />听示范</button>
            <button className="library-welcome" type="button" aria-label={guiding ? '停止欢迎语音' : '播放欢迎语音'} onClick={() => {
              soundEngine.unlockAudio();
              if (guiding) { voiceManager.stopSpeech(); return; }
              setGuiding(true);
              void voiceManager.speak('welcome').finally(() => setGuiding(false));
            }}><Volume2 /><span>{guiding ? '停止' : '听引导'}</span></button>
            <button type="button" className="library-music" title={music ? '关闭背景音乐' : '开启背景音乐'}
              aria-label="背景音乐" aria-pressed={music} onClick={onMusic}>{music ? <Music4 /> : <Music2 />}</button>
          </>}
          <button type="button" aria-label="家长中心" onClick={onOpenParentGate}><LockKeyhole /><span>家长中心</span></button>
        </div>
      </header>
      <div className="library-title-block">
        <h1 id="library-title">古诗小乐园<i aria-hidden="true">诗趣</i></h1>
        <p>{progress.flowerCount > 0 ? <><Flower2 />小红花 {progress.flowerCount} 朵　已读 {progress.completedPoems.length} / {POEM_LIST.length} 首</>
          : classroomMuted ? '点一幅画，看看诗里的景物。' : '点一点画，听一首诗。'}</p>
        <div className="home-reading-actions">
          <button className="home-adventure" type="button" onClick={() => startPoem(next.id)}
            aria-label={`${label}《${next.title}》`}>
            <Play fill="currentColor" />{label}《{shortTitle}》
          </button>
          <button className="library-read" type="button" onClick={onOpenLibrary}><BookOpen />课本诵读</button>
        </div>
      </div>
    </section>
    <nav className="play-entries" aria-label="一起玩">
      {activities.map(([mode, title, subtitle]) => <button type="button" key={mode} aria-label={title} data-mode={mode}
        onClick={() => activity(mode, mode === 'puzzle' ? challenge.id : next.id)}>
        <ActivityArt mode={mode} />
        <span>{title}<small>{mode === 'puzzle' && (ongoing || due.length > 0)
          ? (ongoing ? '继续拼' : '复习') + '《' + challenge.title.split('（')[0] + '》' : subtitle}</small></span>
        {mode === 'puzzle' && !!(ongoing || due.length) && <i className="review-dot" aria-label="有待练习的诗" />}
      </button>)}
    </nav>
    <section className="library-shelf" aria-label="按年级选诗">
      <div className="library-shelf-heading">
        <h2>选一首诗</h2>
        <div className="library-grades" role="group" aria-label="年级">
          {GRADES.map(value => <button key={value} type="button" aria-pressed={grade === value}
            onClick={() => onSelectGrade(value)}>{GRADE_LABELS[value]}</button>)}
        </div>
        <button className="library-garden" type="button" onClick={onOpenGarden}>
          <Flower2 /><span>百宝园</span><small>{progress.unlockedStickers.length}/{STICKER_LIST.length}</small><ChevronRight />
        </button>
      </div>
      <div className="library-books" style={{ '--book-count': poems.length } as React.CSSProperties}>
        {poems.map(poem => {
          const done = progress.completedPoems.includes(poem.id);
          const mark = !inClassroom && progress.bookmarks[poem.id];
          return <article className="book-entry" key={poem.id}>
            <button className="poem-book" type="button" onClick={() => startPoem(poem.id)} aria-label={`进入《${poem.title}》`}>
              <span className="book-picture">
                <img src={coverUrl(poem.id)} alt="" draggable={false} />
                {(mark || done) && <span className="book-complete">{mark ? '继续' : <><Check size={14} />已读</>}</span>}
              </span>
              <span className="book-title">{poem.title}</span>
              <span className="book-meta">{poem.dynastyAuthor} <i /> {poem.semester}</span>
            </button>
            {!classroomMuted && <button className="book-listen" type="button" aria-label={`听《${poem.title}》`}
              onClick={() => {
                soundEngine.unlockAudio();
                setListening({ poemId: poem.id, autoplay: true });
              }}><Volume2 size={21} /></button>}
            <button type="button" className="book-modes" aria-label={`《${poem.title}》更多玩法`} title="更多玩法"
              onClick={() => setMenu(poem.id)}><LayoutGrid size={19} /></button>
          </article>;
        })}
      </div>
    </section>
    {menu && <PoemMenu poem={POEMS[menu]} progress={progress} onClose={() => setMenu(null)}
      onStart={() => startPoem(menu)} onActivity={mode => activity(mode, menu)} />}
    {listening && <ReadingDialog initialPoem={listening.poemId} autoplay={listening.autoplay}
      onRelay={onRelay} onClose={() => setListening(null)} />}
  </main>;
}
