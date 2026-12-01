import { artworkUrl } from '../../utils/assetUrls';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowDown, ArrowLeftRight, ArrowRight, ArrowUp, Feather, Footprints, Hand, House,
  Leaf, Moon, Mountain, ScanEye, Sparkles, Sprout, Sun, Trees, Waves, Wind,
  type LucideIcon,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import { voiceManager } from '../../audio/voiceManager';
import { POEMS } from '../../data/poems';
import type { PoemId, PoemSceneProps } from '../../types';
import { ParticleCanvas, type ParticleCanvasHandle } from '../ParticleCanvas';
import './IllustratedPoemScene.css';

export interface IllustratedPoemSceneProps extends PoemSceneProps {
  poemId: PoemId;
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

function PictureSpread({
  poemId, currentStep, replaySignal, onAdvanceStep, onPoemFinish,
}: IllustratedPoemSceneProps) {
  const poem = POEMS[poemId];
  const line = poem.lines[currentStep];
  const action = PICTURE_ACTIONS[poemId]?.[currentStep] ?? GENERIC_ACTION;
  const [revealedStep, setRevealedStep] = useState(-1);
  const lastActivation = useRef(-1);
  const lastReplay = useRef(replaySignal);
  const origin = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const particles = useRef<ParticleCanvasHandle>(null);
  const callbacks = useRef({ onAdvanceStep, onPoemFinish });
  const revealed = revealedStep === currentStep;

  // App also re-renders on the eye-care timer. Those renders must not restart the reading.
  useEffect(() => {
    callbacks.current = { onAdvanceStep, onPoemFinish };
  }, [onAdvanceStep, onPoemFinish]);

  useEffect(() => {
    let active = true;
    const replay = lastReplay.current !== replaySignal;
    lastReplay.current = replaySignal;

    void (async () => {
      if (!line) {
        if (!replay) soundEngine.playCelebration();
        await voiceManager.speak(poem.fullVoiceKey);
        if (active) callbacks.current.onPoemFinish();
        return;
      }
      if (revealed) {
        await voiceManager.speak(line.voiceKey);
        if (active) callbacks.current.onAdvanceStep(currentStep + 1);
        return;
      }
      if (replay) await voiceManager.speak(line.voiceKey);
      else if (currentStep === 0) await voiceManager.speak(poem.introVoiceKey);
      if (active) await voiceManager.speak(line.hintKey);
    })();

    return () => {
      active = false;
      voiceManager.stopSpeech();
    };
  }, [currentStep, line, poem, replaySignal, revealed]);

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
  const GestureIcon = GESTURE_ICON[action.gesture];
  const anchor = { left: action.x + '%', top: action.y + '%' };

  return (
    <section className="illustrated-poem" data-poem={poemId} data-step={currentStep}
      data-effect={revealed ? action.effect : undefined} aria-label={poem.title + '互动诗画'}>
      <img className="illustrated-poem__art" src={artworkUrl(poemId)} alt="" draggable={false} />
      {line && (
        <>
          <button type="button" className="illustrated-poem__target"
            style={anchor} data-revealed={revealed || undefined} aria-label={action.label}
            aria-disabled={revealed} onClick={reveal}
            onPointerDown={beginGesture} onPointerMove={followGesture}
            onLostPointerCapture={() => { origin.current = null; }}>
            <span className="illustrated-poem__seal"><Subject aria-hidden="true" strokeWidth={1.7} /></span>
          </button>
          {revealed && (
            <span className="illustrated-poem__response" style={anchor} aria-hidden="true">
              {action.effect === 'leaves' && <><Leaf /><Leaf /><Leaf /></>}
            </span>
          )}
        </>
      )}
      <ParticleCanvas ref={particles} />
      <div className="illustrated-poem__caption" role="status">
        {line && !revealed && <GestureIcon size={18} aria-hidden="true" />}
        {line ? (revealed ? line.text : action.label) : '听一遍全诗'}
      </div>
    </section>
  );
}

export function IllustratedPoemScene(props: IllustratedPoemSceneProps) {
  return <PictureSpread key={props.poemId} {...props} />;
}
