import type { PlayMode } from '../../types';
import './PlayArt.css';

export function PlayArt({ name }: { name: PlayMode | 'child' | 'adult' | 'lamp' }) {
  return <i className="play-art" aria-hidden="true" data-art={name} />;
}
