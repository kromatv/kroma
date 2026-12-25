export const PREVIEW_WIDTH = 148;

interface Bar {
  width: number;
  dur: number;
}

/** The share of a film `dur` seconds long that `at` covers, 0 to 1. */
export function shareOf(at: number, dur: number): number {
  return dur > 0 ? Math.min(1, at / dur) : 0;
}

/** The second of the film under a finger `x` points along the bar. */
export function timeAt(x: number, { width, dur }: Bar): number {
  return Math.max(0, Math.min(dur, (x / width) * dur));
}

/** Where the preview of `share` starts, held inside the bar at both ends. */
export function previewStart(share: number, width: number): number {
  const half = PREVIEW_WIDTH / 2;
  return Math.max(half, Math.min(width - half, share * width)) - half;
}
