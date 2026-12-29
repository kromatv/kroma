import { RequestStatusChip } from '@kromatv/admin';
import type { DiscoverEntry } from '@kromatv/client/discovery';
import type { RequestStatus } from '@kromatv/client/requests';
import { sizedImageUrl } from '@kromatv/core';
import { Box, Img, motion, rhythm, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { imageUrl } from '#web/shared/lib/connection/api';

interface CardArtProps {
  entry: DiscoverEntry;
  width?: number;
  status: RequestStatus | null;
}

/** The poster of a title to discover, or its name where there is none to draw, under
 * where the title stands. */
export function CardArt({ entry, width = rhythm.cardWidth, status }: Readonly<CardArtProps>) {
  const [broken, setBroken] = useState(false);
  const poster = sizedImageUrl(imageUrl(entry.posterUrl), width);
  return (
    <>
      {poster && !broken ? (
        <Img
          src={poster}
          alt={entry.title}
          radius="xl"
          fill
          duration={motion.duration.base}
          onError={() => setBroken(true)}
        />
      ) : (
        <Box fill justify="flex-end" p={12}>
          <Text variant="label" color="white/90" lines={3}>
            {entry.title}
          </Text>
        </Box>
      )}
      <Box absolute start={12} top={12} gap={8}>
        {status ? (
          <RequestStatusChip status={status} variant="card" progress={entry.requestProgress} />
        ) : null}
      </Box>
    </>
  );
}
