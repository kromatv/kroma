import { usePreviewClips } from '@kromatv/ui';
import { useLineKeys } from '@kromatv/ui/kit';
import { useState } from 'react';
import { arrowStep } from '#app/shared/layout/pager';
import { useAutoTurn, useHold, usePause, useTurns } from '../use-hero-pager.hook';

function useClips() {
  const { offered, mode } = usePreviewClips();
  const [playing, setPlaying] = useState(false);
  const [seen, setSeen] = useState(false);
  const onShow = (shown: boolean) => {
    setPlaying(shown);
    setSeen(seen || shown);
  };
  return { playing, hasClips: seen && offered && mode !== 'off', onShow };
}

interface OpeningTurnsOptions {
  /** How many titles there are to turn to. */
  count: number;
  inFront: boolean;
}

/** Which title the opening is on and what turns it to the next. A title stays as long as its clip
 *  plays, and gives way as it ends. */
export function useOpeningTurns({ count, inFront }: Readonly<OpeningTurnsOptions>) {
  const { page, turnTo, turnBy } = useTurns(count);
  const { held, box, scroll } = useHold();
  const { paused, toggle } = usePause();
  const keys = useLineKeys();
  const { playing, hasClips, onShow } = useClips();
  const free = inFront && !held && !paused;
  const turning = useAutoTurn({ count, page, running: free && !playing, turnTo });
  const onKeyDown = (event: Readonly<{ nativeEvent: { key: string } }>) =>
    turnBy(arrowStep(event.nativeEvent.key, keys));
  const { onTouchStart, onTouchEnd, onTouchCancel } = scroll;
  return {
    page,
    turnTo,
    turning,
    paused,
    toggle,
    hasClips,
    clip: { paused, onShow, onEnd: () => (free ? turnBy(1) : undefined) },
    foot: box,
    stage: { onKeyDown, onTouchStart, onTouchEnd, onTouchCancel },
  };
}
