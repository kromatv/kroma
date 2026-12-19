import { AirPlayStage } from '@kromatv/app';
import type { MediaItem } from '@kromatv/client/media';
import { sizedImageUrl } from '@kromatv/core';
import { useClient } from '#mobile/lib/session';

/** Where the picture went, over the player, while an AirPlay screen has it. */
export function AirPlayBackdrop({ item, shown }: Readonly<{ item: MediaItem; shown?: boolean }>) {
  const client = useClient();
  if (!shown) {
    return null;
  }
  return <AirPlayStage art={sizedImageUrl(client.media.artwork.backdropFor(item), 780)} />;
}
