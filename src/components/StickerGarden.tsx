import { artworkUrl } from '../utils/assetUrls';
import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Home, LockKeyhole, Volume2 } from 'lucide-react';
import { POEMS, STICKERS, STICKER_LIST } from '../data/poems';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import type { PlacedSticker, ProgressState, StickerId } from '../types';
import { clientToSvgPoint } from '../utils/svgPoint';
import { ParticleCanvas, type ParticleCanvasHandle } from './ParticleCanvas';
import { StickerArt } from './StickerArt';

interface StickerGardenProps {
  progress: ProgressState;
  onUpdatePlaced: (item: PlacedSticker, action: 'add' | 'move') => void;
  onBackHome: () => void;
}

export const StickerGarden: React.FC<StickerGardenProps> = ({
  progress,
  onUpdatePlaced,
  onBackHome,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const particlesRef = useRef<ParticleCanvasHandle | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);
  const [pageSize, setPageSize] = useState(6);
  const [trayIndex, setTrayIndex] = useState(() => {
    const lastUnlocked = progress.unlockedStickers.at(-1);
    return Math.max(0, STICKER_LIST.findIndex((sticker) => sticker.id === lastUnlocked));
  });
  const firstSticker = Math.floor(trayIndex / pageSize) * pageSize;
  const pageCount = Math.ceil(STICKER_LIST.length / pageSize);
  const currentPage = Math.floor(firstSticker / pageSize) + 1;

  const [bouncingId, setBouncingId] = useState<string | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    instanceId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    void voiceManager.speak('garden_welcome');
    return () => {
      voiceManager.stopSpeech();
    };
  }, []);

  useEffect(() => {
    const tray = trayRef.current;
    if (!tray) return;
    const measure = () => setPageSize(tray.clientWidth < 620 ? 4 : 6);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(tray);
    return () => observer.disconnect();
  }, []);

  const triggerStickerSing = (stickerId: StickerId, x: number, y: number, instanceId: string) => {
    const def = STICKERS[stickerId];
    soundEngine.unlockAudio();
    soundEngine.playByType(def.soundType);
    particlesRef.current?.spawnSparkles(x, y - 16, '#F5CE5B');
    setBouncingId(instanceId);
    window.setTimeout(() => setBouncingId(null), 450);
    void voiceManager.speak(def.voiceKey);
  };

  const handleStickerPointerDown = (e: React.PointerEvent, item: PlacedSticker) => {
    e.stopPropagation();
    if (dragStateRef.current) return;
    soundEngine.unlockAudio();
    svgRef.current?.setPointerCapture(e.pointerId);
    const pt = clientToSvgPoint(svgRef.current, e.clientX, e.clientY);
    dragStateRef.current = {
      pointerId: e.pointerId,
      instanceId: item.instanceId,
      startX: pt.x,
      startY: pt.y,
      origX: item.x,
      origY: item.y,
      moved: false,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const pt = clientToSvgPoint(svgRef.current, e.clientX, e.clientY);
    const dx = pt.x - drag.startX;
    const dy = pt.y - drag.startY;
    if (Math.hypot(dx, dy) > 10) {
      drag.moved = true;
    }
    if (!drag.moved) return;

    const clampedX = Math.max(85, Math.min(915, drag.origX + dx));
    const clampedY = Math.max(120, Math.min(460, drag.origY + dy));
    const item = progress.placedStickers.find(p => p.instanceId === drag.instanceId);
    if (item) onUpdatePlaced({ ...item, x: clampedX, y: clampedY }, 'move');
  };

  const handleSvgPointerUp = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;

    if (!drag.moved) {
      const target = progress.placedStickers.find((p) => p.instanceId === drag.instanceId);
      if (target) {
        triggerStickerSing(target.stickerId, target.x, target.y, target.instanceId);
      }
    }
  };

  const handleTrayClick = (stickerId: StickerId) => {
    soundEngine.unlockAudio();
    const isUnlocked = progress.unlockedStickers.includes(stickerId);
    if (!isUnlocked) {
      soundEngine.playSoftTap();
      return;
    }

    const existingSame = progress.placedStickers.filter((p) => p.stickerId === stickerId);
    if (existingSame.length >= 2) {
      const first = existingSame[0];
      triggerStickerSing(first.stickerId, first.x, first.y, first.instanceId);
      return;
    }

    const def = STICKERS[stickerId];
    const jitterX = def.defaultX + (Math.random() - 0.5) * 80;
    const jitterY = Math.max(150, Math.min(430, def.defaultY + (Math.random() - 0.5) * 70));
    const newItem: PlacedSticker = {
      instanceId: `${stickerId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      stickerId,
      x: jitterX,
      y: jitterY,
      scale: 1,
    };
    onUpdatePlaced(newItem, 'add');
    triggerStickerSing(stickerId, jitterX, jitterY, newItem.instanceId);
  };

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <svg
        ref={svgRef}
        viewBox="0 0 1000 625"
        className="stage-svg"
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onLostPointerCapture={(event) => {
          if (dragStateRef.current?.pointerId === event.pointerId) dragStateRef.current = null;
        }}
      >
        <defs>
          <linearGradient id="gardenSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF8E2" />
            <stop offset="100%" stopColor="#E4F3EA" />
          </linearGradient>
        </defs>

        <rect width="1000" height="625" fill="url(#gardenSky)" />
        <circle cx="850" cy="112" r="42" fill="#F5CE5B" opacity="0.7" />
        {/* Rolling Green Meadow */}
        <path d="M0 305 Q280 250 560 300 T1000 285 L1000 625 L0 625 Z" fill="#B6DFB8" />
        <path d="M0 385 Q320 350 640 390 T1000 370 L1000 625 L0 625 Z" fill="#9FD0A6" />
        {/* Little Garden Pond */}
        <ellipse cx="470" cy="435" rx="225" ry="62" fill="#8CD2CB" opacity="0.88" />
        <image
          href={artworkUrl('jiangnan')}
          width="1000"
          height="625"
          preserveAspectRatio="xMidYMid slice"
          pointerEvents="none"
        />

        {/* Placed Stickers rendered inside SVG via foreignObject or scaled nested SVG */}
        {progress.placedStickers.map((item) => {
          const isBouncing = bouncingId === item.instanceId;
          return (
            <g
              key={item.instanceId}
              transform={`translate(${item.x}, ${item.y}) scale(${isBouncing ? 1.18 : 1})`}
              style={{
                cursor: 'grab',
                transition: 'transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
              onPointerDown={(e) => handleStickerPointerDown(e, item)}
            >
              <circle cx="0" cy="0" r="58" fill="transparent" />
              <g transform="translate(-54, -54)">
                <StickerArt stickerId={item.stickerId} size={108} />
              </g>
            </g>
          );
        })}
      </svg>

      {/* Top Navigation */}
      <div
        style={{
          position: 'absolute',
          top: 16,
          left: 22,
          right: 22,
          zIndex: 30,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pointerEvents: 'none',
        }}
      >
        <button
          type="button"
          aria-label="返回选诗"
          onClick={() => {
            voiceManager.stopSpeech();
            onBackHome();
          }}
          className="toy-btn"
          style={{
            pointerEvents: 'auto',
            width: 60,
            height: 60,
            background: '#FFFDF7',
            border: '3px solid #E5D4B3',
            color: '#5E9A78',
          }}
        >
          <Home size={28} />
        </button>

        <div
          style={{
            pointerEvents: 'auto',
            background: 'rgba(255, 253, 247, 0.94)',
            border: '2.5px solid #E5D4B3',
            borderRadius: 999,
            padding: '8px clamp(8px, 2vw, 24px)',
            fontSize: 'clamp(12px, 2vw, 20px)',
            fontWeight: 800,
            color: '#4A3E35',
          }}
        >
          古诗百宝园（点一点或拖一拖贴纸）
        </div>

        <button
          type="button"
          aria-label="播报百宝园说明"
          onClick={() => {
            soundEngine.unlockAudio();
            void voiceManager.speak('garden_welcome');
          }}
          className="toy-btn"
          style={{
            pointerEvents: 'auto',
            width: 60,
            height: 60,
            background: '#F5CE5B',
            border: '3px solid #E5B93B',
            color: '#4A3E35',
          }}
        >
          <Volume2 size={28} />
        </button>
      </div>

      {/* Bottom Sticker Tray */}
      <div
        ref={trayRef}
        role="region"
        aria-label={`贴纸架，第${currentPage}页，共${pageCount}页`}
        style={{
          position: 'absolute',
          bottom: 'clamp(5px, 1.8vw, 14px)',
          left: 'clamp(5px, 2.5vw, 26px)',
          right: 'clamp(5px, 2.5vw, 26px)',
          zIndex: 30,
          background: 'rgba(255, 249, 231, 0.96)',
          border: '2px solid #D8C5A1',
          borderRadius: 20,
          padding: '5px clamp(4px, 1.5vw, 16px)',
          display: 'grid',
          gridTemplateColumns: 'auto minmax(0, 1fr) auto',
          alignItems: 'center',
          gap: 'clamp(2px, 1vw, 10px)',
          boxShadow: '0 8px 24px rgba(74, 62, 53, 0.14)',
        }}
      >
        <button
          type="button"
          className="toy-btn"
          aria-label="上一页贴纸"
          disabled={currentPage === 1}
          onClick={() => setTrayIndex(firstSticker - pageSize)}
          style={{ ...pageButtonStyle, opacity: currentPage === 1 ? 0.32 : 1 }}
        >
          <ChevronLeft size={22} />
        </button>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${pageSize}, minmax(0, 1fr))` }}>
          {STICKER_LIST.slice(firstSticker, firstSticker + pageSize).map((def) => {
            const unlocked = progress.unlockedStickers.includes(def.id);
            const poemTitle = POEMS[def.poemId].title;
            return (
              <button
                key={def.id}
                type="button"
                aria-label={unlocked ? def.name : `${def.name}，玩《${poemTitle}》解锁`}
                onClick={() => handleTrayClick(def.id)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 1,
                  minWidth: 0,
                  padding: '2px 0',
                }}
              >
                <StickerArt stickerId={def.id} size={pageSize === 4 ? 43 : 54} locked={!unlocked} />
                <span
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 2,
                    lineHeight: 1.25,
                    fontSize: 'clamp(10px, 1.45vw, 13px)',
                    fontWeight: 700,
                    color: unlocked ? '#423E32' : '#71675B',
                  }}
                >
                  {!unlocked && <LockKeyhole size={11} aria-hidden="true" />}
                  {unlocked ? def.name : poemTitle}
                </span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="toy-btn"
          aria-label="下一页贴纸"
          disabled={currentPage === pageCount}
          onClick={() => setTrayIndex(firstSticker + pageSize)}
          style={{ ...pageButtonStyle, opacity: currentPage === pageCount ? 0.32 : 1 }}
        >
          <ChevronRight size={22} />
        </button>
      </div>

      <ParticleCanvas ref={particlesRef} />
    </div>
  );
};

const pageButtonStyle: React.CSSProperties = {
  width: 'clamp(32px, 5vw, 44px)',
  height: 'clamp(38px, 5vw, 46px)',
  padding: 0,
  background: '#EFE3C9',
  color: '#40594F',
  border: '1px solid #D4C198',
};
