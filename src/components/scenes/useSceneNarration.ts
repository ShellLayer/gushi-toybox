import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { voiceManager } from '../../audio/voiceManager';
import type { PoemConfig } from '../../types';

export function useSceneNarration(
  poem: PoemConfig, step: number, replay: number, transitioning: RefObject<boolean>, onFinish: () => void,
) {
  const sequence = useRef(0);
  const previousReplay = useRef(replay);
  const initialStep = useRef(step);
  const completed = step >= poem.lines.length;
  const cancelHint = useCallback(() => { sequence.current += 1; }, []);

  useEffect(() => {
    const turn = ++sequence.current;
    void (async () => {
      const first = initialStep.current;
      const line = poem.lines[first];
      if (!line) return;
      if (first === 0) await voiceManager.speak(poem.introVoiceKey);
      if (sequence.current === turn) await voiceManager.speak(line.hintKey);
    })();
    return cancelHint;
  }, [poem, cancelHint]);

  const finish = useRef(onFinish);
  useEffect(() => { finish.current = onFinish; }, [onFinish]);

  // The last action and a replay share one completion path. Only the latest take may open the microphone.
  useEffect(() => {
    if (!completed) return;
    const turn = ++sequence.current;
    void voiceManager.speak(poem.fullVoiceKey).then(() => {
      if (sequence.current === turn) finish.current();
    });
    return cancelHint;
  }, [completed, poem, replay, cancelHint]);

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
