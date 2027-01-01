import { inClassroom } from '../../classroom';
import { PictureHint, activateWithKey } from './PictureHint';
import { PaintedMotif } from '../StickerArt';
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

const PondCarp = () => <g transform="scale(-1 1)"><PaintedMotif id="red_carp" x={-48} y={-40} width={96} height={80} /></g>;

export const JiangNanScene: React.FC<PoemSceneProps> = ({
  currentStep,
  onAdvanceStep,
  onPoemFinish,
  replaySignal,
}) => {
  const poem = POEMS.jiangnan;
  const particlesRef = useRef<ParticleCanvasHandle | null>(null);

  const [curledOpened, setCurledOpened] = useState<[boolean, boolean, boolean]>([currentStep > 0, currentStep > 0, currentStep > 0]);
  const [fishSwimming, setFishSwimming] = useState(false);
  const [foundFish, setFoundFish] = useState<Record<DirKey, boolean>>({
    east: currentStep > 2,
    west: currentStep > 3,
    south: currentStep > 4,
    north: currentStep > 5,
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
    }, inClassroom ? 2100 : 4000);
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
        return;
      }
      isTransitioningRef.current = false;
      void voiceManager.speak(poem.lines[nextStep].hintKey);
    },
    [cancelHint, currentStep, onAdvanceStep, poem],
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
          <PaintedMotif id="lotus_flower" x={-71} y={-79} width={142} />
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
                  stroke="#ac732d"
                  strokeWidth="4"
                  className="anim-breathe"
                />
              )}
              <g className={isOpen ? 'anim-pop' : 'anim-sway'}>
                <PaintedMotif id={isOpen ? 'lotus_leaf' : 'rolled_leaf'} x={isOpen ? -61 : -35} y={-48} width={isOpen ? 122 : 70} height={92} />
              </g>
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
            <ellipse rx="46" ry="30" fill="none" stroke="#ad772e" strokeWidth="3.5" className="anim-breathe" />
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
              <rect x="-90" y="-85" width="180" height="170" fill="transparent" />
              {isTarget && (
                <ellipse
                  cx="0"
                  cy="0"
                  rx="76"
                  ry="42"
                  fill="none"
                  stroke="#ac732d"
                  strokeWidth="4.5"
                  className="anim-breathe"
                />
              )}
              <g transform={isFound ? 'rotate(-8) translate(0, 8)' : undefined}>
                <g className={isTarget ? 'anim-sway' : ''}>
                  <g transform="scale(1 .66)"><PaintedMotif id="lotus_leaf" x={-76} y={-76} width={152} /></g>
                </g>
              </g>

              {(activeDir || isFound) && (
                <text x="0" y="10" textAnchor="middle" fontSize="32" fontWeight="700"
                  fill="#fffbe9" stroke="#294f3a" strokeWidth="3" paintOrder="stroke" pointerEvents="none">
                  {DIR_NAMES[dir]}
                </text>
              )}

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
      {currentStep === 0 && <PictureHint label="点开三片嫩荷叶" count={curledOpened.filter(Boolean).length} goal={3} />}
      {currentStep === 1 && <PictureHint label="找一找莲叶间的小鱼" />}
      {activeDir && <PictureHint label={`找找${DIR_NAMES[activeDir]}边的小鱼`} count={Object.values(foundFish).filter(Boolean).length} goal={4} />}
    </div>
  );
};
