import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { voiceManager } from '../../audio/voiceManager';
import type { PoemConfig } from '../../types';

export function useSceneNarration(
  poem: PoemConfig, step: number, replay: number, transitioning: RefObject<boolean>, onFinish: () => void,
) {
  const sequence = useRef(0);
  const previousReplay = useRef(replay);
  const initial = useRef({ step, onFinish });
  const cancelHint = useCallback(() => { sequence.current += 1; }, []);

  useEffect(() => {
    const turn = ++sequence.current;
    void (async () => {
      const { step: first, onFinish } = initial.current;
      const line = poem.lines[first];
      if (!line) {
        await voiceManager.speak(poem.fullVoiceKey);
        if (sequence.current === turn) onFinish();
        return;
      }
      if (first === 0) await voiceManager.speak(poem.introVoiceKey);
      if (sequence.current === turn) await voiceManager.speak(line.hintKey);
    })();
    return cancelHint;
  }, [poem, cancelHint]);

  useEffect(() => {
    if (previousReplay.current === replay) return;
    previousReplay.current = replay;
    const line = poem.lines[step];
    if (!line || transitioning.current) return;
    const turn = ++sequence.current;
    void (async () => {
      await voiceManager.speak(line.voiceKey);
      if (sequence.current === turn) await voiceManager.speak(line.hintKey);
    })();
  }, [poem, step, replay, transitioning]);

  return cancelHint;
}
