import { Box, Icon } from '@kromatv/ui/kit';
import { episodeRowStyles, STILL_WIDTH } from '#web/features/catalog/detail/episode-row-styles';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { Image } from '#web/shared/ui';

/** The picture of a missing episode, or a film strip where the provider has none. */
export function GapStill({ still }: Readonly<{ still: string | null }>) {
  const { client } = useWebRuntime();
  const src = client.media.artwork.resolve(still, STILL_WIDTH);
  return (
    <Box bg="white/4" style={episodeRowStyles.still}>
      {src ? (
        <>
          <Image src={src} fit="cover" fill style={episodeRowStyles.dimmed} />
          <Box fill style={episodeRowStyles.scrim} />
        </>
      ) : (
        <Icon name="movie" size={26} color="white/35" />
      )}
    </Box>
  );
}
