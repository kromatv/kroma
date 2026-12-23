import { useEffect, useRef, useState } from 'react';
import type { PlayerMarker } from '../media-types';
import { useChanged } from './use-changed.hook';
import { useCountdown } from './use-countdown.hook';

const CREDITS_TAIL = 30;
const AUTO_NEXT = 5;

function creditsStart(markers: readonly PlayerMarker[] | undefined, dur: number): number {
  const credits = markers?.find((m) => m.kind === 'credits');
  return credits ? credits.startMs / 1000 : dur - CREDITS_TAIL;
}

const isWithin = (cur: number, start: number) => start > 0 && cur >= start;

function useAdvanceOnce({ due, onAdvance }: { due: boolean; onAdvance: () => void }): void {
  const advanced = useRef(false);
  useEffect(() => {
    if (due && !advanced.current) {
      advanced.current = true;
      onAdvance();
    }
  }, [due, onAdvance]);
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
  const armed = hasNext && !cancelled;
  const show = armed && !seeking && isWithin(cur, creditsStart(markers, dur));
  useChanged(cancelOn, () => setCancelled((was) => was || show));
  const secondsLeft = useCountdown({ from: AUTO_NEXT, running: show });
  useAdvanceOnce({ due: armed && (endedNonce > 0 || secondsLeft === 0), onAdvance });
  const cancel = () => {
    setCancelled(true);
    onCancel?.();
  };
  return { show, secondsLeft, total: AUTO_NEXT, cancel };
}
