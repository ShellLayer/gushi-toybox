import { artworkUrl } from '../utils/assetUrls';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Gift, Home, Mic, Sparkles, Volume2 } from 'lucide-react';
import { POEMS } from '../data/poems';
import { playRecordedAudio, startMicSession, type MicSession } from '../audio/micController';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import type { PoemId } from '../types';
import { ParticleCanvas, type ParticleCanvasHandle } from './ParticleCanvas';

interface MagicMicStageProps {
  poemId: PoemId;
  onFinishMic: () => void;
  onBackHome: () => void;
}

export const MagicMicStage: React.FC<MagicMicStageProps> = ({
  poemId,
  onFinishMic,
  onBackHome,
}) => {
  const poem = POEMS[poemId];
  const particlesRef = useRef<ParticleCanvasHandle | null>(null);
  const micSessionRef = useRef<MicSession | null>(null);
  const mountedRef = useRef(true);

  const [bloom, setBloom] = useState(0); // 0..100
  const [energy, setEnergy] = useState(0); // 0..1
  const [micAvailable, setMicAvailable] = useState(true);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [finished, setFinished] = useState(false);

  const bloomRef = useRef(0);
  const finishedRef = useRef(false);

  const completeBloom = async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setFinished(true);
    setBloom(100);

    if (micSessionRef.current) {
      const blob = await micSessionRef.current.stop();
      micSessionRef.current = null;
      if (mountedRef.current && blob) {
        setRecordedBlob(blob);
      }
    }

    soundEngine.playCelebration();
    particlesRef.current?.spawnConfetti(500, 290, 42);
    void voiceManager.speak('mic_praise');
  };

  useEffect(() => {
    mountedRef.current = true;
    let active = true;

    void (async () => {
      await voiceManager.speak('mic_invite');
      if (!active || !mountedRef.current || finishedRef.current) return;

      const session = await startMicSession((lvl) => {
        if (!mountedRef.current || finishedRef.current) return;
        setEnergy(lvl);
        if (lvl > 0.08) {
          const next = Math.min(100, bloomRef.current + lvl * 1.45);
          bloomRef.current = next;
          setBloom(next);
          if (Math.random() < 0.16) {
            particlesRef.current?.spawnSparkles(
              500 + (Math.random() - 0.5) * 140,
              325 + (Math.random() - 0.5) * 100,
              '#F5CE5B',
            );
          }
          if (next >= 100) {
            void completeBloom();
          }
        }
      });

      if (!active || !mountedRef.current) {
        await session.stop();
        return;
      }

      if (!session.supported) {
        setMicAvailable(false);
      } else {
        micSessionRef.current = session;
      }
    })();

    return () => {
      active = false;
      mountedRef.current = false;
      if (micSessionRef.current) {
        void micSessionRef.current.stop();
        micSessionRef.current = null;
      }
    };
  }, []);

  const handleTapLotus = () => {
    soundEngine.unlockAudio();
    if (finishedRef.current) {
      soundEngine.playPentatonicNote();
      particlesRef.current?.spawnSparkles(500, 320, '#F29398');
      return;
    }

    soundEngine.playPentatonicNote(Math.floor(bloomRef.current / 20));
    particlesRef.current?.spawnSparkles(500, 330, '#F5CE5B');
    const next = Math.min(100, bloomRef.current + 26);
    bloomRef.current = next;
    setBloom(next);
    if (next >= 100) {
      void completeBloom();
    }
  };

  const openRatio = bloom / 100;
  const petalSpread = 12 + openRatio * 34;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: `linear-gradient(#faf5e8b3, #f0f2dd9c), url("${artworkUrl(poemId)}") center / cover`,
      }}
    >
      {/* Top Bar */}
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
            width: 58,
            height: 58,
            background: '#FFFDF7',
            border: '3px solid #E5D4B3',
            color: '#5E9A78',
          }}
        >
          <Home size={28} />
        </button>

        <div
          style={{
            background: 'rgba(255, 253, 247, 0.94)',
            border: '2.5px solid #E6D5B4',
            borderRadius: 20,
            padding: '8px 20px',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 800, color: '#4A3E35', marginBottom: 2 }}>
            {poem.title} · 跟读魔法花
          </div>
          <div style={{ fontSize: 15, fontWeight: 600, color: '#7A6B5D' }}>
            {poem.lines.map((l) => l.text).join(' ')}
          </div>
        </div>

        <button
          type="button"
          aria-label="再听一遍古诗"
          onClick={() => {
            soundEngine.unlockAudio();
            void voiceManager.speak(poem.fullVoiceKey);
          }}
          className="toy-btn"
          style={{
            width: 58,
            height: 58,
            background: '#F5CE5B',
            border: '3px solid #E5B93B',
            color: '#4A3E35',
          }}
        >
          <Volume2 size={28} />
        </button>
      </div>

      {/* Central Magic Lotus SVG */}
      <svg viewBox="0 0 1000 625" className="stage-svg">
        {/* Pond Cushion */}
        <ellipse cx="500" cy="435" rx="220" ry="62" fill="#74C0BC" opacity="0.45" />
        <ellipse cx="500" cy="422" rx="165" ry="44" fill="#5E9A78" />

        {/* Dynamic Voice Energy Aura */}
        {!finished && (
          <circle
            cx="500"
            cy="335"
            r={115 + energy * 48}
            fill="#F5CE5B"
            opacity={0.14 + energy * 0.25}
          />
        )}

        {/* Blooming Magic Lotus */}
        <g
          transform={`translate(500, 355) scale(${0.86 + openRatio * 0.28})`}
          className="clickable-target"
          onClick={handleTapLotus}
        >
          <circle cx="0" cy="-20" r="145" fill="transparent" />

          {/* Outer Rainbow Petals */}
          {[-2, -1, 1, 2].map((dir) => (
            <path
              key={dir}
              d="M0 30 Q-34 -42 0 -92 Q34 -42 0 30 Z"
              fill={Math.abs(dir) === 2 ? '#F8C6CA' : '#F29398'}
              stroke="#FFFDF7"
              strokeWidth="2.5"
              transform={`rotate(${dir * petalSpread})`}
              style={{ transition: 'transform 0.14s ease-out' }}
            />
          ))}

          {/* Inner Petals */}
          {[-1, 0, 1].map((dir) => (
            <path
              key={dir}
              d="M0 30 Q-28 -48 0 -106 Q28 -48 0 30 Z"
              fill={dir === 0 ? '#F7A8B0' : '#F6B6BC'}
              stroke="#FFFDF7"
              strokeWidth="2.5"
              transform={`rotate(${dir * (petalSpread * 0.5)})`}
              style={{ transition: 'transform 0.14s ease-out' }}
            />
          ))}

          {/* Golden Center */}
          <circle
            cx="0"
            cy="-16"
            r={16 + openRatio * 12}
            fill="#F5CE5B"
            stroke="#FFFDF7"
            strokeWidth="3"
          />
        </g>

        {/* Progress Bar Ring/Pill below Lotus */}
        {!finished && (
          <g transform="translate(500, 500)">
            <rect x="-140" y="-12" width="280" height="22" rx="11" fill="#FFFDF7" stroke="#DFCCA8" strokeWidth="3" />
            <rect
              x="-135"
              y="-7"
              width={(270 * bloom) / 100}
              height="12"
              rx="6"
              fill="#F29398"
            />
          </g>
        )}
      </svg>

      {/* Bottom Interactive Controls */}
      <div
        style={{
          position: 'absolute',
          bottom: 24,
          left: 0,
          right: 0,
          zIndex: 30,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          flexWrap: 'wrap',
          padding: '0 24px',
        }}
      >
        {!finished ? (
          <button
            type="button"
            onClick={handleTapLotus}
            className="toy-btn"
            style={{
              padding: '14px 28px',
              background: '#F29398',
              border: '3px solid #DF787E',
              color: '#FFFDF7',
              fontSize: 20,
            }}
          >
            <Mic size={24} />
            <span>{micAvailable ? '对着花朵读诗（或拍拍花朵）' : '拍拍魔法荷花让它盛开'}</span>
          </button>
        ) : (
          <>
            {recordedBlob && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.unlockAudio();
                    void playRecordedAudio(recordedBlob, false);
                  }}
                  className="toy-btn"
                  style={{
                    padding: '12px 22px',
                    background: '#5E9A78',
                    border: '3px solid #4A8061',
                    color: '#FFFDF7',
                    fontSize: 18,
                  }}
                >
                  <Volume2 size={22} />
                  <span>听我的原声</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.unlockAudio();
                    void playRecordedAudio(recordedBlob, true);
                  }}
                  className="toy-btn"
                  style={{
                    padding: '12px 22px',
                    background: '#F5CE5B',
                    border: '3px solid #E1B334',
                    color: '#4A3E35',
                    fontSize: 18,
                  }}
                >
                  <Sparkles size={22} color="#E56B55" />
                  <span>趣味变声</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.unlockAudio();
                soundEngine.playCelebration();
                onFinishMic();
              }}
              className="toy-btn anim-bounce"
              style={{
                padding: '14px 30px',
                background: '#E56B55',
                border: '3px solid #C84F3A',
                color: '#FFFDF7',
                fontSize: 21,
              }}
            >
              <Gift size={24} />
              <span>去领古诗贴纸</span>
              <ArrowRight size={22} />
            </button>
          </>
        )}
      </div>

      <ParticleCanvas ref={particlesRef} />
    </div>
  );
};
