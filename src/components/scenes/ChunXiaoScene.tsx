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

  const [wipeProgress, setWipeProgress] = useState(0);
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

  // Paint initial morning window mist
  useEffect(() => {
    const canvas = mistCanvasRef.current;
    if (!canvas || mistCleared) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, 'rgba(230, 236, 230, 0.71)');
    grad.addColorStop(1, 'rgba(239, 233, 216, 0.62)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle soft cloud circles & morning droplets for visual cue
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let i = 0; i < 14; i++) {
      const cx = (i * 89 + 40) % canvas.width;
      const cy = (i * 67 + 50) % canvas.height;
      ctx.beginPath();
      ctx.arc(cx, cy, 3 + (i % 3) * 2, 0, Math.PI * 2);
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
      }
    },
    [cancelHint, onAdvanceStep],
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

    setWipeProgress(Math.min(3, Math.floor(wipedCellsRef.current.size / CLEAR_THRESHOLD * 3)));
    if (wipedCellsRef.current.size >= CLEAR_THRESHOLD) {
      setMistCleared(true);
      soundEngine.playPentatonicNote(2);
      particlesRef.current?.spawnSparkles(500, 320, '#F5CE5B');
      void advanceLine('chunxiao_1', 1);
    }
  };

  const wipeBand = (canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    for (let i = 1; i < 10; i++) {
      wipeAtClientPos(rect.left + rect.width * i / 10, rect.top + rect.height * (wipeProgress + 1) / 4);
    }
  };

  const handleMistPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundEngine.unlockAudio();
    resetIdleTimer();
    e.currentTarget.setPointerCapture(e.pointerId);
    wipingRef.current = true;
    soundEngine.playSoftTap();
    if (inClassroom) wipeBand(e.currentTarget);
    else wipeAtClientPos(e.clientX, e.clientY);
  };

  const handleMistPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!wipingRef.current) return;
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    wipeAtClientPos(e.clientX, e.clientY);
  };

  const handleMistPointerUp = () => {
    wipingRef.current = false;
  };

  const handleBirdClick = (e: React.SyntheticEvent, idx: 0 | 1 | 2, x: number, y: number) => {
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

  const handleCloudRain = (e: React.SyntheticEvent) => {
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

  const handleBlossomShake = (e: React.SyntheticEvent, x: number, y: number) => {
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
    mode: inClassroom ? 'tap' : 'swipeX',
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
          <clipPath id="windowClip">
            <rect x="118" y="124" width="772" height="342" />
          </clipPath>
        </defs>

        <image href={artworkUrl('chunxiao-window')} width="1000" height="625" preserveAspectRatio="xMidYMid slice" pointerEvents="none" />
        <g clipPath="url(#windowClip)">
          {/* Fallen Petal Carpet */}
          {petalShakes > 0 && (
            <g opacity={Math.min(1, petalShakes * 0.35)}>
              {[
                [260, 430],
                [340, 421],
                [420, 435],
                [510, 421],
                [600, 440],
                [690, 421],
                [740, 435],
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
              role="button" tabIndex={currentStep === 3 ? 0 : -1} aria-label={`轻点第${idx + 1}枝桃花`}
              onKeyDown={e => { if (activateWithKey(e)) handleBlossomShake(e, x, y); }}
              onPointerDown={(e) => handleBlossomShake(e, x, y)}
            >
              <circle cx="0" cy="0" r="72" fill="transparent" />
              {currentStep === 3 && (
                <circle
                  cx="0"
                  cy="0"
                  r="58"
                  fill="none"
                  stroke="#a87633"
                  strokeWidth="4"
                  className="anim-breathe"
                />
              )}
              <g className={currentStep === 3 ? 'anim-sway' : ''}>
                <PaintedMotif id="peach_blossom" x={-80} y={-63} width={160} height={126} />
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
              role="button" tabIndex={currentStep === 2 ? 0 : -1} aria-label="点雨云"
              onKeyDown={e => { if (activateWithKey(e)) handleCloudRain(e); }}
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
                      stroke="#a87633"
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
                <PaintedMotif id="rain_cloud" x={-76} y={-48} width={152} height={96} />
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
                role="button" tabIndex={currentStep === 1 && !awake ? 0 : -1}
                aria-label={`唤醒第${idx + 1}只黄鹂`}
                onKeyDown={e => { if (activateWithKey(e)) handleBirdClick(e, idx, x, y); }}
                onPointerDown={(e) => handleBirdClick(e, idx, x, y)}
              >
                <circle cx="0" cy="-10" r="62" fill="transparent" />
                {currentStep === 1 && !awake && (
                  <circle
                    cx="0"
                    cy="-10"
                    r="44"
                    fill="none"
                    stroke="#a87633"
                    strokeWidth="4"
                    className="anim-breathe"
                  />
                )}
                <g className={awake ? 'anim-bounce' : ''}>
                  <PaintedMotif id="oriole" x={-56} y={-58} width={112} height={100} />
                </g>
              </g>
            );
          })}
        </g>

      </svg>

      {/* Step 0 Frosted Window Mist Canvas */}
      {!mistCleared && (
        <canvas
          ref={mistCanvasRef}
          role="button" tabIndex={0} aria-label="擦开窗雾"
          onKeyDown={event => {
            if (!activateWithKey(event) || currentStep !== 0 || isTransitioningRef.current) return;
            soundEngine.unlockAudio();
            wipeBand(event.currentTarget);
          }}
          width={772}
          height={342}
          onPointerDown={handleMistPointerDown}
          onPointerMove={handleMistPointerMove}
          onPointerUp={handleMistPointerUp}
          onPointerCancel={handleMistPointerUp}
          style={{
            position: 'absolute',
            left: '11.8%',
            top: '19.84%',
            width: '77.2%',
            height: '54.72%',
            borderRadius: 0,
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
      {currentStep === 0 && <PictureHint label={inClassroom ? '点窗户，擦掉雾' : '擦一擦窗上的雾'} count={wipeProgress} goal={3} gesture={inClassroom ? 'tap' : 'across'} />}
      {currentStep === 1 && <PictureHint label="叫醒三只黄鹂" count={birdsAwake.filter(Boolean).length} goal={3} />}
      {currentStep === 2 && <PictureHint label="点两下雨云" count={rainTaps} goal={2} />}
      {currentStep === 3 && <PictureHint label="轻点三下桃花枝" count={petalShakes} goal={3} />}
    </div>
  );
};
