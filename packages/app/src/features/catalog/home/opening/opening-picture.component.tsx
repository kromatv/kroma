import { entryBackdrop, entryId, type HomeEntry, posterColors } from '@kromatv/core';
import { Img, tintGradient } from '@kromatv/ui/kit';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const BACKDROP_W = 1600;

/** The large picture of a title the home opens on, filling the layer the slideshow moves. */
export function OpeningPicture({ entry }: Readonly<{ entry: HomeEntry }>) {
  const { client, imageUrl } = useAppPlatform();

  return (
    <Img
      src={client && imageUrl(entryBackdrop(client, entry, BACKDROP_W))}
      background={tintGradient(posterColors(entryId(entry)))}
      position="50% 20%"
      priority
      layered
      opaque
      fill
    />
  );
}
