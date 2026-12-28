import type { MediaItem } from '@kromatv/client/media';
import type { ReactNode } from 'react';
import { BROWSER_BACKEND } from '#tv/features/playback/browser/browser-backend';
import { PlaybackBackendProvider } from '#tv/features/playback/player/playback-backend';
import { TitleAhead } from '#tv/features/playback/player/title-ahead.component';

/** What gets a title ready on the browser shells. */
export function BrowserAhead({ item }: Readonly<{ item: MediaItem }>): ReactNode {
  return (
    <PlaybackBackendProvider value={BROWSER_BACKEND}>
      <TitleAhead item={item} />
    </PlaybackBackendProvider>
  );
}
