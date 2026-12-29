import { useEffect, useState } from 'react';
import type { StageId } from '#site/lib/download-stage/plan';

/** How long the stage takes to go dark, in milliseconds: the `transition` of `.device-stage`. */
export const DARK_AFTER = 220;

/**
 * Changes what stands on the stage in the dark: the light goes down, the next
 * thing takes the place, and the light is back once that can be seen.
 */
export function useStaging(stage: StageId) {
  const [shown, setShown] = useState(stage);
  const [arrived, setArrived] = useState<StageId | null>(null);
  useEffect(() => {
    if (shown === stage) {
      return undefined;
    }
    const change = setTimeout(() => setShown(stage), DARK_AFTER);
    return () => clearTimeout(change);
  }, [shown, stage]);
  const isOnItsWay = arrived !== null && arrived !== shown;
  return { shown, isDark: shown !== stage || isOnItsWay, onArrive: setArrived };
}
