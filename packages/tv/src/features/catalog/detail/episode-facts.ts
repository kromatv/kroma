import type { MediaItem } from '@kromatv/client/media';
import { titleLengthMs } from '@kromatv/core';

const WHOLE = 100;

/** What the viewer did of an episode: `progress` is how much of it they
 * watched, out of 100, and null on one they never started. */
export interface EpisodeSeen {
  watched: boolean;
  progress: number | null;
}

/** How far into an episode under way the viewer is, out of 100. Null on one
 * never started, and on one watched to its end. */
export const percentUnderWay = ({ watched, progress }: EpisodeSeen): number | null =>
  watched ? null : progress;

/** How long is left of an episode from where a press on play would start it. */
export function remainingMs(episode: MediaItem, seen: EpisodeSeen): number {
  return titleLengthMs(episode) * (1 - (percentUnderWay(seen) ?? 0) / WHOLE);
}
