import type { KeyboardEvent } from 'react';
import { Check, Hand, MoveHorizontal, MoveUp } from 'lucide-react';

export function activateWithKey(event: KeyboardEvent) {
  if (event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return false;
  event.preventDefault();
  return true;
}

interface PictureHintProps {
  label: string;
  count?: number;
  goal?: number;
  gesture?: 'tap' | 'across' | 'up';
}

export function PictureHint({ label, count = 0, goal = 1, gesture = 'tap' }: PictureHintProps) {
  const Icon = gesture === 'up' ? MoveUp : gesture === 'across' ? MoveHorizontal : Hand;
  return <div className="picture-hint" role="status">
    <Icon aria-hidden="true" size={19} />
    <span>{label}</span>
    {goal > 1 && <span className="picture-steps" aria-label={`已完成${count}次，共${goal}次`}>
      {Array.from({ length: goal }, (_, i) =>
        <i key={i} data-complete={i < count}>{i < count && <Check size={13} aria-hidden="true" />}</i>)}
    </span>}
  </div>;
}
