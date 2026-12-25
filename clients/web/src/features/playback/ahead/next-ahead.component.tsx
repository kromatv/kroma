import type { MediaItem } from '@kromatv/client/media';
import { FilmAhead } from '#web/features/playback/ahead/film-ahead.component';
import { isNearEnd } from '#web/features/playback/player-details';
import type { MovieView } from '#web/shared/lib/connection/api';

interface NextAheadProps {
  next: MediaItem | null | undefined;
  markers: MovieView['markers'];
  playhead: Readonly<{ cur: number; dur: number }>;
}

/** Gets what plays next ready as the title on screen runs out. */
export function NextAhead({ next, markers, playhead }: Readonly<NextAheadProps>) {
  return next && isNearEnd(markers, playhead) ? <FilmAhead id={next.id} /> : null;
}
