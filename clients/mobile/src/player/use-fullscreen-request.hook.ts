import { useCallback, useEffect, useRef, useState } from 'react';
import type { PhysicalOrientation } from './physical-orientation';

/** Runs `act` on the next frame, unless the call it hands back comes first. */
export function onNextFrame(act: () => void): () => void {
  const frame = requestAnimationFrame(act);
  return () => cancelAnimationFrame(frame);
}

interface Held {
  posture: PhysicalOrientation | null;
  sensorless: boolean;
  landscape: boolean;
}

/** What the viewer last asked of the player, fullscreen or not, null when it
 * follows the phone. Turning the phone takes it back; on a phone that cannot
 * tell how it is held, so does standing upright after leaving fullscreen. */
export function useFullscreenRequest({ posture, sensorless, landscape }: Held) {
  const [requested, setRequested] = useState<boolean | null>(null);
  const asks = useRef(0);
  const lastPosture = useRef<PhysicalOrientation | null>(null);

  const ask = useCallback((fullscreen: boolean) => {
    asks.current += 1;
    setRequested(fullscreen);
  }, []);

  useEffect(() => {
    const before = lastPosture.current;
    lastPosture.current = posture ?? before;
    if (posture === null || before === null || posture === before) {
      return undefined;
    }
    const asked = asks.current;
    return onNextFrame(() => {
      if (asked === asks.current) {
        setRequested(null);
      }
    });
  }, [posture]);

  const stoodUp = sensorless && requested === false && !landscape;
  useEffect(() => (stoodUp ? onNextFrame(() => setRequested(null)) : undefined), [stoodUp]);

  return { requested, ask };
}
