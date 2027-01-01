import { Home, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { classroomMuted, inClassroom } from '../classroom';
import { useSyncExternalStore } from 'react';
import { voiceManager } from '../audio/voiceManager';
import type { PoemConfig } from '../types';

interface PoemHeaderCardProps {
  poem: PoemConfig;
  step: number;
  usingBackup: boolean;
  onBackHome: () => void;
  onReplayAudio: () => void;
  onRestart: () => void;
}

export function PoemVerses({ poem, waitingVerse = -1 }: { poem: PoemConfig; waitingVerse?: number }) {
  const reading = useSyncExternalStore(voiceManager.subscribeVerse, voiceManager.getVerse);
  const active = reading?.poemId === poem.id ? reading.index : waitingVerse;
  return (
    <div className="poem-verses">
      {poem.lines.flatMap(line => line.verses).map((verse, index) => (
        <span key={verse.start} data-active={index === active} data-done={index < active}
          aria-current={index === active ? 'true' : undefined}>{verse.text}</span>
      ))}
    </div>
  );
}

export function PoemHeaderCard({ poem, step, usingBackup, onBackHome, onReplayAudio, onRestart }: PoemHeaderCardProps) {
  const reading = useSyncExternalStore(voiceManager.subscribeVerse, voiceManager.getVerse);
  const waitingVerse = step < poem.lines.length
    ? poem.lines.slice(0, step).reduce((total, line) => total + line.verses.length, 0) : -1;
  return (
    <header className="poem-header">
      <div className="poem-ways">
        <button className="poem-tool" type="button" aria-label={inClassroom ? '回教室' : '返回选诗'} onClick={onBackHome}><Home /></button>
        {step > 0 && <button type="button" className="poem-tool poem-again" onClick={onRestart}
          aria-label="从头玩这首诗" title="从头玩"><RotateCcw /></button>}
      </div>
      <div className="poem-scroll">
        <div className="poem-byline" data-heading={reading?.poemId === poem.id && reading.index === -1}><strong>{poem.title}</strong>
          <small>{poem.dynastyAuthor} {step < poem.lines.length && <span className="poem-stage-count">{step + 1} / {poem.lines.length}</span>}{usingBackup && <span role="status"> · 备用朗读</span>}</small>
        </div>
        <PoemVerses poem={poem} waitingVerse={waitingVerse} />
      </div>
      <button className="poem-tool poem-replay" type="button" aria-label={classroomMuted ? '开启声音再听一遍' : '再听一遍'}
        onClick={onReplayAudio}>{classroomMuted ? <VolumeX /> : <Volume2 />}</button>
    </header>
  );
}
