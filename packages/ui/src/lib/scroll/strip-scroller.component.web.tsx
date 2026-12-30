import { useEffect, useRef, useState } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useWheelTravel } from '#ui/lib/pointer/wheel-pan.hook';
import { held, type StripScrollerProps } from './strip-scroller-types';

const RESTS_AFTER_MS = 160;

/** Lets a hand move a strip the focus moves by a translation. */
export function StripScroller(props: Readonly<StripScrollerProps>) {
  const { axis, offset, reach, surface, onTravel, children } = props;
  const [still, setStill] = useState(false);
  // A wheel is faster than React, so the maths never reads state.
  const at = useRef<number | null>(null);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(rest.current), []);

  const turn = useStableCallback((delta: number) => {
    const next = held((at.current ?? offset) + delta, reach);
    // At its end already: the page around has the wheel, but not one that turns sideways, which
    // would take a browser back a page.
    if (at.current === null && next === offset) {
      return axis === 'x';
    }
    at.current = next;
    setStill(true);
    onTravel(next);
    clearTimeout(rest.current);
    rest.current = setTimeout(() => {
      at.current = null;
      setStill(false);
    }, RESTS_AFTER_MS);
    return true;
  });
  useWheelTravel(surface, turn, { sideways: axis === 'x' });

  return children({ offset, still });
}
