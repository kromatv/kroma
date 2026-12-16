import { breakpoint } from '@kromatv/ui/kit';

const WINDOW_SHARE = 0.6;
const REGULAR_ASPECT = 0.6;
const TALLEST = 640;
const BACKDROP_ASPECT = 16 / 9;
const WIDEST_ART = 1280;

/** How tall a title page's artwork stands in a window: three fifths of a phone's
 *  height, and from the `md` width no more than three fifths of the width either,
 *  never past 640. */
export function heroHeight(frame: Readonly<{ width: number; height: number }>): number {
  const cap =
    frame.width < breakpoint.md ? TALLEST : Math.min(TALLEST, frame.width * REGULAR_ASPECT);
  return Math.round(Math.min(frame.height * WINDOW_SHARE, cap));
}

/** How wide to ask for a backdrop that covers a title page's artwork in a
 *  window: a phone's tall frame crops the sides of a 16:9 picture, so the
 *  picture has to be wider than the window to stay sharp. */
export function heroArtWidth(frame: Readonly<{ width: number; height: number }>): number {
  const covering = Math.max(frame.width, heroHeight(frame) * BACKDROP_ASPECT);
  return Math.round(Math.min(WIDEST_ART, covering));
}
