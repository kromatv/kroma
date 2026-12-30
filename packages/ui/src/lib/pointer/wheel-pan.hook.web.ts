// For a strip that is moved by a translation and has no overflow to catch a wheel.

import { useEffect } from 'react';
import type { WheelHost, WheelTravel, WheelTravelOptions } from './wheel-pan.hook';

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
 * Reports raw px along whichever axis moved more, and consumes the wheel `onTravel` took.
 */
function useWheelTravel(
  ref: WheelHost,
  onTravel: WheelTravel,
  { enabled = true, sideways = false }: Readonly<WheelTravelOptions> = {},
): void {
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
      if (delta === 0 || (sideways && delta !== x)) {
        return;
      }
      if (onTravel(delta)) {
        event.preventDefault();
      }
    };
    // Not passive: the handler calls preventDefault.
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener('wheel', onWheel);
  }, [ref, onTravel, enabled, sideways]);
}

export type { WheelHost, WheelTravel, WheelTravelOptions };
export { useWheelTravel };
