import { activeCueText, type Cue } from '@kromatv/core';
import { useCallback, useEffect, useRef, useState } from 'react';

const TICK_MS = 120;
const MAX_LEAD_SEC = 1;

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

interface PlaybackClock {
  positionSec: number;
  playing: boolean;
}

function useRunningPosition({ positionSec, playing }: PlaybackClock): () => number {
  const report = useRef({ sec: 0, at: 0 });

  useEffect(() => {
    report.current = { sec: positionSec, at: now() };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a picture that starts again runs on from now, not from when it stopped.
  }, [positionSec, playing]);

  return useCallback(() => {
    const { sec, at } = report.current;
    return playing ? sec + Math.min((now() - at) / 1000, MAX_LEAD_SEC) : sec;
  }, [playing]);
}

/** The line to draw, empty between two cues. The position runs on by itself for
 * up to a second between two reports, so a coarse engine clock stays in sync. */
export function useCueLine({
  cues,
  seekNonce,
  ...clock
}: PlaybackClock & { cues: Cue[]; seekNonce?: number }): string {
  const [line, setLine] = useState('');
  const hint = useRef(0);
  const runningPosition = useRunningPosition(clock);

  if (cues.length === 0 && line !== '') {
    setLine('');
  }

  useEffect(() => {
    hint.current = 0;
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- reset only on a new track or a seek.
  }, [cues, seekNonce]);

  useEffect(() => {
    if (cues.length === 0) {
      return undefined;
    }
    const tick = () => {
      const { text, index } = activeCueText(cues, runningPosition(), hint.current);
      hint.current = index;
      setLine(text);
    };
    tick();
    const id = setInterval(tick, TICK_MS);
    return () => clearInterval(id);
  }, [cues, runningPosition]);

  return line;
}
