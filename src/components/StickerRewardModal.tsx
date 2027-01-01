import { classroomMuted, inClassroom } from '../classroom';
import { useEffect, useRef, useState } from 'react';
import { Home, Flower2, MessagesSquare, Blocks, Hand } from 'lucide-react';
import { POEMS, STICKERS } from '../data/poems';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import type { PoemId, StickerId } from '../types';
import { artworkUrl } from '../utils/assetUrls';
import { ParticleCanvas, type ParticleCanvasHandle } from './ParticleCanvas';
import { StickerArt } from './StickerArt';
import './RecitationFinish.css';

interface StickerRewardModalProps {
  poemId: PoemId;
  newlyUnlocked: StickerId[];
  onGoGarden: () => void;
  onRelay: () => void;
  onPuzzle: () => void;
  onBackHome: () => void;
}

export function StickerRewardModal({ poemId, newlyUnlocked, onGoGarden, onRelay, onPuzzle, onBackHome }: StickerRewardModalProps) {
  const poem = POEMS[poemId];
  const particles = useRef<ParticleCanvasHandle>(null);
  const newStickers = newlyUnlocked.length > 0;
  const [selected, setSelected] = useState<number | null>(null);
  const verses = poem.lines.flatMap(l => l.verses);

  useEffect(() => {
    soundEngine.playCelebration();
    particles.current?.spawnConfetti(500, 260, 36);
    void voiceManager.speak(newStickers ? 'sticker_unlock' : 'sticker_repeat');
    const quiet = () => { if (document.hidden) voiceManager.stopSpeech(); };
    document.addEventListener('visibilitychange', quiet);
    return () => {
      document.removeEventListener('visibilitychange', quiet);
      voiceManager.stopSpeech();
    };
  }, [newStickers]);

  function openGarden() {
    soundEngine.unlockAudio();
    soundEngine.playPentatonicNote();
    onGoGarden();
  }

  return (
    <div className="reward-stage" style={{ backgroundImage: `linear-gradient(#fff6e02e, #eee2cd47), url("${artworkUrl(poemId)}")` }}>
      <section className="paper-card reward-card anim-pop" aria-labelledby="reward-heading">
        <h2 id="reward-heading">《{poem.title}》</h2>
        <p><Flower2 aria-hidden="true" />{newStickers ? `收到了${poem.rewardStickers.length}张诗句贴纸！` : '又读了一遍，获得一朵小红花！'}</p>
        <div className="reward-artwork">
          {poem.rewardStickers.map((id, i) =>
            <button key={id} type="button" aria-label={STICKERS[id].name + '对应的诗句'} aria-pressed={selected === i}
              onClick={() => {
                soundEngine.unlockAudio();
                setSelected(i);
                if (!classroomMuted) void voiceManager.speakVerse(poemId, i);
              }}>
              <StickerArt stickerId={id} size={126} />
            </button>
          )}
        </div>
        <div className="reward-verse" role="status" data-selected={selected !== null}>
          {selected === null ? <><Hand />点贴纸，{classroomMuted ? '看' : '听'}诗句</> : verses[selected].text}
        </div>
        <div className="reward-actions">
          <button type="button" onClick={openGarden} className="toy-btn reward-garden">
            <Flower2 /><span>去百宝园贴一贴</span>
          </button>
          <button type="button" onClick={onRelay} className="toy-btn reward-relay">
            <MessagesSquare /><span>看图接诗</span>
          </button>
          <button type="button" onClick={onPuzzle} className="toy-btn"><Blocks /><span>拼诗挑战</span></button>
          <button type="button" onClick={onBackHome} className="toy-btn reward-home">
            <Home /><span>{inClassroom ? '回教室' : '回去选诗'}</span>
          </button>
        </div>
      </section>
      <ParticleCanvas ref={particles} />
    </div>
  );
}
