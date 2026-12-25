import type { Size } from '#ui/lib/layout/size';

/** The ramp that keeps a form readable over any cover. */
export const SPLASH_VEIL =
  'linear-gradient(180deg, rgba(8, 8, 10, 0.86) 0%, rgba(8, 8, 10, 0.5) 20%, rgba(8, 8, 10, 0.3) 38%, rgba(8, 8, 10, 0.72) 62%, rgba(8, 8, 10, 0.97) 88%)';

/** The shade behind the form, over the veil. */
export const SPLASH_VIGNETTE =
  'radial-gradient(58% 46% at 50% 50%, rgba(8, 8, 10, 0.72) 0%, rgba(8, 8, 10, 0.34) 58%, rgba(8, 8, 10, 0) 100%)';

/** The part of a cover kept in frame. */
export const COVER_POSITION = '50% 40%';

/** The colour grade of a cover, where filters are drawn. */
export const COVER_FILTER = 'brightness(0.86) saturate(1.02)';

/** How long each cover holds, and how long one dissolves into the next. */
export const COVER_HOLD_MS = 18_000;
export const COVER_FADE_MS = 2800;

/** How far a cover is blown up: at scale S the frame hides (S - 1) / 2 of the width on each side,
 * so raise it with the travel. */
export const COVER_ZOOM = 1.14;
const PAN_X = 0.06;
const PAN_Y = 0.04;

const DRIFT_PX_PER_S = 6;

/** The share of the full pan a cover walks in `ms`, at one speed on any screen. */
export function travelShare({ width, height }: Size, ms: number): number {
  const span = Math.hypot(width * PAN_X * 2, height * PAN_Y * 2);
  return span ? Math.min(1, (DRIFT_PX_PER_S * ms) / 1000 / span) : 0;
}

/** Where a cover shown for `ms` starts its drift, as a share of its box: it ends as far on the
 * other side. */
export function driftStart(box: Size, ms: number): { x: number; y: number } {
  const share = travelShare(box, ms);
  return { x: PAN_X * share, y: PAN_Y * share };
}
