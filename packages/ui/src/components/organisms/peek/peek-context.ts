import { partContext } from '#ui/lib/parts/part-context';
import type { AnchorRect } from '#ui/lib/popup/anchor';

export interface PeekState {
  /** False until the surface has been painted once, and from the moment it closes. */
  shown: boolean;
  /** The control it was opened from, as it stood in the window. Null without one, undefined
   *  until it is measured. */
  source: AnchorRect | null | undefined;
  still: boolean;
}

export const [PeekContext, usePeek] = partContext<PeekState>('Peek.Root');
