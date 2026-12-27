import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Circle, Play, Square, Triangle, Volume2 } from 'lucide-react';
import { voiceManager } from '../../audio/voiceManager';
import { classroomMuted } from '../../classroom';
import { CHOICE_SHAPES, type GuidedQuestion } from '../../data/verseQuestions';
import type { VoiceKey } from '../../data/voiceManifest';
import type { PoemLine } from '../../types';

const marks = [Circle, Triangle, Square] as const;

type Props = {
  question: GuidedQuestion;
  clue: PoemLine;
  spokenQuizzes: boolean;
  replaySignal: number;
  onContinue: (outcome: 'answered' | 'skipped') => void;
};

export function VerseQuiz({ question, clue, spokenQuizzes, replaySignal, onContinue }: Props) {
  const guided = spokenQuizzes && !classroomMuted;
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<'retry' | 'correct' | null>(null);
  const [reading, setReading] = useState<VoiceKey | null>(null);
  const turn = useRef(0);
  const previousReplay = useRef(replaySignal);
  const solved = result === 'correct';

  const narrate = useCallback(async (keys: readonly VoiceKey[]) => {
    const ticket = ++turn.current;
    for (const key of keys) {
      if (ticket !== turn.current) return;
      setReading(key);
      if (key === clue.voiceKey) await voiceManager.speak(key);
      else await voiceManager.speakGuidance(key);
    }
    if (ticket === turn.current) setReading(null);
  }, [clue.voiceKey]);

  const readQuestion = useCallback(() =>
    narrate([question.voice.prompt, ...question.voice.choices, 'quiz_how']), [narrate, question]);

  useEffect(() => {
    const stop = () => {
      ++turn.current;
      voiceManager.stopSpeech();
    };
    const onVisibility = () => {
      if (document.hidden) { stop(); setReading(null); }
    };
    if (guided && !document.hidden) void readQuestion();
    else setReading(null);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stop();
    };
  }, [guided, readQuestion]);

  const repeat = useCallback(() => {
    if (!guided) return narrate([clue.voiceKey]);
    if (solved) return narrate([question.voice.explanation]);
    return readQuestion();
  }, [guided, solved, question, clue.voiceKey, narrate, readQuestion]);

  useEffect(() => {
    if (previousReplay.current === replaySignal) return;
    previousReplay.current = replaySignal;
    void repeat();
  }, [replaySignal, repeat]);

  function answer(index: number) {
    if (solved) return;
    if (index === question.answer) {
      setResult('correct');
      if (guided) void narrate([question.voice.explanation]);
    } else {
      setResult('retry');
      if (guided) {
        setSelected(null);
        void narrate(['quiz_retry', clue.voiceKey]);
      }
    }
  }

  function choose(index: number) {
    setSelected(index);
    if (guided) {
      setResult(null);
      void narrate([question.voice.choices[index], 'quiz_confirm']);
    } else answer(index);
  }

  function continueReading() {
    // Cancel the queued choices before starting the full poem, even midway through a hint.
    ++turn.current;
    voiceManager.stopSpeech();
    onContinue(solved ? 'answered' : 'skipped');
  }

  return <section className="verse-question" aria-labelledby="verse-prompt">
    <div className="verse-question__heading">
      <h2 id="verse-prompt">{question.prompt}</h2>
      {guided && <button type="button" className="verse-question__replay" onClick={() => void repeat()}
        aria-label={solved ? '再听讲解' : '重听题目和选项'}><Volume2 aria-hidden="true" />{solved ? '听讲解' : '听题'}</button>}
    </div>
    <div className="verse-question__choices">
      {question.choices.map((option, index) => {
        const Mark = marks[index];
        const speaking = reading === question.voice.choices[index];
        return <button key={option} type="button" aria-pressed={selected === index} disabled={solved}
          aria-label={guided ? `试听${CHOICE_SHAPES[index]}，${option}` : option}
          data-speaking={speaking || undefined} onClick={() => choose(index)}>
          {guided && <Mark className="verse-question__mark" aria-hidden="true" />}
          <span>{option}</span>
          {guided && <Volume2 className="verse-question__speaker" aria-hidden="true" />}
        </button>;
      })}
    </div>
    {result && <p role="status">{solved ? question.explanation : `再想想这句：“${clue.text}”`}</p>}
    <div className="verse-question__actions">
      {solved ? <button type="button" className="verse-question__continue" onClick={continueReading}>
        <ArrowRight aria-hidden="true" />{classroomMuted ? '看全诗，去跟读' : '听全诗，去跟读'}</button>
        : <>
          <button type="button" className="verse-question__listen" onClick={continueReading}>
            <Play aria-hidden="true" fill="currentColor" />{classroomMuted ? '先看全诗' : '先听全诗'}
          </button>
          {guided && <button type="button" className="verse-question__confirm" disabled={selected === null}
            onClick={() => { if (selected !== null) answer(selected); }}><Check aria-hidden="true" />选这个</button>}
        </>}
    </div>
  </section>;
}
