import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';

/** What a device's own panel says of the title that plays. */
export interface NowPlaying {
  title: string;
  artist?: string;
  artwork?: string;
}

/** `item` as a phone's lock screen and a computer's media controls show it. */
export function nowPlayingOf(client: KromaClient, item: MediaItem): NowPlaying {
  const { metadata } = item;
  return {
    title: metadata?.title ?? item.title,
    artist: item.showTitle ?? undefined,
    artwork: client.media.artwork.resolve(metadata?.posterUrl) ?? undefined,
  };
}
