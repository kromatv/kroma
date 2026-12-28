import type { ReactNode } from 'react';
import { BROWSER_BACKEND } from '#tv/features/playback/browser/browser-backend';
import { PlaybackBackendProvider } from '#tv/features/playback/player/playback-backend';
import { TvPlayer } from '#tv/features/playback/tv-player.component';

/** The player screen on the browser shells. */
export function BrowserPlayer(): ReactNode {
  return (
    <PlaybackBackendProvider value={BROWSER_BACKEND}>
      <TvPlayer />
    </PlaybackBackendProvider>
  );
}
