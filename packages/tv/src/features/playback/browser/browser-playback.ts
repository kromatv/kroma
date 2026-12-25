// Split out to keep the first bundle small. The legacy build puts it back in one file.

import { lazy } from 'react';
import type { PlaybackPlatform } from '#tv/features/playback/player/playback-backend';

/** Playback on the browser shells, the player and the trailer each loaded as
 * their own chunk. */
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
};
