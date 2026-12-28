// Split out to keep the first bundle small. The legacy build puts it back in one file.

import { lazy } from 'react';
import type { PlaybackPlatform } from '#tv/features/playback/player/playback-backend';
import type { AheadOfPlay } from '#tv/shared/playback/film-ahead.component';

const NOTHING: { default: AheadOfPlay } = { default: () => null };

/** Playback on the browser shells, each part loaded as its own chunk. A title is
 * played all the same where the chunk that gets it ready does not load. */
export const BROWSER_PLAYBACK: PlaybackPlatform = {
  Player: lazy(() =>
    import('#tv/features/playback/browser/browser-player.component').then((m) => ({
      default: m.BrowserPlayer,
    })),
  ),
  Trailer: lazy(() =>
    import('#tv/features/playback/browser/browser-trailer.component').then((m) => ({
      default: m.BrowserTrailer,
    })),
  ),
  Ahead: lazy(() =>
    import('#tv/features/playback/browser/browser-ahead.component').then(
      (m): typeof NOTHING => ({ default: m.BrowserAhead }),
      () => NOTHING,
    ),
  ),
};
