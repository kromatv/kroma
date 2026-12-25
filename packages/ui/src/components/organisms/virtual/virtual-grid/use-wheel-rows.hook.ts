// The grid's strip is translated, so it cannot be a scroll container: this returns a fractional
// row, and null hands the strip back to the row transition.

import { type RefObject, useEffect, useRef, useState } from 'react';
import type { View } from 'react-native';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useWheelTravel } from '#ui/lib/pointer/wheel-pan.hook';
import type { GridRows } from './grid-rows';

// So an inertia tail's sparse events do not each snap.
const SNAP_AFTER_MS = 160;

/**
 * Returns the fractional row index to render the strip at, or null when no
 * gesture is running.
 */
export function useWheelScroll(
  viewport: RefObject<View | null>,
  rows: GridRows,
  lastRow: number,
  headerRows: number,
  rowPitch: number,
): number | null {
  const [fraction, setFraction] = useState<number | null>(null);
  // A wheel is faster than React, so the maths never reads state.
  const frac = useRef(0);
  const active = useRef(false);
  const committed = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (settle.current) {
        clearTimeout(settle.current);
      }
    };
  }, []);

  const focusRow = useStableCallback((row: number) => rows.focus(row));
  const startRow = useStableCallback(() => rows.focusedRow);

  const lastIndex = lastRow + headerRows;

  const pan = (delta: number) => {
    if (!active.current) {
      active.current = true;
      frac.current = startRow();
      committed.current = Math.round(frac.current);
    }
    frac.current = Math.min(lastIndex, Math.max(0, frac.current + delta / rowPitch));
    setFraction(frac.current);
    const nearest = Math.round(frac.current);
    if (nearest !== committed.current) {
      committed.current = nearest;
      focusRow(nearest);
    }
    if (settle.current) {
      clearTimeout(settle.current);
    }
    settle.current = setTimeout(() => {
      active.current = false;
      setFraction(null);
    }, SNAP_AFTER_MS);
  };
  useWheelTravel(viewport, pan);

  return fraction;
}
