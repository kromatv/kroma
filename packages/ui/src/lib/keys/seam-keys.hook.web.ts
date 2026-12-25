// Taken on the capture phase: the navigator listens on the bubble phase and never sees the press
// that moved a seam.

import { useCapturedKeys } from '#ui/lib/keys/captured-keys.hook';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';
import type { ResizableKeysOptions } from './seam-keys-types';

// Tizen and webOS name the directions without the `Arrow` prefix.
const MOVES: Record<string, { orientation: GroupOrientation; towards: -1 | 1 }> = {
  ArrowLeft: { orientation: 'horizontal', towards: -1 },
  ArrowRight: { orientation: 'horizontal', towards: 1 },
  ArrowUp: { orientation: 'vertical', towards: -1 },
  ArrowDown: { orientation: 'vertical', towards: 1 },
  Left: { orientation: 'horizontal', towards: -1 },
  Right: { orientation: 'horizontal', towards: 1 },
  Up: { orientation: 'vertical', towards: -1 },
  Down: { orientation: 'vertical', towards: 1 },
};

const RELEASES = new Set(['Enter', 'Escape', ' ', 'Backspace']);

function useResizableKeys({ held, orientation, onNudge, onRelease }: ResizableKeysOptions): void {
  useCapturedKeys(
    (event) => {
      const move = MOVES[event.key];
      if (!move && !RELEASES.has(event.key)) {
        return;
      }
      event.preventDefault();
      // All four directions: focus must not leave a seam that is still held.
      event.stopPropagation();
      if (!move) {
        onRelease();
      } else if (move.orientation === orientation) {
        onNudge(move.towards);
      }
    },
    { listening: held },
  );
}

export { useResizableKeys };
