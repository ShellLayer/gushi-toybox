import { artworkUrl } from '../../utils/assetUrls';
import { useSceneNarration } from './useSceneNarration';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { POEMS } from '../../data/poems';
import { soundEngine } from '../../audio/soundEngine';
import { voiceManager } from '../../audio/voiceManager';
import type { PoemSceneProps } from '../../types';
import { IdleHintHand } from '../IdleHintHand';
import { ParticleCanvas, type ParticleCanvasHandle } from '../ParticleCanvas';

const GRID_COLS = 16;
const GRID_ROWS = 10;
const TOTAL_CELLS = GRID_COLS * GRID_ROWS;
const CLEAR_THRESHOLD = Math.floor(TOTAL_CELLS * 0.36);

export const ChunXiaoScene: React.FC<PoemSceneProps> = ({
  currentStep,
  onAdvanceStep,
  onPoemFinish,
  replaySignal,
}) => {
  const poem = POEMS.chunxiao;
  const particlesRef = useRef<ParticleCanvasHandle | null>(null);
  const mistCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wipedCellsRef = useRef<Set<number>>(new Set());
  const wipingRef = useRef(false);

  const [mistCleared, setMistCleared] = useState(currentStep > 0);
  const [birdsAwake, setBirdsAwake] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [rainTaps, setRainTaps] = useState(0); // 0..2
  const [isRaining, setIsRaining] = useState(false);
  const [petalShakes, setPetalShakes] = useState(0); // 0..3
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

  // Paint initial morning window mist
  useEffect(() => {
    const canvas = mistCanvasRef.current;
    if (!canvas || mistCleared) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, 'rgba(232, 242, 246, 0.90)');
    grad.addColorStop(1, 'rgba(245, 243, 234, 0.86)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle soft cloud circles & morning droplets for visual cue
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    for (let i = 0; i < 14; i++) {
      const cx = (i * 89 + 40) % canvas.width;
      const cy = (i * 67 + 50) % canvas.height;
      ctx.beginPath();
      ctx.arc(cx, cy, 38 + (i % 3) * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [mistCleared]);

  const advanceLine = useCallback(
    async (
      voiceKey: 'chunxiao_1' | 'chunxiao_2' | 'chunxiao_3' | 'chunxiao_4',
      nextStep: number,
    ) => {
      if (isTransitioningRef.current) return;
      isTransitioningRef.current = true;
      cancelHint();
      setIdleVisible(false);
      await voiceManager.speak(voiceKey);
      if (!mountedRef.current) return;

      onAdvanceStep(nextStep);
      isTransitioningRef.current = false;

      if (nextStep === 1) {
        void voiceManager.speak('chunxiao_hint_2');
      } else if (nextStep === 2) {
        void voiceManager.speak('chunxiao_hint_3');
      } else if (nextStep === 3) {
        void voiceManager.speak('chunxiao_hint_4');
      } else if (nextStep === 4) {
        isTransitioningRef.current = true;
        soundEngine.playCelebration();
        particlesRef.current?.spawnConfetti(500, 260, 36);
        await voiceManager.speak('chunxiao_full');
        if (mountedRef.current) {
          onPoemFinish();
        }
      }
    },
    [cancelHint, onAdvanceStep, onPoemFinish],
  );

  const wipeAtClientPos = (clientX: number, clientY: number) => {
    const canvas = mistCanvasRef.current;
    if (!canvas || mistCleared || currentStep !== 0 || isTransitioningRef.current) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const cx = ((clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((clientY - rect.top) / rect.height) * canvas.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const brushRadius = 56;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const rg = ctx.createRadialGradient(cx, cy, brushRadius * 0.35, cx, cy, brushRadius);
    rg.addColorStop(0, 'rgba(0,0,0,1)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, brushRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Mark grid cells within brush radius
    const cellW = canvas.width / GRID_COLS;
    const cellH = canvas.height / GRID_ROWS;
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const cellCenterX = (c + 0.5) * cellW;
        const cellCenterY = (r + 0.5) * cellH;
        if (Math.hypot(cellCenterX - cx, cellCenterY - cy) <= brushRadius * 0.95) {
          wipedCellsRef.current.add(r * GRID_COLS + c);
        }
      }
    }

    if (wipedCellsRef.current.size >= CLEAR_THRESHOLD) {
      setMistCleared(true);
      soundEngine.playPentatonicNote(2);
      particlesRef.current?.spawnSparkles(500, 320, '#F5CE5B');
      void advanceLine('chunxiao_1', 1);
    }
  };

  const handleMistPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundEngine.unlockAudio();
    resetIdleTimer();
    wipingRef.current = true;
    soundEngine.playSoftTap();
    wipeAtClientPos(e.clientX, e.clientY);
  };

  const handleMistPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!wipingRef.current) return;
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    wipeAtClientPos(e.clientX, e.clientY);
  };

  const handleMistPointerUp = () => {
    wipingRef.current = false;
  };

  const handleBirdClick = (e: React.PointerEvent, idx: 0 | 1 | 2, x: number, y: number) => {
    e.stopPropagation();
    soundEngine.unlockAudio();
    resetIdleTimer();
    if (currentStep !== 1 || isTransitioningRef.current) {
      soundEngine.playBirdChirp();
      particlesRef.current?.spawnNoteBubbles(x, y - 24, 3);
      return;
    }
    if (birdsAwake[idx]) {
      soundEngine.playBirdChirp();
      particlesRef.current?.spawnNoteBubbles(x, y - 24, 4);
      return;
    }

    const next: [boolean, boolean, boolean] = [...birdsAwake] as [boolean, boolean, boolean];
    next[idx] = true;
    setBirdsAwake(next);
    soundEngine.playBirdChirp();
    particlesRef.current?.spawnNoteBubbles(x, y - 28, 5);
    particlesRef.current?.spawnSparkles(x, y - 10, '#F5CE5B');

    if (next.every(Boolean)) {
      void advanceLine('chunxiao_2', 2);
    }
  };

  const handleCloudRain = (e: React.PointerEvent) => {
    e.stopPropagation();
    soundEngine.unlockAudio();
    resetIdleTimer();
    soundEngine.playWindRain();
    setIsRaining(true);
    particlesRef.current?.spawnRipple(500, 260, '#BEEAE6');
    window.setTimeout(() => {
      if (mountedRef.current) setIsRaining(false);
    }, 1150);

    if (currentStep !== 2 || isTransitioningRef.current) return;
    setRainTaps((prev) => {
      const next = Math.min(2, prev + 1);
      if (next >= 2) {
        void advanceLine('chunxiao_3', 3);
      }
      return next;
    });
  };

  const handleBlossomShake = (e: React.PointerEvent, x: number, y: number) => {
    e.stopPropagation();
    soundEngine.unlockAudio();
    resetIdleTimer();
    soundEngine.playPentatonicNote(petalShakes + 1);
    particlesRef.current?.spawnPetals(x, y, 18);

    if (currentStep !== 3 || isTransitioningRef.current) return;
    setPetalShakes((prev) => {
      const next = Math.min(3, prev + 1);
      if (next >= 3) {
        void advanceLine('chunxiao_4', 4);
      }
      return next;
    });
  };

  let hintPos: { x: number; y: number; mode: 'tap' | 'swipeX' | 'swipeUp' } = {
    x: 500,
    y: 330,
    mode: 'swipeX',
  };
  if (currentStep === 1) {
    const first = birdsAwake.findIndex((v) => !v);
    const coords = [
      { x: 305, y: 355 },
      { x: 500, y: 325 },
      { x: 695, y: 355 },
    ];
    const target = coords[first >= 0 ? first : 0];
    hintPos = { x: target.x, y: target.y, mode: 'tap' };
  } else if (currentStep === 2) {
    hintPos = { x: 500, y: 215, mode: 'tap' };
  } else if (currentStep === 3) {
    hintPos = { x: 360, y: 255, mode: 'tap' };
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <svg
        viewBox="0 0 1000 625"
        className="stage-svg"
        onPointerDown={() => {
          soundEngine.unlockAudio();
          soundEngine.playSoftTap();
          resetIdleTimer();
        }}
      >
        <defs>
          <linearGradient id="cxWall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FAF1DF" />
            <stop offset="100%" stopColor="#EEDEC1" />
          </linearGradient>
          <clipPath id="windowClip">
            <rect x="175" y="130" width="650" height="425" rx="18" />
          </clipPath>
        </defs>

        {/* Warm Room Wall */}
        <rect width="1000" height="625" fill="url(#cxWall)" />

        {/* Outside Spring Garden inside Window Clip */}
        <g clipPath="url(#windowClip)">
          <image href={artworkUrl('chunxiao')} x="175" y="130" width="650" height="425" preserveAspectRatio="xMidYMid slice" pointerEvents="none" />

          {/* Warm Morning Sunbeams */}
          {mistCleared && (
            <g opacity="0.48" style={{ pointerEvents: 'none' }}>
              <circle cx="745" cy="190" r="44" fill="#F5CE5B" />
              <polygon points="710,200 260,555 440,555" fill="#FFF8D8" opacity="0.55" />
            </g>
          )}

          {/* Pastel Rainbow after Rain */}
          {currentStep >= 3 && (
            <g opacity="0.72" className="anim-pop" style={{ pointerEvents: 'none' }}>
              <path d="M235 445 A270 220 0 0 1 765 445" fill="none" stroke="#F29398" strokeWidth="10" />
              <path d="M248 445 A257 207 0 0 1 752 445" fill="none" stroke="#F5CE5B" strokeWidth="10" />
              <path d="M261 445 A244 194 0 0 1 739 445" fill="none" stroke="#74C0BC" strokeWidth="10" />
            </g>
          )}

          {/* Fallen Petal Carpet */}
          {petalShakes > 0 && (
            <g opacity={Math.min(1, petalShakes * 0.35)}>
              {[
                [260, 505],
                [340, 490],
                [420, 515],
                [510, 495],
                [600, 520],
                [690, 495],
                [740, 515],
              ].map(([px, py], idx) => (
                <ellipse
                  key={idx}
                  cx={px}
                  cy={py}
                  rx="11"
                  ry="6"
                  fill={idx % 2 === 0 ? '#F29398' : '#F8C6CA'}
                />
              ))}
            </g>
          )}

          {/* Peach Tree Branch */}
          <path
            d="M175 375 Q360 365 500 340 Q650 315 825 355"
            stroke="#8B684E"
            strokeWidth="16"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M350 362 Q355 290 385 245 M615 335 Q635 280 655 242"
            stroke="#8B684E"
            strokeWidth="10"
            fill="none"
            strokeLinecap="round"
          />

          {/* Peach Blossom Clusters (Interactive in Step 3) */}
          {[
            { x: 365, y: 255 },
            { x: 645, y: 250 },
          ].map(({ x, y }, idx) => (
            <g
              key={idx}
              transform={`translate(${x}, ${y})`}
              className="clickable-target"
              style={{ pointerEvents: currentStep >= 3 ? 'auto' : 'none' }}
              onPointerDown={(e) => handleBlossomShake(e, x, y)}
            >
              <circle cx="0" cy="0" r="72" fill="transparent" />
              {currentStep === 3 && (
                <circle
                  cx="0"
                  cy="0"
                  r="58"
                  fill="none"
                  stroke="#F5CE5B"
                  strokeWidth="4"
                  className="anim-breathe"
                />
              )}
              <g className={currentStep === 3 ? 'anim-sway' : ''}>
                {[
                  [-24, 10, 0.9],
                  [16, -12, 1],
                  [26, 16, 0.82],
                  [-4, -20, 0.86],
                ].map(([bx, by, sc], bIdx) => (
                  <g key={bIdx} transform={`translate(${bx}, ${by}) scale(${sc})`}>
                    {[0, 72, 144, 216, 288].map((deg) => (
                      <ellipse
                        key={deg}
                        cx="0"
                        cy="-12"
                        rx="8"
                        ry="12"
                        fill={bIdx % 2 === 0 ? '#F7B2B7' : '#F29398'}
                        transform={`rotate(${deg})`}
                      />
                    ))}
                    <circle cx="0" cy="0" r="5" fill="#F5CE5B" />
                  </g>
                ))}
              </g>
            </g>
          ))}

          {/* Raindrops when raining */}
          {isRaining && (
            <g stroke="#74C0BC" strokeWidth="3.5" strokeLinecap="round" opacity="0.82" style={{ pointerEvents: 'none' }}>
              {[280, 345, 415, 485, 555, 625, 695].map((rx, idx) => (
                <line
                  key={rx}
                  x1={rx}
                  y1={245 + (idx % 2) * 28}
                  x2={rx - 18}
                  y2={315 + (idx % 2) * 28}
                />
              ))}
            </g>
          )}

          {/* Friendly Spring Raincloud (Step 2) */}
          {currentStep >= 2 && (
            <g
              transform="translate(500, 210)"
              className="clickable-target"
              onPointerDown={handleCloudRain}
            >
              <g className="anim-pop">
                <circle cx="0" cy="0" r="76" fill="transparent" />
                {currentStep === 2 && (
                  <>
                    <ellipse
                      cx="0"
                      cy="0"
                      rx="76"
                      ry="44"
                      fill="none"
                      stroke="#F5CE5B"
                      strokeWidth="4"
                      className="anim-breathe"
                    />
                    {[0, 1].map((dotIdx) => (
                      <circle
                        key={dotIdx}
                        cx={(dotIdx - 0.5) * 26}
                        cy="54"
                        r="6"
                        fill={dotIdx < rainTaps ? '#74C0BC' : 'rgba(255,253,247,0.75)'}
                        stroke="#FFFDF7"
                        strokeWidth="2"
                      />
                    ))}
                  </>
                )}
                <ellipse cx="0" cy="12" rx="64" ry="26" fill="#DCECF2" />
                <circle cx="-26" cy="-2" r="26" fill="#EBF4F7" />
                <circle cx="6" cy="-10" r="30" fill="#F4FAFC" />
                <circle cx="34" cy="2" r="22" fill="#EBF4F7" />
                <circle cx="-12" cy="4" r="3.2" fill="#4A3E35" />
                <circle cx="14" cy="4" r="3.2" fill="#4A3E35" />
                <path d="M-4 12 Q3 18 10 12" fill="none" stroke="#4A3E35" strokeWidth="2.6" strokeLinecap="round" />
              </g>
            </g>
          )}

          {/* 3 Cute Yellow Orioles on Branch */}
          {[
            { idx: 0 as const, x: 305, y: 355 },
            { idx: 1 as const, x: 500, y: 325 },
            { idx: 2 as const, x: 695, y: 355 },
          ].map(({ idx, x, y }) => {
            const awake = birdsAwake[idx];
            return (
              <g
                key={idx}
                transform={`translate(${x}, ${y})`}
                className="clickable-target"
                style={{ pointerEvents: currentStep === 1 || currentStep >= 4 ? 'auto' : 'none' }}
                onPointerDown={(e) => handleBirdClick(e, idx, x, y)}
              >
                <circle cx="0" cy="-10" r="62" fill="transparent" />
                {currentStep === 1 && !awake && (
                  <circle
                    cx="0"
                    cy="-10"
                    r="44"
                    fill="none"
                    stroke="#F5CE5B"
                    strokeWidth="4"
                    className="anim-breathe"
                  />
                )}
                <g className={awake ? 'anim-bounce' : ''}>
                  <ellipse cx="0" cy="-8" rx="22" ry="18" fill="#F5CE5B" />
                  <circle cx="-8" cy="-24" r="14" fill="#F5CE5B" />
                  <path d="M4 -14 Q22 -22 24 -4 Q12 4 0 -2 Z" fill="#E5B339" />
                  <path d="M-21 -24 L-31 -20 L-20 -17 Z" fill="#E56B55" />
                  {awake ? (
                    <circle cx="-12" cy="-26" r="3" fill="#3D342C" />
                  ) : (
                    <>
                      <path d="M-16 -26 Q-12 -22 -8 -26" fill="none" stroke="#3D342C" strokeWidth="2.4" strokeLinecap="round" />
                      <text x="12" y="-36" fill="#6C8B9E" fontSize="16" fontWeight="800">
                        z
                      </text>
                    </>
                  )}
                  <circle cx="-6" cy="-21" r="3.8" fill="#F29398" opacity="0.65" />
                </g>
              </g>
            );
          })}
        </g>

        {/* Classical Wooden Lattice Window Frame */}
        <g style={{ pointerEvents: 'none' }}>
          <rect
            x="175"
            y="130"
            width="650"
            height="425"
            rx="18"
            fill="none"
            stroke="#9B714E"
            strokeWidth="16"
          />
          <line x1="175" y1="560" x2="825" y2="560" stroke="#855E3E" strokeWidth="18" strokeLinecap="round" />
        </g>
      </svg>

      {/* Step 0 Frosted Window Mist Canvas */}
      {!mistCleared && (
        <canvas
          ref={mistCanvasRef}
          width={650}
          height={425}
          onPointerDown={handleMistPointerDown}
          onPointerMove={handleMistPointerMove}
          onPointerUp={handleMistPointerUp}
          onPointerCancel={handleMistPointerUp}
          style={{
            position: 'absolute',
            left: '17.5%',
            top: '20.8%',
            width: '65%',
            height: '68%',
            borderRadius: 16,
            zIndex: 18,
            touchAction: 'none',
            pointerEvents: currentStep === 0 ? 'auto' : 'none',
            cursor: 'grab',
          }}
        />
      )}

      {/* Idle Hint Layer sits above mist canvas so Step 0 swipe hint stays visible */}
      <svg
        viewBox="0 0 1000 625"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 21,
        }}
      >
        <IdleHintHand
          visible={idleVisible && currentStep < 4}
          x={hintPos.x}
          y={hintPos.y}
          mode={hintPos.mode}
        />
      </svg>

      <ParticleCanvas ref={particlesRef} />
    </div>
  );
};
