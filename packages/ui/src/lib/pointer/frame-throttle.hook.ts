import { useEffect, useState } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';

/** What `useFrameThrottle` hands back: `push` offers a value, `flush` runs a
 *  held one at once. */
export interface FrameThrottle<T> {
  push: (value: T) => void;
  flush: () => void;
}

interface Pending<T> {
  held: { value: T } | null;
  frame: number | null;
}

function cancelFrame<T>(pending: Pending<T>) {
  if (pending.frame !== null) {
    cancelAnimationFrame(pending.frame);
    pending.frame = null;
  }
}

function release<T>(pending: Pending<T>, run: (value: T) => void) {
  const next = pending.held;
  pending.held = null;
  if (next) {
    run(next.value);
  }
}

function frameThrottle<T>(run: (value: T) => void) {
  const pending: Pending<T> = { held: null, frame: null };
  const tick = () => {
    pending.frame = pending.held ? requestAnimationFrame(tick) : null;
    release(pending, run);
  };
  const push = (value: T) => {
    if (pending.frame !== null) {
      pending.held = { value };
      return;
    }
    pending.frame = requestAnimationFrame(tick);
    run(value);
  };
  const flush = () => {
    cancelFrame(pending);
    release(pending, run);
  };
  return { push, flush, cancel: () => cancelFrame(pending) };
}

/** Runs `run` at most once a frame: the first value pushed goes through at
 *  once, and of the ones pushed while that frame lasts only the latest runs,
 *  as the next frame starts. A gesture that ends mid-frame calls `flush`, so
 *  where the finger stopped is never dropped. */
export function useFrameThrottle<T>(run: (value: T) => void): FrameThrottle<T> {
  const call = useStableCallback(run);
  const [throttle] = useState(() => frameThrottle(call));
  useEffect(() => throttle.cancel, [throttle]);
  return throttle;
}
