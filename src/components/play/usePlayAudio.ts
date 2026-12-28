import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { soundEngine } from '../../audio/soundEngine';
import { voiceManager } from '../../audio/voiceManager';
import { getClassroomMute, subscribeClassroomMute } from '../../classroom';
import type { VoiceKey } from '../../data/voiceManifest';
import type { PoemConfig, PoemId } from '../../types';

export type PlayAudio = ReturnType<typeof usePlayAudio>;
export type Cue = number | VoiceKey | { poemId: PoemId; verseIndex: number };

// Every spoken sequence belongs to just one tap. Cancelling a take resolves the player's promise,
// so guard *both* the next sound and the callback which would advance the game.
export function usePlayAudio(poem: PoemConfig) {
  const muted = useSyncExternalStore(subscribeClassroomMute, getClassroomMute);
  const reading = useSyncExternalStore(voiceManager.subscribeVerse, voiceManager.getVerse);
  const counter = useRef(0);
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [review, setReview] = useState<'playing' | 'finished' | null>(null);
  const stop = useCallback(() => {
    ++counter.current;
    voiceManager.stopSpeech();
    setBusy(false);
    setReview(null);
  }, []);
  const previous = useRef(muted);
  useLayoutEffect(() => {
    if (previous.current === muted) return;
    previous.current = muted;
    ++counter.current;
    voiceManager.stopSpeech();
    setBusy(false);
    if (review === 'playing') setPaused(true);
  }, [muted, review]);

  useEffect(() => {
    const away = () => {
      if (!document.hidden) return;
      ++counter.current;
      voiceManager.stopSpeech();
      setBusy(false);
      setPaused(true);
    };
    document.addEventListener('visibilitychange', away);
    return () => {
      ++counter.current;
      document.removeEventListener('visibilitychange', away);
      voiceManager.stopSpeech();
    };
  }, []);

  const play = useCallback(async (cues: Cue[], done?: () => void) => {
    if (document.hidden) return;
    stop();
    const ticket = counter.current;
    if (!getClassroomMute()) {
      setBusy(true);
      for (const cue of cues) {
        if (typeof cue === 'number') await voiceManager.speakVerse(poem.id, cue);
        else if (typeof cue === 'object') await voiceManager.speakVerse(cue.poemId, cue.verseIndex);
        else await voiceManager.speakGuidance(cue);
        if (ticket !== counter.current || document.hidden || getClassroomMute()) return;
      }
      setBusy(false);
    }
    done?.();
  }, [poem, stop]);

  const whole = useCallback(async (introduction?: VoiceKey, after?: VoiceKey) => {
    if (document.hidden) return;
    stop();
    soundEngine.unlockAudio();
    const ticket = counter.current;
    setReview('playing');
    if (introduction) await voiceManager.speakGuidance(introduction);
    if (counter.current !== ticket) return;
    await voiceManager.reviewPoem(poem.id);
    if (counter.current !== ticket) return;
    setReview('finished');
    if (after) void voiceManager.speakGuidance(after);
  }, [poem, stop]);

  function resume(replay: () => void) {
    setPaused(false);
    if (review === 'playing') void whole();
    else if (!review) replay();
  }
  const active = reading?.poemId === poem.id ? reading.index : -1;
  return { play, whole, stop, resume, review, active, busy, paused, muted };
}
