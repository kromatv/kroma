import type { MediaItem } from '@kromatv/client/media';
import type { GoogleCastChoice, GoogleCastStream } from './plan';

/** One title on a Google Cast TV, as this sender loaded it. `originSec` is the
 *  second of the title the TV's clock counts from (an anchored remux starts
 *  there), `rendition` the subtitle a remux master carries, `textPending`
 *  whether that rendition still waits to be switched on, `rung` the index into
 *  `GOOGLE_CAST_RUNGS` it plays on, and `playedAt` when the TV first showed a
 *  picture of it. */
export interface Casting {
  item: MediaItem;
  stream: GoogleCastStream;
  choice: GoogleCastChoice;
  rendition: number | null;
  textPending: boolean;
  rung: number;
  originSec: number;
  playedAt: number | null;
  pausedAt: number | null;
}

/** Where the title's playhead was at `at`, in ms of the title, and whether it
 *  was moving. */
export interface Playhead {
  positionMs: number;
  playing: boolean;
  at: number;
}

/** Why an order did not reach the TV, as a message key. `cast.notChosen` is a
 *  chooser closed with no device picked. */
export type GoogleCastFailure = 'cast.failed' | 'cast.titleGone' | 'cast.notChosen';

/** The playhead counted forward to `now`, never past `durationMs` when known. */
export function countedPosition(
  playhead: Playhead | null,
  durationMs: number | null,
  now: number,
): number {
  if (!playhead) {
    return 0;
  }
  const counted = playhead.positionMs + (playhead.playing ? Math.max(0, now - playhead.at) : 0);
  return durationMs ? Math.min(counted, durationMs) : counted;
}
