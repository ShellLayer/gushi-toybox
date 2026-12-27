import { artworkUrl } from '../../utils/assetUrls';
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import {
  ArrowDown, ArrowLeftRight, ArrowRight, ArrowUp, Bird, Droplets, Feather, Fish, Flower2, Footprints, Hand, House, Sailboat,
  Leaf, Moon, Mountain, ScanEye, Search, Sparkles, Sprout, Sun, Trees, Waves, Wind,
  type LucideIcon,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { voiceManager } from '../../audio/voiceManager';
import { classroomMuted } from '../../classroom';
import { POEMS } from '../../data/poems';
import { VERSE_QUESTIONS } from '../../data/verseQuestions';
import { VerseQuiz } from './VerseQuiz';
import type { PoemId, PoemSceneProps } from '../../types';
import { ParticleCanvas, type ParticleCanvasHandle } from '../ParticleCanvas';
import './IllustratedPoemScene.css';

export interface IllustratedPoemSceneProps extends PoemSceneProps {
  poemId: PoemId;
  spokenQuizzes: boolean;
}

type Gesture = 'tap' | 'up' | 'down' | 'right' | 'across';
type Effect = 'glow' | 'ripple' | 'rise' | 'fall' | 'vista' | 'leaves';

interface PictureAction {
  label: string;
  x: number;
  y: number;
  icon: LucideIcon;
  gesture: Gesture;
  effect: Effect;
}

// Coordinates are percentages of the illustrated spread, measured from its top left.
const PICTURE_ACTIONS: Readonly<Record<string, readonly PictureAction[]>> = {
  shanxing: [
    { label: '沿着石径向山上走', x: 29, y: 43, icon: Footprints, gesture: 'up', effect: 'rise' },
    { label: '找找白云深处的人家', x: 53, y: 21, icon: House, gesture: 'tap', effect: 'vista' },
    { label: '点一点停在山路边的车', x: 15, y: 73, icon: Hand, gesture: 'tap', effect: 'glow' },
    { label: '轻拂经霜的枫叶', x: 80, y: 57, icon: Leaf, gesture: 'across', effect: 'leaves' },
  ],
  wangtianmenshan: [
    { label: '找一找江水穿过的山口', x: 49, y: 58, icon: Mountain, gesture: 'tap', effect: 'vista' },
    { label: '顺着回旋的水纹划一划', x: 37, y: 81, icon: Waves, gesture: 'across', effect: 'ripple' },
    { label: '抬眼看看对岸的青山', x: 82, y: 37, icon: Mountain, gesture: 'up', effect: 'rise' },
    { label: '找出日边的一片白帆', x: 55, y: 55, icon: Sailboat, gesture: 'tap', effect: 'glow' },
  ],
  jueju: [
    { label: '望向春光中的江山', x: 35, y: 22, icon: Mountain, gesture: 'tap', effect: 'vista' },
    { label: '让春风轻轻拂过花草', x: 17, y: 66, icon: Flower2, gesture: 'across', effect: 'leaves' },
    { label: '跟着燕子向上飞', x: 39, y: 53, icon: Bird, gesture: 'up', effect: 'rise' },
    { label: '找一找沙上安睡的鸳鸯', x: 74, y: 76, icon: Feather, gesture: 'tap', effect: 'glow' },
  ],
  huichong: [
    { label: '找出竹林外的桃花', x: 32, y: 18, icon: Flower2, gesture: 'tap', effect: 'glow' },
    { label: '顺着春江，陪鸭子游一程', x: 66, y: 43, icon: Waves, gesture: 'right', effect: 'ripple' },
    { label: '找一找岸上初生的芦芽', x: 29, y: 74, icon: Sprout, gesture: 'tap', effect: 'rise' },
    { label: '想一想，河豚要游向哪里', x: 75, y: 75, icon: Fish, gesture: 'up', effect: 'ripple' },
  ],
  mujiangyin: [
    { label: '顺着夕阳，把光铺向江面', x: 21, y: 36, icon: Sun, gesture: 'down', effect: 'glow' },
    { label: '划过江上的两种颜色', x: 44, y: 63, icon: Waves, gesture: 'across', effect: 'ripple' },
    { label: '在秋夜里找弯弯的月亮', x: 86, y: 14, icon: Moon, gesture: 'tap', effect: 'glow' },
    { label: '寻找珍珠一样的露滴', x: 64, y: 71, icon: Droplets, gesture: 'tap', effect: 'glow' },
  ],
  tixilinbi: [
    { label: '横着看，山岭怎样延伸', x: 25, y: 19, icon: Mountain, gesture: 'across', effect: 'vista' },
    { label: '抬眼看高处的峰顶', x: 81, y: 33, icon: Mountain, gesture: 'up', effect: 'rise' },
    { label: '望一望云雾里的庐山', x: 51, y: 52, icon: ScanEye, gesture: 'tap', effect: 'vista' },
    { label: '走上近处的山间石阶', x: 31, y: 84, icon: Footprints, gesture: 'tap', effect: 'glow' },
  ],
  sishitianyuan: [
    { label: '找找枝头金黄的梅子', x: 18, y: 18, icon: Trees, gesture: 'tap', effect: 'glow' },
    { label: '拂过开着白花的田野', x: 22, y: 67, icon: Flower2, gesture: 'across', effect: 'leaves' },
    { label: '沿着篱笆看看有没有人', x: 77, y: 59, icon: ScanEye, gesture: 'across', effect: 'vista' },
    { label: '跟上田间飞动的蝴蝶', x: 52, y: 44, icon: Feather, gesture: 'up', effect: 'rise' },
  ],
  suxinshi: [
    { label: '顺着篱笆旁的小径走', x: 27, y: 68, icon: Footprints, gesture: 'up', effect: 'vista' },
    { label: '找找枝头新长的叶子', x: 24, y: 23, icon: Leaf, gesture: 'tap', effect: 'leaves' },
    { label: '跟着孩子去追黄蝶', x: 71, y: 30, icon: Footprints, gesture: 'right', effect: 'rise' },
    { label: '猜猜黄蝶躲进了哪片菜花', x: 86, y: 55, icon: Flower2, gesture: 'tap', effect: 'glow' },
  ],
  jingyesi: [
    { label: '点一点床前的月光', x: 39, y: 76, icon: Sparkles, gesture: 'tap', effect: 'glow' },
    { label: '轻轻扫过地上的银光', x: 49, y: 78, icon: Sparkles, gesture: 'across', effect: 'glow' },
    { label: '向上划，抬头望明月', x: 81, y: 16, icon: Moon, gesture: 'up', effect: 'rise' },
    { label: '向下划，低头想故乡', x: 89, y: 40, icon: House, gesture: 'down', effect: 'glow' },
  ],
  dengquelou: [
    { label: '向下划，送夕阳落山', x: 22, y: 34, icon: Sun, gesture: 'down', effect: 'fall' },
    { label: '顺着黄河向右划', x: 33, y: 60, icon: Waves, gesture: 'right', effect: 'ripple' },
    { label: '点一点远山，望向远方', x: 58, y: 31, icon: Mountain, gesture: 'tap', effect: 'vista' },
    { label: '向上划，再登一层楼', x: 94, y: 51, icon: Footprints, gesture: 'up', effect: 'rise' },
  ],
  xiaochi: [
    { label: '点一点泉眼，看细流', x: 22, y: 80, icon: Waves, gesture: 'tap', effect: 'ripple' },
    { label: '轻轻拂过水中的树影', x: 37, y: 55, icon: Trees, gesture: 'across', effect: 'ripple' },
    { label: '找一找刚露尖的荷叶', x: 71, y: 53, icon: Sprout, gesture: 'tap', effect: 'rise' },
    { label: '向下划，让蜻蜓停在荷尖', x: 81, y: 46, icon: Feather, gesture: 'down', effect: 'fall' },
  ],
  yongliu: [
    { label: '点一点碧绿的柳树', x: 11, y: 55, icon: Trees, gesture: 'tap', effect: 'glow' },
    { label: '顺着柳丝向下轻拂', x: 47, y: 55, icon: Wind, gesture: 'down', effect: 'leaves' },
    { label: '找一找枝头的细叶', x: 68, y: 48, icon: Leaf, gesture: 'tap', effect: 'rise' },
    { label: '向右划，让春风裁出新叶', x: 78, y: 69, icon: Wind, gesture: 'right', effect: 'leaves' },
  ],
};

const GESTURE_ICON: Record<Gesture, LucideIcon> = {
  tap: Hand, up: ArrowUp, down: ArrowDown, right: ArrowRight, across: ArrowLeftRight,
};

const GENERIC_ACTION: PictureAction = {
  label: '点一点画中的印记', x: 50, y: 56, icon: ScanEye, gesture: 'tap', effect: 'glow',
};

// Keep both choices far enough apart for small touch screens and avoid two marks on the same object.
function alternateAction(actions: readonly PictureAction[], action: PictureAction) {
  const distance = (other: PictureAction) => Math.hypot((other.x - action.x) * 1.6, other.y - action.y);
  return actions.reduce((best, other) => distance(other) > distance(best) ? other : best);
}

function ReadingFocus({ poemId }: { poemId: PoemId }) {
  const verse = useSyncExternalStore(voiceManager.subscribeVerse, voiceManager.getVerse);
  const subject = verse?.poemId === poemId && PICTURE_ACTIONS[poemId]?.[verse.index];
  if (!subject) return null;
  return <span className="poem-reading-focus" aria-hidden="true"
    style={{ left: subject.x + '%', top: subject.y + '%' }} />;
}

function PictureSpread({
  poemId, spokenQuizzes, currentStep, replaySignal, onAdvanceStep, onPoemFinish,
}: IllustratedPoemSceneProps) {
  const poem = POEMS[poemId];
  const line = poem.lines[currentStep];
  const action = PICTURE_ACTIONS[poemId]?.[currentStep] ?? GENERIC_ACTION;
  const [revealedStep, setRevealedStep] = useState(-1);
  const [questionOutcome, setQuestionOutcome] = useState<'answered' | 'skipped' | null>(null);
  const [searching, setSearching] = useState(false);
  const [retryStep, setRetryStep] = useState(-1);
  const [searchStart, setSearchStart] = useState(-1);
  const question = !line && !questionOutcome ? VERSE_QUESTIONS[poemId] : undefined;
  const lastActivation = useRef(-1);
  const lastReplay = useRef(replaySignal);
  const origin = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const particles = useRef<ParticleCanvasHandle>(null);
  const callbacks = useRef({ onAdvanceStep, onPoemFinish });
  const revealed = revealedStep === currentStep;
  const other = searching && line && !revealed ? alternateAction(PICTURE_ACTIONS[poemId], action) : null;
  const retry = retryStep === currentStep;

  // App also re-renders on the eye-care timer. Those renders must not restart the reading.
  useEffect(() => {
    callbacks.current = { onAdvanceStep, onPoemFinish };
  }, [onAdvanceStep, onPoemFinish]);

  useEffect(() => {
    let active = true;
    const replay = lastReplay.current !== replaySignal;
    lastReplay.current = replaySignal;
    if (question) return;

    void (async () => {
      if (!line) {
        if (!replay && questionOutcome !== 'skipped') soundEngine.playCelebration();
        await voiceManager.reviewPoem(poem.id);
        if (active) callbacks.current.onPoemFinish();
        return;
      }
      if (revealed) {
        await voiceManager.speak(line.voiceKey);
        if (active) callbacks.current.onAdvanceStep(currentStep + 1);
        return;
      }
      if (searching && !replay && retry) await voiceManager.speakGuidance('seek_retry');
      else if (searching && !replay && searchStart === currentStep) await voiceManager.speakGuidance('seek_start');
      else if (replay) await voiceManager.speak(line.voiceKey);
      else if (currentStep === 0) await voiceManager.speak(poem.introVoiceKey);
      if (active) await voiceManager.speak(line.hintKey);
    })();

    return () => {
      active = false;
      voiceManager.stopSpeech();
    };
  }, [currentStep, line, poem, replaySignal, revealed, question, questionOutcome, searching, searchStart, retry, classroomMuted]);

  function reveal() {
    if (!line || lastActivation.current === currentStep) return;
    lastActivation.current = currentStep;
    origin.current = null;
    soundEngine.unlockAudio();
    const x = action.x * 10;
    const y = action.y * 6.25;
    if (action.effect === 'ripple') {
      soundEngine.playWaterSplash();
      particles.current?.spawnRipple(x, y, '#eef9ed');
      particles.current?.spawnSplash(x, y);
    } else {
      soundEngine.playPentatonicNote(currentStep + 1);
      particles.current?.spawnSparkles(x, y, action.effect === 'leaves' ? '#d9eea2' : '#fff1b6');
    }
    setRevealedStep(currentStep);
  }

  function beginGesture(event: PointerEvent<HTMLButtonElement>) {
    if (action.gesture === 'tap' || revealed || !event.isPrimary) return;
    origin.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function followGesture(event: PointerEvent<HTMLButtonElement>) {
    const start = origin.current;
    if (!start || event.pointerId !== start.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const distance = { up: -dy, down: dy, right: dx, across: Math.abs(dx), tap: 0 };
    if (distance[action.gesture] >= 20) reveal();
  }

  const Subject = action.icon;
  const OtherSubject = other?.icon;
  const GestureIcon = GESTURE_ICON[action.gesture];
  const anchor = { left: action.x + '%', top: action.y + '%' };

  return (
    <section className="illustrated-poem" data-poem={poemId} data-step={currentStep}
      data-effect={revealed ? action.effect : undefined} aria-label={poem.title + '互动诗画'}>
      <img className="illustrated-poem__art" src={artworkUrl(poemId)} alt="" draggable={false} />
      {!line && !question && <ReadingFocus poemId={poemId} />}
      {line && (
        <>
          <button type="button" className="illustrated-poem__target"
            style={anchor} data-revealed={revealed || undefined} aria-label={action.label}
            data-gesture={searching ? 'tap' : action.gesture}
            aria-disabled={revealed} onClick={reveal}
            onPointerDown={beginGesture} onPointerMove={followGesture}
            onLostPointerCapture={() => { origin.current = null; }}>
            <span className="illustrated-poem__seal"><Subject aria-hidden="true" strokeWidth={1.7} /></span>
            {!searching && !revealed && action.gesture !== 'tap' &&
              <GestureIcon className="gesture-direction" aria-hidden="true" />}
          </button>
          {other && OtherSubject && <button type="button" className="illustrated-poem__target"
            style={{ left: other.x + '%', top: other.y + '%' }} aria-label={other.label}
            disabled={retry} onClick={() => {
              soundEngine.unlockAudio();
              particles.current?.spawnRipple(other.x * 10, other.y * 6.25, '#fff2dc');
              setRetryStep(currentStep);
            }}>
            <span className="illustrated-poem__seal"><OtherSubject aria-hidden="true" strokeWidth={1.7} /></span>
          </button>}
          {revealed && (
            <span className="illustrated-poem__response" style={anchor} aria-hidden="true">
              {action.effect === 'leaves' && <><Leaf /><Leaf /><Leaf /></>}
            </span>
          )}
        </>
      )}
      <ParticleCanvas ref={particles} />
      {question && <VerseQuiz question={question} clue={poem.lines[question.clueLine]}
        spokenQuizzes={spokenQuizzes} replaySignal={replaySignal} onContinue={setQuestionOutcome} />}
      {!question && <div className="illustrated-poem__caption" role="status">
        {line && !revealed && !searching && <GestureIcon size={18} aria-hidden="true" />}
        {line ? (revealed ? line.text : retry && searching ? '再试试另一处' : action.label) : classroomMuted ? '看一遍全诗' : '听一遍全诗'}
        {line && !revealed && <button type="button" aria-pressed={searching} className="poem-search-mode"
          onClick={() => {
            soundEngine.unlockAudio();
            setSearchStart(currentStep);
            setRetryStep(-1);
            setSearching(!searching);
          }}>
          {searching ? <Hand size={17} /> : <Search size={17} />}{searching ? '看提示' : '自己找'}
        </button>}
      </div>}
    </section>
  );
}

export function IllustratedPoemScene(props: IllustratedPoemSceneProps) {
  return <PictureSpread key={props.poemId} {...props} />;
}
