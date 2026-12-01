import { artworkUrl } from '../utils/assetUrls';
import React, { useEffect, useRef } from 'react';
import { Home, Sparkles } from 'lucide-react';
import { POEMS, STICKERS } from '../data/poems';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import type { PoemId, StickerId } from '../types';
import { ParticleCanvas, type ParticleCanvasHandle } from './ParticleCanvas';
import { StickerArt } from './StickerArt';

interface StickerRewardModalProps {
  poemId: PoemId;
  newlyUnlocked: StickerId[];
  onGoGarden: () => void;
  onBackHome: () => void;
}

export const StickerRewardModal: React.FC<StickerRewardModalProps> = ({
  poemId,
  newlyUnlocked,
  onGoGarden,
  onBackHome,
}) => {
  const poem = POEMS[poemId];
  const particlesRef = useRef<ParticleCanvasHandle | null>(null);

  useEffect(() => {
    soundEngine.playCelebration();
    particlesRef.current?.spawnConfetti(500, 260, 46);
    void voiceManager.speak('sticker_unlock');
  }, []);

  return (
    <div
      className="reward-stage"
      style={{
        background: `linear-gradient(#fff6e077, #eee2cd77), url("${artworkUrl(poemId)}") center / cover`,
      }}
    >
      <div className="paper-card reward-card anim-pop">
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            background: '#FCE6DF',
            color: '#D9533F',
            padding: '6px 16px',
            borderRadius: 999,
            fontSize: 16,
            fontWeight: 800,
            marginBottom: 10,
          }}
        >
          <Sparkles size={18} />
          <span>
            {newlyUnlocked.length > 0
              ? `解锁《${poem.title}》新贴纸啦！`
              : `又玩完一遍《${poem.title}》，获得小红花！`}
          </span>
        </div>

        <div className="reward-artwork">
          {poem.rewardStickers.map((sid) => {
            const def = STICKERS[sid];
            return (
              <div
                key={sid}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <div className="anim-float">
                  <StickerArt stickerId={sid} size={126} />
                </div>
                <span style={{ fontSize: 19, fontWeight: 800, color: '#4A3E35' }}>
                  {def.name}
                </span>
              </div>
            );
          })}
        </div>

        <div className="reward-actions">
          <button
            type="button"
            onClick={() => {
              soundEngine.unlockAudio();
              soundEngine.playPentatonicNote();
              onGoGarden();
            }}
            className="toy-btn"
            style={{
              background: '#5E9A78',
              border: '3px solid #487D5F',
              color: '#FFFDF7',
            }}
          >
            <Sparkles size={22} />
            <span>去百宝园贴一贴</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.unlockAudio();
              soundEngine.playPentatonicNote(2);
              onBackHome();
            }}
            className="toy-btn"
            style={{
              background: '#F5CE5B',
              border: '3px solid #E1B334',
              color: '#4A3E35',
            }}
          >
            <Home size={22} />
            <span>回去选诗</span>
          </button>
        </div>
      </div>

      <ParticleCanvas ref={particlesRef} />
    </div>
  );
};
