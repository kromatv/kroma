import type { ArtRole } from '@kromatv/client/media';
import { Box, Img } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

import { ART_SHAPE } from '#web/features/catalog/artwork/art-shape';
import { useAuth } from '#web/shared/lib/providers/auth';

/** One of a title's pictures filling the box it is put in, a logo whole on the
 * box's own ground, or `fallback` where there is none. */
export function ArtworkPicture({
  role,
  url,
  fallback,
}: Readonly<{ role: ArtRole; url: string | null; fallback?: ReactNode }>) {
  const { client } = useAuth();
  const { fit, inset, pixels } = ART_SHAPE[role];
  return (
    <Box fill p={inset}>
      <Box flex>
        <Img
          src={client.media.artwork.resolve(url, pixels)}
          alt=""
          fill
          fit={fit}
          fallback={fallback}
        />
      </Box>
    </Box>
  );
}
