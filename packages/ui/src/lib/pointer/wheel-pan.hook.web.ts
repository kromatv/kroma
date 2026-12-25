// For the virtual grid only: it moves its rows and has no overflow to catch a wheel. A rail is a
// real scroller.

import { type RefObject, useEffect } from 'react';
import type { ScrollView, View } from 'react-native';

type WheelHost = RefObject<View | ScrollView | null>;

const LINE_PX = 16;

function unitPx(mode: number, viewport: number): number {
  if (mode === WheelEvent.DOM_DELTA_LINE) {
    return LINE_PX;
  }
  if (mode === WheelEvent.DOM_DELTA_PAGE) {
    return viewport;
  }
  return 1;
}

/**
 * Reports raw px along whichever axis moved more and consumes the gesture.
 * Only for a list that owns its surface's scroll entirely; anything that
 * scrolls one axis while the page owns the other must be a real scroller.
 */
function useWheelTravel(ref: WheelHost, onTravel: (delta: number) => void, enabled = true): void {
  useEffect(() => {
    // react-native-web's View is the DOM node, though the types do not say so.
    const node = ref.current as unknown as HTMLElement | null;
    if (!node || !enabled) {
      return undefined;
    }
    const onWheel = (event: WheelEvent) => {
      // ctrl + wheel is the browser's pinch zoom.
      if (event.ctrlKey) {
        return;
      }
      const x = event.deltaX * unitPx(event.deltaMode, window.innerWidth);
      const y = event.deltaY * unitPx(event.deltaMode, window.innerHeight);
      const delta = Math.abs(x) > Math.abs(y) ? x : y;
      if (delta === 0) {
        return;
      }
      event.preventDefault();
      onTravel(delta);
    };
    // Not passive: the handler calls preventDefault.
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener('wheel', onWheel);
  }, [ref, onTravel, enabled]);
}

export type { WheelHost };
export { useWheelTravel };
