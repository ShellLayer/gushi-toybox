import type { FreeBoard, PlayMode } from '../../types';
import { Explore } from './Explore';
import { FamilyTheater } from './FamilyTheater';
import { FreeStudio } from './FreeStudio';
import type { PlayProps } from './PlayShell';

export function PoetryPlay({ mode, board, ...props }: PlayProps & { mode: PlayMode; board: FreeBoard }) {
  if (mode === 'explore') return <Explore {...props} />;
  if (mode === 'theater') return <FamilyTheater {...props} />;
  return <FreeStudio {...props} board={board} />;
}
