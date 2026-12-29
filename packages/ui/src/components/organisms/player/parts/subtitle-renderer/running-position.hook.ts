import { useEffect, useRef, useState } from 'react';

const TICK_MS = 120;
const MAX_LEAD_SEC = 1;

export interface PlaybackClock {
  positionSec: number;
  playing: boolean;
}

function useRunningPosition({ positionSec, playing }: PlaybackClock): () => number {
  const report = useRef({ sec: 0, at: 0 });

  useEffect(() => {
    report.current = { sec: positionSec, at: performance.now() };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a picture that starts again runs on from now, not from when it stopped.
  }, [positionSec, playing]);

  return () => {
    const { sec, at } = report.current;
    return playing ? sec + Math.min((performance.now() - at) / 1000, MAX_LEAD_SEC) : sec;
  };
}

/** What `at` gives for the position, null while there is no `at`. The position
 * runs on by itself for up to a second between two reports, so a coarse engine
 * clock stays in sync. */
export function useAtPosition<T>(clock: PlaybackClock, at: ((sec: number) => T) | null): T | null {
  const [shown, setShown] = useState<T | null>(null);
  const runningPosition = useRunningPosition(clock);

  if (at === null && shown !== null) {
    setShown(null);
  }

  useEffect(() => {
    if (at === null) {
      return undefined;
    }
    const tick = () => {
      const now = at(runningPosition());
      setShown(() => now);
    };
    tick();
    const id = setInterval(tick, TICK_MS);
    return () => clearInterval(id);
  }, [at, runningPosition]);

  return shown;
}
