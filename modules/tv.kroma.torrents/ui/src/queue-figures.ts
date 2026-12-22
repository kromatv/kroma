import type { DownloadStatsView, SpeedSample } from './schemas';

/** What a trace can be drawn of. */
export type SpeedField = Exclude<keyof SpeedSample, 'atMs'>;

const HEADROOM = 1.15;

/** How tall a trace is drawn, in pixels. */
export const TRACE_HEIGHT = 30;
const ZERO_LIFT = 5;

/** The range `field` is drawn against: some room above its peak, a strip under
 *  zero so an idle trace is not cut by the edge, and never less than
 *  `quietCeiling` at the top, so next to nothing looks like it. */
export function traceRange(
  samples: readonly SpeedSample[],
  field: SpeedField,
  quietCeiling: number,
): { min: number; max: number } {
  const max = Math.max(quietCeiling, ...samples.map((sample) => sample[field] * HEADROOM));
  return { min: -max * (ZERO_LIFT / (TRACE_HEIGHT - ZERO_LIFT)), max };
}

/** Uploaded over downloaded, or null while nothing was downloaded. */
export function shareRatio({
  totalUploadedBytes,
  totalDownloadedBytes,
}: Pick<DownloadStatsView, 'totalUploadedBytes' | 'totalDownloadedBytes'>): string | null {
  return totalDownloadedBytes > 0 ? (totalUploadedBytes / totalDownloadedBytes).toFixed(2) : null;
}

/** How many downloads are not running yet, or were told to stop for now. */
export function waitingIn(byStatus: DownloadStatsView['byStatus']): number {
  const { queued = 0, paused = 0 } = byStatus;
  return queued + paused;
}
