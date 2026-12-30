import type { MediaItem } from '@kromatv/client/media';
import { episodeTag, posterGradient } from '@kromatv/core';
import { Box, Img, Text } from '@kromatv/ui/kit';
import { useAppPlatform, useSignedInClient } from '#app/shared/platform/app-platform';

const STILL_WIDTH = 96;
const STILL_HEIGHT = 54;

/** What a room will play: the picture of `item` beside `title`, and for an
 *  episode its number and its name. */
export function TitleStrip({ item, title }: Readonly<{ item: MediaItem; title: string }>) {
  const { imageUrl } = useAppPlatform();
  const { artwork } = useSignedInClient().media;
  const still = artwork.backdropFor(item, STILL_WIDTH);
  const episode = [episodeTag(item), item.episodeTitle].filter(Boolean).join(' · ');
  return (
    <Box row align="center" gap={14}>
      <Box w={STILL_WIDTH} h={STILL_HEIGHT} shrink={0}>
        <Img src={still && imageUrl(still)} background={posterGradient(title)} radius="sm" fill />
      </Box>
      <Box flex minW={0} gap={2} align="flex-start">
        <Text variant="label" lines={2}>
          {title}
        </Text>
        {episode ? (
          <Text variant="meta" color="textMuted" lines={2}>
            {episode}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}
