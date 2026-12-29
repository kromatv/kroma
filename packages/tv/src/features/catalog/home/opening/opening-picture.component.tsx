import { entryBackdrop, entryId, type HomeEntry, posterColors } from '@kromatv/core';
import { Img, tintGradient } from '@kromatv/ui/kit';
import { useClient } from '#tv/shared/navigation/router';

// A backdrop master is a TMDB w1280, so nothing sharper exists.
const WIDEST = 1280;

/** The large picture of a title, filling the layer a slideshow moves. */
export function OpeningPicture({ entry }: Readonly<{ entry: HomeEntry }>) {
  return (
    <Img
      src={entryBackdrop(useClient(), entry, WIDEST)}
      background={tintGradient(posterColors(entryId(entry)))}
      position="50% 22%"
      priority
      layered
      opaque
      fill
    />
  );
}
