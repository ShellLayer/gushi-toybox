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
import { clientToSvgPoint } from '../../utils/svgPoint';
import { IdleHintHand } from '../IdleHintHand';
import { ParticleCanvas, type ParticleCanvasHandle } from '../ParticleCanvas';

interface NoteBubble {
  id: number;
  x: number;
  y: number;
  color: string;
}

export const YongEScene: React.FC<PoemSceneProps> = ({
  currentStep,
  onAdvanceStep,
  onPoemFinish,
  replaySignal,
}) => {
  const poem = POEMS.yonge;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const particlesRef = useRef<ParticleCanvasHandle | null>(null);

  const [reedsFound, setReedsFound] = useState<[boolean, boolean, boolean]>([currentStep > 0, currentStep > 0, currentStep > 0]);
  const [singing, setSinging] = useState(false);
  const [noteBubbles, setNoteBubbles] = useState<NoteBubble[]>([]);
  const [floatProgress, setFloatProgress] = useState(currentStep > 2 ? 180 : 0); // 0..180
  const [paddleCount, setPaddleCount] = useState(0); // 0..3
  const [cloudBounce, setCloudBounce] = useState<number | null>(null);
  const [idleVisible, setIdleVisible] = useState(false);

  const isTransitioningRef = useRef(false);
  const mountedRef = useRef(true);
  const lastSwipePointRef = useRef<{ x: number; y: number } | null>(null);
  const neckStartRef = useRef<{ x: number; y: number } | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  const resetIdleTimer = useCallback(() => {
    setIdleVisible(false);
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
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
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, [currentStep, resetIdleTimer]);

  const cancelHint = useSceneNarration(poem, currentStep, replaySignal, isTransitioningRef, onPoemFinish);

  const advanceWithVoice = useCallback(
    async (lineKey: 'yonge_1' | 'yonge_2' | 'yonge_3' | 'yonge_4', nextStep: number) => {
      if (isTransitioningRef.current) return;
      isTransitioningRef.current = true;
      cancelHint();
      setIdleVisible(false);
      await voiceManager.speak(lineKey);
      if (!mountedRef.current) return;

      onAdvanceStep(nextStep);
      isTransitioningRef.current = false;

      if (nextStep === 1) {
        void voiceManager.speak('yonge_hint_2');
      } else if (nextStep === 2) {
        void voiceManager.speak('yonge_hint_3');
      } else if (nextStep === 3) {
        void voiceManager.speak('yonge_hint_4');
      } else if (nextStep === 4) {
        isTransitioningRef.current = true;
        soundEngine.playCelebration();
        particlesRef.current?.spawnConfetti(500, 260, 34);
      }
    },
    [cancelHint, onAdvanceStep],
  );

  const handleReedClick = (e: React.SyntheticEvent, idx: 0 | 1 | 2, x: number, y: number) => {
    e.stopPropagation();
    soundEngine.unlockAudio();
    resetIdleTimer();
    if (currentStep !== 0 || isTransitioningRef.current) {
      soundEngine.playGooseHonk();
      particlesRef.current?.spawnRipple(x, y + 25);
      return;
    }
    if (reedsFound[idx]) {
      soundEngine.playGooseHonk();
      particlesRef.current?.spawnRipple(x, y + 25);
      return;
    }

    const nextFound: [boolean, boolean, boolean] = [...reedsFound] as [boolean, boolean, boolean];
    nextFound[idx] = true;
    setReedsFound(nextFound);
    soundEngine.playGooseHonk();
    particlesRef.current?.spawnSplash(x, y + 25);
    particlesRef.current?.spawnSparkles(x, y - 35);

    if (nextFound.every(Boolean)) {
      void advanceWithVoice('yonge_1', 1);
    }
  };

  const triggerSing = useCallback(() => {
    if (currentStep !== 1 || isTransitioningRef.current || singing) return;
    setSinging(true);
    soundEngine.playGooseHonk();
    particlesRef.current?.spawnNoteBubbles(435, 290, 7);
    setNoteBubbles([
      { id: 1, x: 345, y: 270, color: '#F29398' },
      { id: 2, x: 405, y: 235, color: '#F5CE5B' },
      { id: 3, x: 472, y: 225, color: '#74C0BC' },
      { id: 4, x: 535, y: 250, color: '#5E9A78' },
      { id: 5, x: 585, y: 290, color: '#E56B55' },
    ]);
    void advanceWithVoice('yonge_2', 2);
  }, [advanceWithVoice, currentStep, singing]);

  const handleNeckPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    soundEngine.unlockAudio();
    resetIdleTimer();
    if (currentStep !== 1) {
      soundEngine.playGooseHonk();
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    neckStartRef.current = clientToSvgPoint(svgRef.current, e.clientX, e.clientY);
  };

  const handleNeckPointerMove = (e: React.PointerEvent) => {
    if (currentStep !== 1 || !neckStartRef.current) return;
    const pt = clientToSvgPoint(svgRef.current, e.clientX, e.clientY);
    if (neckStartRef.current.y - pt.y > 20) {
      neckStartRef.current = null;
      triggerSing();
    }
  };

  const handleNeckPointerUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (currentStep === 1 && neckStartRef.current) {
      neckStartRef.current = null;
      triggerSing();
    }
  };

  const addFloatProgress = useCallback(
    (amount: number, x: number, y: number) => {
      if (currentStep !== 2 || isTransitioningRef.current) return;
      particlesRef.current?.spawnRipple(x, y, '#FFFFFF');
      setFloatProgress((prev) => {
        const next = Math.min(180, prev + amount);
        if (prev < 180 && next >= 180) {
          soundEngine.playWaterSplash();
          particlesRef.current?.spawnSplash(485, 455);
          void advanceWithVoice('yonge_3', 3);
        }
        return next;
      });
    },
    [advanceWithVoice, currentStep],
  );

  const handleFootPaddle = useCallback(
    (x = 500, y = 490) => {
      soundEngine.unlockAudio();
      resetIdleTimer();
      if (currentStep !== 3 || isTransitioningRef.current) {
        soundEngine.playWaterSplash();
        particlesRef.current?.spawnSplash(x, y);
        return;
      }
      soundEngine.playWaterSplash();
      particlesRef.current?.spawnSplash(x, y);
      setPaddleCount((prev) => {
        const next = Math.min(3, prev + 1);
        if (next >= 3) {
          void advanceWithVoice('yonge_4', 4);
        }
        return next;
      });
    },
    [advanceWithVoice, currentStep, resetIdleTimer],
  );

  const handlePondPointerDown = (e: React.PointerEvent) => {
    soundEngine.unlockAudio();
    resetIdleTimer();
    const pt = clientToSvgPoint(svgRef.current, e.clientX, e.clientY);
    lastSwipePointRef.current = pt;

    if (currentStep === 2 && !isTransitioningRef.current) {
      soundEngine.playWaterSplash();
      addFloatProgress(64, pt.x, pt.y);
    } else if (currentStep === 3 && !isTransitioningRef.current && pt.y > 395) {
      handleFootPaddle(pt.x, pt.y);
    } else {
      soundEngine.playWaterSplash();
      particlesRef.current?.spawnRipple(pt.x, pt.y);
    }
  };

  const handlePondPointerMove = (e: React.PointerEvent) => {
    if (currentStep !== 2 || !lastSwipePointRef.current || isTransitioningRef.current) return;
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    const pt = clientToSvgPoint(svgRef.current, e.clientX, e.clientY);
    const dist = Math.hypot(
      pt.x - lastSwipePointRef.current.x,
      pt.y - lastSwipePointRef.current.y,
    );
    if (dist > 14) {
      lastSwipePointRef.current = pt;
      if (Math.random() < 0.25) soundEngine.playPentatonicNote();
      addFloatProgress(dist * 0.85, pt.x, pt.y);
    }
  };

  const handlePondPointerUp = () => {
    lastSwipePointRef.current = null;
  };

  const handlePopBubble = (e: React.PointerEvent, bubble: NoteBubble, idx: number) => {
    e.stopPropagation();
    soundEngine.unlockAudio();
    soundEngine.playBubblePop();
    soundEngine.playPentatonicNote(idx);
    particlesRef.current?.spawnSparkles(bubble.x, bubble.y, bubble.color);
    setNoteBubbles((prev) => prev.filter((b) => b.id !== bubble.id));
  };

  const handleCloudClick = (e: React.PointerEvent, idx: number, x: number, y: number) => {
    e.stopPropagation();
    soundEngine.unlockAudio();
    soundEngine.playPentatonicNote(idx + 2);
    particlesRef.current?.spawnSparkles(x, y, '#FFFDF7');
    setCloudBounce(idx);
    window.setTimeout(() => setCloudBounce(null), 380);
  };

  const leadGooseX = currentStep < 3 ? 490 : 490 + paddleCount * 74;
  const floatBobY = currentStep >= 2 ? Math.sin((floatProgress / 180) * Math.PI * 3.5) * 9 : 0;

  let hintPos: { x: number; y: number; mode: 'tap' | 'swipeX' | 'swipeUp' } = {
    x: 225,
    y: 410,
    mode: 'tap',
  };
  if (currentStep === 0) {
    const firstMissing = reedsFound.findIndex((v) => !v);
    const reedCoords = [
      { x: 225, y: 410 },
      { x: 500, y: 392 },
      { x: 755, y: 415 },
    ];
    const target = reedCoords[firstMissing >= 0 ? firstMissing : 0];
    hintPos = { x: target.x, y: target.y, mode: 'tap' };
  } else if (currentStep === 1) {
    hintPos = { x: 446, y: 318, mode: inClassroom ? 'tap' : 'swipeUp' };
  } else if (currentStep === 2) {
    hintPos = { x: 500, y: 515, mode: inClassroom ? 'tap' : 'swipeX' };
  } else if (currentStep === 3) {
    hintPos = { x: leadGooseX - 4, y: 486, mode: 'tap' };
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <svg
        ref={svgRef}
        viewBox="0 0 1000 625"
        className="stage-svg"
        onPointerDown={handlePondPointerDown}
        onPointerMove={handlePondPointerMove}
        onPointerUp={handlePondPointerUp}
        onPointerCancel={handlePondPointerUp}
      >
        <image href={artworkUrl('yonge')} width="1000" height="625" preserveAspectRatio="xMidYMid slice" pointerEvents="none" />

        {/* Interactive Fluffy Clouds */}
        <g
          transform={`translate(215, 165) scale(${cloudBounce === 0 ? 1.12 : 1})`}
          className="clickable-target"
          onPointerDown={(e) => handleCloudClick(e, 0, 215, 165)}
        >
          <circle cx="0" cy="0" r="52" fill="transparent" />
          <PaintedMotif id="rain_cloud" x={-50} y={-30} width={100} height={60} />
        </g>
        <g
          transform={`translate(730, 175) scale(${cloudBounce === 1 ? 1.12 : 1})`}
          className="clickable-target"
          onPointerDown={(e) => handleCloudClick(e, 1, 730, 175)}
        >
          <circle cx="0" cy="0" r="52" fill="transparent" />
          <PaintedMotif id="rain_cloud" x={-50} y={-30} width={100} height={60} />
        </g>

        {/* Water Shimmer Ribbons */}
        <g opacity={currentStep === 2 ? 0.92 : 0.42} style={{ pointerEvents: 'none' }}>
          <path
            d="M170 495 Q290 475 410 495 T650 495 T840 495"
            fill="none"
            stroke="#FFFDF7"
            strokeWidth={currentStep === 2 ? 6 : 3.5}
            strokeDasharray={currentStep === 2 ? '18 14' : 'none'}
            strokeLinecap="round"
          />
          <path
            d="M230 545 Q360 528 500 545 T770 545"
            fill="none"
            stroke="#DFF6F2"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </g>

        {/* Blooming Pink Lotus on Right */}
        <g
          transform={`translate(845, 445) scale(${currentStep >= 3 ? 1.15 : 0.95})`}
          className="clickable-target"
          onPointerDown={(e) => {
            e.stopPropagation();
            soundEngine.unlockAudio();
            soundEngine.playWaterSplash();
            particlesRef.current?.spawnSparkles(845, 425, '#F29398');
          }}
        >
          <circle cx="0" cy="0" r="56" fill="transparent" />
          <PaintedMotif id="lotus_flower" x={-58} y={-58} width={116} />
        </g>

        {/* Companion Left Goose (appears once reed 0 found) */}
        {reedsFound[0] && currentStep !== 1 && (
          <g transform={`translate(225, ${432 + floatBobY})`}>
            <g className="anim-pop">
              <ellipse cx="0" cy="22" rx="46" ry="11" fill="#FFFDF7" opacity="0.45" />
              <PaintedMotif id="goose" x={-61} y={-68} width={122} height={104} />
            </g>
          </g>
        )}

        {/* Companion Right Goose (appears once reed 2 found) */}
        {reedsFound[2] && currentStep !== 1 && (
          <g transform={`translate(735, ${435 - floatBobY}) scale(-0.78, 0.78)`}>
            <g className="anim-pop">
              <ellipse cx="0" cy="22" rx="46" ry="11" fill="#FFFDF7" opacity="0.45" />
              <PaintedMotif id="goose" x={-72} y={-79} width={144} height={126} />
            </g>
          </g>
        )}

        {/* Lead Center Goose (appears once reed 1 found, or during steps >= 1) */}
        {(reedsFound[1] || currentStep >= 1) && (
          <g
            transform={`translate(${leadGooseX}, ${424 + floatBobY})`}
            style={{ transition: 'transform 0.55s cubic-bezier(0.34, 1.4, 0.64, 1)' }}
          >
            {/* Water shadow ring */}
            <ellipse cx="0" cy="40" rx="68" ry="16" fill="#FFFDF7" opacity="0.42" />

            <g pointerEvents="none" transform={`scale(${currentStep === 1 ? '-1.5 1.5' : '-1 1'}) rotate(${singing ? -6 : paddleCount % 2 ? 3 : 0})`}>
              <PaintedMotif id="goose" x={-88} y={-104} width={176} height={185} />
            </g>

            <g
              className="clickable-target"
              role="button" tabIndex={currentStep === 3 ? 0 : -1} aria-label="点白鹅的红掌"
              onKeyDown={e => { if (activateWithKey(e)) handleFootPaddle(leadGooseX, 490); }}
              style={{ pointerEvents: currentStep === 3 ? 'auto' : 'none' }}
              onPointerDown={(e) => {
                e.stopPropagation();
                handleFootPaddle(leadGooseX, 490);
              }}
            >
              <circle cx="-4" cy="60" r="72" fill="transparent" />
              {currentStep === 3 && (
                <ellipse
                  cx="-4"
                  cy="62"
                  rx="48"
                  ry="20"
                  fill="none"
                  stroke="#E56B55"
                  strokeWidth="3.5"
                  strokeDasharray="8 6"
                  className="anim-breathe"
                />
              )}
            </g>

            {/* Arched Neck & Singing Head */}
            <g
              className="clickable-target"
              style={{ pointerEvents: currentStep === 1 ? 'auto' : 'none' }}
              role="button" tabIndex={currentStep === 1 ? 0 : -1} aria-label="轻抚白鹅的长颈"
              onKeyDown={e => { if (activateWithKey(e)) triggerSing(); }}
              onPointerDown={handleNeckPointerDown}
              onPointerMove={handleNeckPointerMove}
              onPointerUp={handleNeckPointerUp}
              onPointerCancel={() => { neckStartRef.current = null; }}
            >
              <circle cx="-39" cy="-54" r="99" fill="transparent" />
              {currentStep === 1 && !singing && (
                <ellipse
                  cx="-42"
                  cy="-63"
                  rx="59"
                  ry="78"
                  fill="none"
                  stroke="#a87633"
                  strokeWidth="4"
                  strokeDasharray="10 8"
                  className="anim-breathe"
                />
              )}
            </g>
          </g>
        )}

        {/* Step 0: 3 Reeds hiding the geese */}
        {[
          { idx: 0 as const, x: 225, y: 410 },
          { idx: 1 as const, x: 500, y: 392 },
          { idx: 2 as const, x: 755, y: 415 },
        ].map(({ idx, x, y }) => {
          const opened = reedsFound[idx];
          return (
            <g
              key={idx}
              transform={`translate(${x}, ${y})`}
              className="clickable-target"
              style={{ pointerEvents: currentStep === 0 && !opened ? 'auto' : 'none' }}
              role="button" tabIndex={currentStep === 0 && !opened ? 0 : -1}
              aria-label={`拨开第${idx + 1}丛芦苇`}
              onKeyDown={e => { if (activateWithKey(e)) handleReedClick(e, idx, x, y); }}
              onPointerDown={(e) => handleReedClick(e, idx, x, y)}
            >
              <circle cx="0" cy="-10" r="68" fill="transparent" />
              {currentStep === 0 && !opened && (
                <circle
                  cx="0"
                  cy="-15"
                  r="48"
                  fill="none"
                  stroke="#a87633"
                  strokeWidth="3.5"
                  className="anim-breathe"
                />
              )}
              <g
                transform={opened ? 'translate(-44, 18) scale(0.76)' : 'translate(0, 0)'}
                style={{ transition: 'transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
              >
                <PaintedMotif id="reed" x={-64} y={-88} width={128} height={136} />
              </g>
            </g>
          );
        })}

        {/* Poppable Music Note Bubbles */}
        {noteBubbles.map((b, idx) => (
          <g
            key={b.id}
            transform={`translate(${b.x}, ${b.y})`}
            className="clickable-target"
            onPointerDown={(e) => handlePopBubble(e, b, idx)}
          >
            <g className="anim-float">
              <circle cx="0" cy="0" r="38" fill="transparent" />
              <circle cx="0" cy="0" r="24" fill={b.color} opacity="0.28" stroke={b.color} strokeWidth="3" />
              <circle cx="-4" cy="6" r="6" fill={b.color} />
              <path d="M2 6 L2 -10 L12 -7" stroke={b.color} strokeWidth="3.5" fill="none" strokeLinecap="round" />
            </g>
          </g>
        ))}

        {currentStep === 2 && <rect x="150" y="450" width="660" height="90" fill="transparent" role="button"
          tabIndex={0} aria-label="划动池水" onKeyDown={e => { if (activateWithKey(e)) addFloatProgress(64, 500, 490); }} />}

        <IdleHintHand
          visible={idleVisible && currentStep < 4}
          x={hintPos.x}
          y={hintPos.y}
          mode={hintPos.mode}
        />
      </svg>

      <ParticleCanvas ref={particlesRef} />
      {currentStep === 0 && <PictureHint label="拨开芦苇，找三只白鹅" count={reedsFound.filter(Boolean).length} goal={3} />}
      {currentStep === 1 && <PictureHint label={inClassroom ? '点白鹅的长颈' : '向上摸一摸白鹅的长颈'} gesture={inClassroom ? 'tap' : 'up'} />}
      {currentStep === 2 && <PictureHint label={inClassroom ? '点点水面' : '划一划水面'} count={Math.floor(floatProgress / 60)} goal={3} gesture={inClassroom ? 'tap' : 'across'} />}
      {currentStep === 3 && <PictureHint label="轻拍三下红脚掌" count={paddleCount} goal={3} />}
    </div>
  );
};
