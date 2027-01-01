import { VersePuzzle } from './VersePuzzle';
import type { FreeBoard, PlayMode, PuzzleProgress } from '../../types';
import { Explore } from './Explore';
import { FamilyTheater } from './FamilyTheater';
import { FreeStudio } from './FreeStudio';
import type { PlayProps } from './PlayShell';

export function PoetryPlay({ mode, board, puzzle, ...props }: PlayProps & { mode: PlayMode; board: FreeBoard; puzzle?: PuzzleProgress }) {
  if (mode === 'puzzle') return <VersePuzzle {...props} saved={puzzle} />;
  if (mode === 'explore') return <Explore {...props} />;
  if (mode === 'theater') return <FamilyTheater {...props} />;
  return <FreeStudio {...props} board={board} />;
}
