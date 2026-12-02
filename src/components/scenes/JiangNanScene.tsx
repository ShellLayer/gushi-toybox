import { artworkUrl } from '../../utils/assetUrls';
import { useSceneNarration } from './useSceneNarration';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { POEMS } from '../../data/poems';
import { soundEngine } from '../../audio/soundEngine';
import { voiceManager } from '../../audio/voiceManager';
import type { PoemSceneProps } from '../../types';
import { IdleHintHand } from '../IdleHintHand';
import { ParticleCanvas, type ParticleCanvasHandle } from '../ParticleCanvas';

type DirKey = 'east' | 'west' | 'south' | 'north';

const DIR_ORDER: DirKey[] = ['east', 'west', 'south', 'north'];
const DIR_NAMES: Record<DirKey, string> = { east: '东', west: '西', south: '南', north: '北' };
const FISH_BETWEEN = { x: 605, y: 350 };

const DIR_PAD_COORDS: Record<DirKey, { x: number; y: number; fishOffsetX: number; fishOffsetY: number }> = {
  east: { x: 800, y: 405, fishOffsetX: -36, fishOffsetY: -55 },
  west: { x: 200, y: 405, fishOffsetX: 36, fishOffsetY: -55 },
  south: { x: 500, y: 525, fishOffsetX: 0, fishOffsetY: -65 },
  north: { x: 500, y: 270, fishOffsetX: 0, fishOffsetY: -50 },
};

const PondCarp = () => (
  <g>
    <path d="M22 0 Q42 -16 44 -2 Q35 2 44 12 Q36 22 20 5 Z" fill="#F29398" />
    <ellipse cx="-2" cy="0" rx="28" ry="18" fill="#D95E45" />
    <path d="M-28 0 Q-16 -14 8 -14 Q16 -2 12 8 Q-8 14 -28 0 Z" fill="#F08A73" />
    <path d="M-1 2 Q7 -4 13 0 M1 9 Q8 4 13 7" stroke="#FFC193" strokeWidth="2" strokeLinecap="round" fill="none" />
    <circle cx="-16" cy="-4" r="4.5" fill="#FFFDF9" />
    <circle cx="-17" cy="-4" r="2.3" fill="#3D342C" />
    <circle cx="-30" cy="-14" r="4" fill="#FFFDF7" opacity="0.85" />
  </g>
);

