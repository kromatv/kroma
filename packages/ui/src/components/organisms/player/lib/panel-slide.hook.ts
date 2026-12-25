import { useState } from 'react';
import { useMountedThroughExit } from '#ui/lib/motion/mounted-through-exit.hook';

/** How long the picture takes to reach the settings card, and the panel to
 *  reach its edge. One number for both, so the two read as one movement. */
export const CARD_MS = 340;

export interface PanelSlide {
  mounted: boolean;
  shown: boolean;
  /** Bumped on every open. Keyed on, it starts the panel's own state fresh
   *  while the wrapper stays mounted long enough for the exit to play. */
  run: number;
}

/**
 * Keeps the settings panel in the tree while it leaves, so the picture expands
 * from under a panel that is still sliding out rather than one that vanished a
 * frame earlier.
 */
export function usePanelSlide(open: boolean): PanelSlide {
  const mounted = useMountedThroughExit({ shown: open, ms: CARD_MS });
  const [run, setRun] = useState(0);
  const [wasOpen, setWasOpen] = useState(false);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setRun((n) => n + 1);
    }
  }
  return { mounted, shown: open, run };
}
