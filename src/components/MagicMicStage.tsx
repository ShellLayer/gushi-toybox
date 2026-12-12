import { useEffect, useRef, useState } from 'react';
import { Check, Gift, Hand, Home, Mic, Sparkles, Square, Volume2 } from 'lucide-react';
import { playRecordedAudio, startMicSession, type MicSession } from '../audio/micController';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import { classroomMuted, inClassroom } from '../classroom';
import { POEMS } from '../data/poems';
import type { PoemId } from '../types';
import { artworkUrl } from '../utils/assetUrls';
import { ParticleCanvas, type ParticleCanvasHandle } from './ParticleCanvas';
import { PoemVerses } from './PoemHeaderCard';
import { PaintedMotif } from './StickerArt';
import './RecitationFinish.css';

interface MagicMicStageProps {
  poemId: PoemId;
  onFinishMic: () => void;
  onBackHome: () => void;
}

type Playback = 'example' | 'own' | 'fun';

export function MagicMicStage({ poemId, onFinishMic, onBackHome }: MagicMicStageProps) {
  const poem = POEMS[poemId];
  const particles = useRef<ParticleCanvasHandle>(null);
  const mic = useRef<MicSession | null>(null);
  const micRequest = useRef<AbortController | null>(null);
  const playback = useRef<{ kind: Playback; controller: AbortController } | null>(null);
  const [playing, setPlaying] = useState<Playback | null>(null);
  const [listening, setListening] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [bloom, setBloom] = useState(0);
  const [energy, setEnergy] = useState(0);
  const [finished, setFinished] = useState(false);
  const bloomRef = useRef(0);
  const finishedRef = useRef(false);
  const lastSample = useRef(0);
  const quietSince = useRef(0);
  const pressedFlower = useRef<EventTarget | null>(null);
  const voiceGoalMs = poem.lines.reduce((total, line) => total + line.verses.length, 0) * 1500;

  function stopPlayback() {
    playback.current?.controller.abort();
    playback.current = null;
    voiceManager.stopSpeech();
    setPlaying(null);
  }

  function completeBloom() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    stopPlayback();
    setFinished(true);
    setBloom(100);
    setEnergy(0);

    const recording = mic.current?.stop();
    mic.current = null;
    micRequest.current?.abort();
    void recording?.then(blob => { if (blob) setRecordedBlob(blob); });

    soundEngine.playCelebration();
    particles.current?.spawnConfetti(500, 290, 42);
    void voiceManager.speak('mic_praise');
  }

  function hearVoice(level: number) {
    if (finishedRef.current || playback.current || document.hidden) return;
    const now = performance.now();
    // Count voiced time, independent of screen refresh rate and microphone volume.
    const elapsed = lastSample.current ? Math.min(100, now - lastSample.current) : 0;
    lastSample.current = now;
    setEnergy(level);
    if (level > 0.08) {
      quietSince.current = 0;
      if (bloomRef.current >= 100) return;
      const before = bloomRef.current;
      bloomRef.current = Math.min(100, before + elapsed * 100 / voiceGoalMs);
      setBloom(bloomRef.current);
      if (Math.floor(before / 10) !== Math.floor(bloomRef.current / 10)) {
        particles.current?.spawnSparkles(500, 320, '#f6cf72');
      }
    } else if (bloomRef.current >= 100) {
      // Keep the recorder running through the final line and short breaths.
      if (!quietSince.current) quietSince.current = now;
      if (now - quietSince.current >= 2200) completeBloom();
    }
  }

  async function listen() {
    if (classroomMuted || document.hidden || finishedRef.current || playback.current) return;
    lastSample.current = 0;
    quietSince.current = 0;
    if (micRequest.current) {
      mic.current?.setPaused?.(false);
      return;
    }
    const request = micRequest.current = new AbortController();
    const session = await startMicSession(hearVoice, request.signal);
    if (request.signal.aborted) return;
    mic.current = session;
    // Permission might have arrived after the child started listening to the example.
    session.setPaused?.(!!playback.current || document.hidden);
    setListening(session.supported);
  }

  useEffect(() => {
    let active = true;
    if (classroomMuted) {
      setEnergy(0);
      setListening(false);
      setPlaying(null);
    } else if (!finishedRef.current) {
      void voiceManager.speak('mic_invite').then(() => { if (active) void listen(); });
    }
    const onVisibility = () => {
      if (document.hidden) {
        stopPlayback();
        mic.current?.setPaused?.(true);
        setEnergy(0);
      } else void listen();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      micRequest.current?.abort();
      micRequest.current = null;
      mic.current = null;
      playback.current?.controller.abort();
      playback.current = null;
      voiceManager.stopSpeech();
    };
  }, [classroomMuted]);

  async function togglePlayback(kind: Playback) {
    soundEngine.unlockAudio();
    const stopping = playback.current?.kind === kind;
    stopPlayback();
    if (stopping) {
      void listen();
      return;
    }
    const controller = new AbortController();
    playback.current = { kind, controller };
    mic.current?.setPaused?.(true);
    setEnergy(0);
    setPlaying(kind);
    try {
      if (kind === 'example') await voiceManager.speak(poem.fullVoiceKey);
      else if (recordedBlob) await playRecordedAudio(recordedBlob, kind === 'fun', controller.signal);
    } finally {
      if (playback.current?.controller === controller && !controller.signal.aborted) {
        playback.current = null;
        setPlaying(null);
        void listen();
      }
    }
  }

  function tapLotus(event: React.MouseEvent<HTMLButtonElement>) {
    // A pointer released by the previous scene can click the newly mounted flower.
    if (event.detail !== 0 && pressedFlower.current !== event.currentTarget) return;
    pressedFlower.current = null;
    if (finishedRef.current) return;
    soundEngine.unlockAudio();
    const next = Math.min(100, bloomRef.current + 26);
    bloomRef.current = next;
    setBloom(next);
    if (next >= 100) completeBloom();
    else {
      if (!playing && !listening) soundEngine.playPentatonicNote(Math.floor(next / 25));
      particles.current?.spawnSparkles(500, 330, '#f5ce5b');
    }
  }

  const example = playing === 'example';
  const full = bloom >= 100;
  const caption = full ? '读完啦' : listening && !example ? '读给荷花听，或拍拍花朵' : '拍拍荷花，让它盛开';
  return (
    <div className="mic-stage" style={{ backgroundImage: `linear-gradient(#fff6e52b,#fff9e65c), url("${artworkUrl(poemId)}")` }}>
      <header className="mic-toolbar">
        <button className="poem-tool" type="button" aria-label={inClassroom ? '回教室' : '返回选诗'} onClick={onBackHome}><Home /></button>
        <div className="mic-heading">
          <h2>{poem.title}<span className="mic-heading__activity"> · 跟读魔法花</span></h2>
          <PoemVerses poem={poem} />
        </div>
        <button className="poem-tool poem-replay" type="button" aria-label={example ? '停止示范朗读' : '再听一遍古诗'}
          aria-pressed={example} disabled={classroomMuted} onClick={() => void togglePlayback('example')}>
          {example ? <Square /> : <Volume2 />}
        </button>
      </header>

      <div className="mic-pond">
        <button className="mic-flower" type="button" onClick={tapLotus}
          onPointerDown={event => { pressedFlower.current = event.currentTarget; }}
          onPointerCancel={() => { pressedFlower.current = null; }} aria-label={full ? '荷花已盛开' : '拍拍荷花'}
          disabled={finished}>
          <svg viewBox="0 0 360 320" aria-hidden="true">
            <circle cx="180" cy="160" r={111 + energy * 20} fill="#fff4c9" fillOpacity={0.36 + energy * 0.35} />
            <circle className="mic-ring" cx="180" cy="160" r="128" stroke="#fffbea" />
            {bloom > 0 && <circle className="mic-ring" cx="180" cy="160" r="128" stroke="#af5537" pathLength="100"
              strokeDasharray={`${bloom} 100`} transform="rotate(-90 180 160)" />}
            <g transform="translate(180 229) scale(1 .45)">
              <PaintedMotif id="lotus_leaf" x={-96} y={-96} width={192} />
            </g>
            <PaintedMotif id="lotus_flower" x={112 - bloom * .32} y={98 - bloom * .62} width={136 + bloom * .64} />
          </svg>
        </button>
      </div>

      <div className="mic-actions">
        {!finished ? (
          <button type="button" onClick={tapLotus} className="toy-btn mic-bloom"
            onPointerDown={event => { pressedFlower.current = event.currentTarget; }}
            onPointerCancel={() => { pressedFlower.current = null; }}>
            {full ? <Check /> : listening && !example ? <Mic /> : <Hand />}<span>{caption}</span>
          </button>
        ) : (
          <>
            {recordedBlob && !classroomMuted && (
              <>
                <button type="button" aria-pressed={playing === 'own'} className="toy-btn mic-own"
                  onClick={() => void togglePlayback('own')}>
                  {playing === 'own' ? <Square /> : <Volume2 />}<span>{playing === 'own' ? '停止原声' : '听我的原声'}</span>
                </button>
                <button type="button" aria-pressed={playing === 'fun'} className="toy-btn mic-fun"
                  onClick={() => void togglePlayback('fun')}>
                  {playing === 'fun' ? <Square /> : <Sparkles />}<span>{playing === 'fun' ? '停止变声' : '趣味变声'}</span>
                </button>
              </>
            )}
            <button type="button" className="toy-btn mic-claim" onClick={() => {
              stopPlayback();
              soundEngine.unlockAudio();
              onFinishMic();
            }}>
              <Gift /><span>去领古诗贴纸</span>
            </button>
          </>
        )}
      </div>
      <ParticleCanvas ref={particles} />
    </div>
  );
}
