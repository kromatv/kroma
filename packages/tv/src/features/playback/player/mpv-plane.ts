import type { PlaneRect } from '@kromatv/ui';

const WHOLE_SCREEN: PlaneRect = { x: 0, y: 0, w: 1, h: 1 };

/** The margins that inset mpv's picture into `rect`, or none for the whole screen.
 * mpv's window fills the screen behind the page, so a fraction-rect maps straight
 * to margin ratios, and the picture is letterboxed inside what they leave. */
export function planeMargins(rect: PlaneRect | null): [property: string, ratio: number][] {
  const { x, y, w, h } = rect ?? WHOLE_SCREEN;
  return [
    ['video-margin-ratio-left', x],
    ['video-margin-ratio-top', y],
    ['video-margin-ratio-right', Math.max(0, 1 - (x + w))],
    ['video-margin-ratio-bottom', Math.max(0, 1 - (y + h))],
  ];
}
