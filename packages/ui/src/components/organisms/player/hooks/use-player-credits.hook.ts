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

function creditsStart(markers: readonly PlayerMarker[] | undefined, dur: number): number {
  const credits = markers?.find((m) => m.kind === 'credits');
  return credits ? credits.startMs / 1000 : dur - CREDITS_TAIL;
}

function useAdvanceOnce(onAdvance: () => void): () => void {
  const advancedRef = useRef(false);
  return useCallback(() => {
    if (!advancedRef.current) {
      advancedRef.current = true;
      onAdvance();
    }
  }, [onAdvance]);
}

interface Countdown {
  show: boolean;
  advance: () => void;
}

function useCountdown({ show, advance }: Countdown): number {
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
  return secondsLeft;
}

interface TheEnd {
  endedNonce: number;
  armed: boolean;
  advance: () => void;
}

function useAdvanceAtTheEnd({ endedNonce, armed, advance }: TheEnd): void {
  useEffect(() => {
    if (endedNonce > 0 && armed) {
      advance();
    }
  }, [endedNonce, armed, advance]);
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
  const advance = useAdvanceOnce(onAdvance);
  const start = creditsStart(markers, dur);
  const armed = hasNext && !cancelled;
  const show = armed && !seeking && start > 0 && cur >= start;
  useCalledOff({ on: cancelOn, running: show, callOff: () => setCancelled(true) });
  const secondsLeft = useCountdown({ show, advance });
  useAdvanceAtTheEnd({ endedNonce, armed, advance });
  const cancel = () => {
    setCancelled(true);
    onCancel?.();
  };
  return { show, secondsLeft, total: AUTO_NEXT, cancel };
}
