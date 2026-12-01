import { Home, Volume2 } from 'lucide-react';
import type { PoemConfig } from '../types';

interface PoemHeaderCardProps {
  poem: PoemConfig;
  activeLineIndex: number;
  onBackHome: () => void;
  onReplayAudio: () => void;
}

export function PoemHeaderCard({ poem, activeLineIndex, onBackHome, onReplayAudio }: PoemHeaderCardProps) {
  return (
    <header className="poem-header">
      <button className="poem-tool" type="button" aria-label="返回选诗" onClick={onBackHome}><Home /></button>
      <div className="poem-scroll">
        <div className="poem-byline"><strong>{poem.title}</strong><small>{poem.dynastyAuthor}</small></div>
        <div className="poem-verses">
          {poem.lines.map((line, index) => (
            <span key={line.voiceKey} data-active={index === activeLineIndex} data-done={index < activeLineIndex}>
              {line.text}
            </span>
          ))}
        </div>
      </div>
      <button className="poem-tool poem-replay" type="button" aria-label="再听一遍" onClick={onReplayAudio}><Volume2 /></button>
    </header>
  );
}