function activateWithKey(event: React.KeyboardEvent): boolean {
  if (event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return false;
  event.preventDefault();
  return true;
}

export const JiangNanScene: React.FC<PoemSceneProps> = ({
  currentStep,
  onAdvanceStep,
  onPoemFinish,
  replaySignal,
}) => {
  const poem = POEMS.jiangnan;
  const particlesRef = useRef<ParticleCanvasHandle | null>(null);

  const [curledOpened, setCurledOpened] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [fishSwimming, setFishSwimming] = useState(false);
  const [foundFish, setFoundFish] = useState<Record<DirKey, boolean>>({
    east: false,
    west: false,
    south: false,
    north: false,
  });
  const [idleVisible, setIdleVisible] = useState(false);

  const isTransitioningRef = useRef(false);
  const mountedRef = useRef(true);
  const idleTimerRef = useRef<number | null>(null);

  const resetIdleTimer = useCallback(() => {
    setIdleVisible(false);
    if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current && !isTransitioningRef.current) {
        setIdleVisible(true);
      }
    }, 4000);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    resetIdleTimer();
    return () => {
      mountedRef.current = false;
      if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
    };
  }, [currentStep, resetIdleTimer]);

  const cancelHint = useSceneNarration(poem, currentStep, replaySignal, isTransitioningRef, onPoemFinish);

  const advanceLine = useCallback(
    async () => {
      const line = poem.lines[currentStep];
      if (isTransitioningRef.current || !line) return;
      isTransitioningRef.current = true;
      cancelHint();
      setIdleVisible(false);
      await voiceManager.speak(line.voiceKey);
      if (!mountedRef.current) return;

      const nextStep = currentStep + 1;
      onAdvanceStep(nextStep);
      if (nextStep === poem.lines.length) {
        soundEngine.playCelebration();
        particlesRef.current?.spawnConfetti(500, 290, 34);
        await voiceManager.speak(poem.fullVoiceKey);
        if (mountedRef.current) {
          onPoemFinish();
        }
        return;
      }
      isTransitioningRef.current = false;
      if (line.hintKey !== poem.lines[nextStep].hintKey) {
        void voiceManager.speak(poem.lines[nextStep].hintKey);
      }
    },
    [cancelHint, currentStep, onAdvanceStep, onPoemFinish, poem],
  );

  const handleCurledLeafClick = (e: React.SyntheticEvent, idx: 0 | 1 | 2, x: number, y: number) => {
    e.stopPropagation();
    soundEngine.unlockAudio();
    resetIdleTimer();
    if (currentStep !== 0 || isTransitioningRef.current) {
      soundEngine.playPentatonicNote(idx);
      particlesRef.current?.spawnRipple(x, y);
      return;
    }
    if (curledOpened[idx]) {
      soundEngine.playPentatonicNote(idx);
      particlesRef.current?.spawnSparkles(x, y, '#BEEAE6');
      return;
    }

    const next: [boolean, boolean, boolean] = [...curledOpened] as [boolean, boolean, boolean];
    next[idx] = true;
    setCurledOpened(next);
    soundEngine.playPentatonicNote(idx + 1);
    particlesRef.current?.spawnSplash(x, y);
    particlesRef.current?.spawnSparkles(x, y - 16, '#F5CE5B');

    if (next.every(Boolean)) {
      void advanceLine();
    }
  };

  const handleFishBetween = (event: React.SyntheticEvent) => {
    event.stopPropagation();
    if (currentStep !== 1 || isTransitioningRef.current) return;
    soundEngine.unlockAudio();
    resetIdleTimer();
    setFishSwimming(true);
    soundEngine.playWaterSplash();
    particlesRef.current?.spawnSplash(FISH_BETWEEN.x, FISH_BETWEEN.y);
    void advanceLine();
  };

  const activeDir: DirKey | undefined = DIR_ORDER[currentStep - 2];

  const handleDirPadClick = (e: React.SyntheticEvent, dir: DirKey) => {
    e.stopPropagation();
    soundEngine.unlockAudio();
    resetIdleTimer();
    const coord = DIR_PAD_COORDS[dir];

    if (dir !== activeDir || isTransitioningRef.current) {
      // Gentle playful splash without any error sound
      soundEngine.playWaterSplash();
      particlesRef.current?.spawnRipple(coord.x, coord.y, '#DFF6F2');
      return;
    }

    setFoundFish((prev) => ({ ...prev, [dir]: true }));
    soundEngine.playWaterSplash();
    soundEngine.playPentatonicNote(currentStep + 1);
    particlesRef.current?.spawnSplash(coord.x, coord.y);
    particlesRef.current?.spawnSparkles(coord.x + coord.fishOffsetX, coord.y + coord.fishOffsetY, '#F5CE5B');

    void advanceLine();
  };

  let hintPos = { x: 250, y: 360 };
  if (currentStep === 0) {
    const first = curledOpened.findIndex((v) => !v);
    const coords = [
      { x: 250, y: 360 },
      { x: 380, y: 465 },
      { x: 645, y: 465 },
    ];
    hintPos = coords[first >= 0 ? first : 0];
  } else if (currentStep === 1) {
    hintPos = FISH_BETWEEN;
  } else if (activeDir) {
    hintPos = { x: DIR_PAD_COORDS[activeDir].x, y: DIR_PAD_COORDS[activeDir].y };
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <svg
        viewBox="0 0 1000 625"
        className="stage-svg"
        onPointerDown={() => {
          soundEngine.unlockAudio();
          soundEngine.playWaterSplash();
          resetIdleTimer();
        }}
      >
        <defs>
          <linearGradient id="jnPond" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D6EDE3" />
            <stop offset="30%" stopColor="#92CFC8" />
            <stop offset="100%" stopColor="#65B3AE" />
          </linearGradient>
        </defs>

        {/* Warm Sky & Lotus Pond */}
        <rect width="1000" height="625" fill="url(#jnPond)" />
        <path d="M0 0 L1000 0 L1000 185 Q500 225 0 180 Z" fill="#FBF4DE" opacity="0.88" />
        <circle cx="150" cy="145" r="38" fill="#F5CE5B" opacity="0.65" />
        <image href={artworkUrl('jiangnan')} width="1000" height="625" preserveAspectRatio="xMidYMid slice" pointerEvents="none" />

        {/* Soft water ripples */}
        <g opacity="0.38" style={{ pointerEvents: 'none' }}>
          <ellipse cx="320" cy="310" rx="140" ry="30" fill="none" stroke="#FFFDF7" strokeWidth="3" />
          <ellipse cx="700" cy="320" rx="130" ry="26" fill="none" stroke="#FFFDF7" strokeWidth="3" />
          <ellipse cx="500" cy="480" rx="220" ry="42" fill="none" stroke="#DFF6F2" strokeWidth="3" />
        </g>

        {/* Center Blooming Pink Lotus */}
        <g
          transform={`translate(500, 395) scale(${currentStep >= poem.lines.length ? 1.28 : 0.96})`}
          style={{ transition: 'transform 0.55s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
          className="clickable-target"
          onPointerDown={(e) => {
            e.stopPropagation();
            soundEngine.unlockAudio();
            soundEngine.playPentatonicNote(4);
            particlesRef.current?.spawnSparkles(500, 375, '#F29398');
          }}
        >
          <circle cx="0" cy="0" r="64" fill="transparent" />
          <ellipse cx="0" cy="24" rx="68" ry="24" fill="#4E8B6A" />
          <path d="M-36 14 Q-52 -18 -18 -34 Q-8 0 -6 14 Z" fill="#F8C6CA" />
          <path d="M36 14 Q52 -18 18 -34 Q8 0 6 14 Z" fill="#F8C6CA" />
          <path d="M-22 14 Q-30 -28 0 -46 Q30 -28 22 14 Z" fill="#F29398" />
          <path d="M0 -52 Q-16 -18 -8 14 L8 14 Q16 -18 0 -52 Z" fill="#F6AEB4" />
          <circle cx="0" cy="-6" r="7" fill="#F5CE5B" />
        </g>

        {/* Step 0: 3 Curled Baby Lotus Leaves */}
        {[
          { idx: 0 as const, x: 250, y: 360 },
          { idx: 1 as const, x: 380, y: 465 },
          { idx: 2 as const, x: 645, y: 465 },
        ].map(({ idx, x, y }) => {
          const isOpen = curledOpened[idx];
          return (
            <g
              key={idx}
              transform={`translate(${x}, ${y})`}
              className="clickable-target"
              role="button"
              aria-label={`展开第${idx + 1}片嫩荷叶`}
              tabIndex={currentStep === 0 && !isOpen ? 0 : -1}
              style={{ pointerEvents: currentStep === 0 && !isOpen ? 'auto' : 'none' }}
              onPointerDown={(e) => handleCurledLeafClick(e, idx, x, y)}
              onKeyDown={(e) => {
                if (activateWithKey(e)) handleCurledLeafClick(e, idx, x, y);
              }}
            >
              <circle cx="0" cy="0" r="68" fill="transparent" />
              {currentStep === 0 && !isOpen && (
                <circle
                  cx="0"
                  cy="0"
                  r="48"
                  fill="none"
                  stroke="#F5CE5B"
                  strokeWidth="4"
                  className="anim-breathe"
                />
              )}
              {isOpen ? (
                <g className="anim-pop">
                  <ellipse cx="0" cy="0" rx="58" ry="30" fill="#5E9A78" />
                  <path d="M0 0 L44 -14 L52 4 Z" fill="#82C9C2" />
                  <path d="M0 0 L-32 -16 M0 0 L-36 10 M0 0 L0 22" stroke="#8CC4A3" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="-18" cy="-6" r="6.5" fill="#D4F5F2" />
                  <circle cx="-20" cy="-8" r="2.2" fill="#FFFFFF" />
                </g>
              ) : (
                <g className="anim-sway">
                  <path d="M0 24 L0 -6" stroke="#4D8666" strokeWidth="6" strokeLinecap="round" />
                  <path d="M-24 -6 Q0 -34 24 -6 Q12 18 -12 18 Z" fill="#77B892" stroke="#5E9A78" strokeWidth="3" />
                </g>
              )}
            </g>
          );
        })}

        {currentStep === 1 && (
          <g
            transform={`translate(${FISH_BETWEEN.x}, ${FISH_BETWEEN.y})`}
            role="button"
            tabIndex={0}
            aria-label="点点莲叶间的小红鱼"
            className="clickable-target"
            onPointerDown={handleFishBetween}
            onKeyDown={(e) => {
              if (activateWithKey(e)) handleFishBetween(e);
            }}
          >
            <ellipse rx="65" ry="50" fill="transparent" />
            <ellipse rx="46" ry="30" fill="none" stroke="#FFE088" strokeWidth="3.5" className="anim-breathe" />
            <g key={fishSwimming ? 'swimming' : 'waiting'} pointerEvents="none">
              {fishSwimming ? (
                <animateMotion path="M0 0 Q-36 -15 -74 2 T-152 4" dur="1.15s" fill="freeze" />
              ) : (
                <animateMotion path="M0 0 Q-10 -5 -15 2 Q-2 5 0 0" dur="2.2s" repeatCount="indefinite" />
              )}
              <PondCarp />
            </g>
          </g>
        )}

        {/* Four directional lotus pads */}
        {DIR_ORDER.map((dir) => {
          const { x, y, fishOffsetX, fishOffsetY } = DIR_PAD_COORDS[dir];
          const isTarget = activeDir === dir;
          const isFound = foundFish[dir];
          return (
            <g
              key={dir}
              transform={`translate(${x}, ${y})`}
              className="clickable-target"
              role="button"
              aria-label={`莲叶${DIR_NAMES[dir]}`}
              tabIndex={activeDir ? 0 : -1}
              style={{ pointerEvents: activeDir ? 'auto' : 'none' }}
              onPointerDown={(e) => handleDirPadClick(e, dir)}
              onKeyDown={(e) => {
                if (activateWithKey(e)) handleDirPadClick(e, dir);
              }}
            >
              <circle cx="0" cy="0" r="76" fill="transparent" />
              {isTarget && (
                <ellipse
                  cx="0"
                  cy="0"
                  rx="76"
                  ry="42"
                  fill="none"
                  stroke="#F5CE5B"
                  strokeWidth="4.5"
                  className="anim-breathe"
                />
              )}
              <g transform={isFound ? 'rotate(-8) translate(0, 8)' : undefined}>
                <g className={isTarget ? 'anim-sway' : ''}>
                  <ellipse cx="0" cy="6" rx="68" ry="36" fill="#4E8B6A" opacity="0.35" />
                  <ellipse cx="0" cy="0" rx="66" ry="34" fill="#5E9A78" stroke="#85BF9D" strokeWidth="3" />
                  <path d="M0 0 L52 -14 L60 4 Z" fill="#7EC4BD" />
                  <path
                    d="M0 0 L-36 -18 M0 0 L-42 8 M0 0 L-8 25 M0 0 L32 18"
                    stroke="#8BC5A3"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </g>
              </g>

              {/* Little Bubbles hinting hidden fish */}
              {isTarget && !isFound && (
                <g className="anim-float" style={{ pointerEvents: 'none' }}>
                  <circle cx="-18" cy="-32" r="7" fill="#FFFDF7" opacity="0.82" />
                  <circle cx="8" cy="-46" r="10" fill="#FFFDF7" opacity="0.88" />
                  <circle cx="26" cy="-30" r="6" fill="#FFFDF7" opacity="0.78" />
                </g>
              )}

              {/* Cute Red-Orange Carp Fish leaping out once found */}
              {isFound && (
                <g
                  transform={`translate(${fishOffsetX}, ${fishOffsetY})`}
                  style={{ pointerEvents: 'none' }}
                >
                  <g className="anim-pop">
                    <g className="anim-bounce">
                      <PondCarp />
                    </g>
                  </g>
                </g>
              )}
            </g>
          );
        })}

        <IdleHintHand visible={idleVisible && currentStep < poem.lines.length} x={hintPos.x} y={hintPos.y} mode="tap" />
      </svg>

      <ParticleCanvas ref={particlesRef} />
    </div>
  );
};
