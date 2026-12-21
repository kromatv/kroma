import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlayerMarker } from '../media-types';

const CREDITS_TAIL = 30;
const AUTO_NEXT = 5;

interface CallOff {
  on: unknown;
  running: boolean;
  callOff: () => void;
}

function useCalledOff({ on, running, callOff }: CallOff): void {
  const [seen, setSeen] = useState(on);
  if (seen !== on) {
    setSeen(on);
    if (running) {
      callOff();
    }
  }
}

export interface CreditsState {
  show: boolean;
  secondsLeft: number;
  total: number;
  cancel: () => void;
}

/**
 * Credits-aware next-episode autoplay (§11). Shows the card once playback enters
 * the `credits` marker (or the last {@link CREDITS_TAIL}s when unmarked), runs a
 * fixed 5s countdown that advances at 0, and also advances on the real end. The
 * countdown is frozen during a scrub, so seeking near the end never teleports.
 * `cancelOn` changing while the card shows calls it off, as `cancel` does, and
 * only `cancel` tells `onCancel`.
 */
export function usePlayerCredits(opts: {
  markers?: readonly PlayerMarker[];
  dur: number;
  cur: number;
  seeking: boolean;
  endedNonce: number;
  hasNext: boolean;
  onAdvance: () => void;
  onCancel?: () => void;
  cancelOn?: unknown;
}): CreditsState {
  const { markers, dur, cur, seeking, endedNonce, hasNext, onAdvance, onCancel, cancelOn } = opts;
  const [cancelled, setCancelled] = useState(false);
  const advancedRef = useRef(false);

  const advance = useCallback(() => {
    if (advancedRef.current) {
      return;
    }
    advancedRef.current = true;
    onAdvance();
  }, [onAdvance]);

  const credits = (markers ?? []).find((m) => m.kind === 'credits');
  const creditsAt = credits ? credits.startMs / 1000 : dur - CREDITS_TAIL;
  const show = hasNext && !cancelled && !seeking && creditsAt > 0 && cur >= creditsAt;
  useCalledOff({ on: cancelOn, running: show, callOff: () => setCancelled(true) });

  const [secondsLeft, setSecondsLeft] = useState(AUTO_NEXT);
  const [wasShown, setWasShown] = useState(show);
  if (wasShown !== show) {
    setWasShown(show);
    setSecondsLeft(AUTO_NEXT);
  }
  useEffect(() => {
    if (!show) {
      return undefined;
    }
    const id = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [show]);

  useEffect(() => {
    if (show && secondsLeft === 0) {
      advance();
    }
  }, [show, secondsLeft, advance]);

  // Reaching the real end advances too (covers streams that stop early).
  useEffect(() => {
    if (endedNonce > 0 && hasNext && !cancelled) {
      advance();
    }
  }, [endedNonce, hasNext, cancelled, advance]);

  const cancel = () => {
    setCancelled(true);
    onCancel?.();
  };
  return { show, secondsLeft, total: AUTO_NEXT, cancel };
}
