// A render with the same full buffer must not submit again: it arms below the length and fires on
// first reaching it.

import { useLayoutEffect, useRef } from 'react';

/**
 * Returns a stable `report(value)`. Call it whenever the buffer changes - from
 * an event handler, or from an effect keyed on the value - and it fires
 * `onComplete` on the transition into a full buffer and never again until the
 * buffer drops back below `length`.
 *
 * `length` and `onComplete` are read through a ref rather than closed over, so
 * the returned function keeps one identity for the field's lifetime: an effect
 * that depends on it does not re-run every time the parent re-renders with a
 * fresh callback.
 */
export function useCompleteOnce(
  length: number,
  onComplete?: (value: string) => void,
): (value: string) => void {
  const completed = useRef(false);
  const latest = useRef({ length, onComplete });
  useLayoutEffect(() => {
    latest.current = { length, onComplete };
  });

  return (value: string) => {
    const { length: max, onComplete: fire } = latest.current;
    if (value.length < max) {
      completed.current = false;
      return;
    }
    if (completed.current) {
      return;
    }
    completed.current = true;
    fire?.(value);
  };
}
