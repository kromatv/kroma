import { Box, Text } from '@kromatv/ui/kit';
import { episodeRowStyles } from '#web/features/catalog/detail/episode-row-styles';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { Image } from '#web/shared/ui';

/** The picture of a missing episode, or its number where the provider has none. */
export function GapStill({ episode, still }: Readonly<{ episode: number; still: string | null }>) {
  const { client } = useWebRuntime();
  const src = client.media.artwork.resolve(still);
  return (
    <Box bg="white/4" style={episodeRowStyles.still}>
      {src ? (
        <>
          <Image src={src} fit="cover" fill style={episodeRowStyles.dimmed} />
          <Box fill style={episodeRowStyles.scrim} />
        </>
      ) : (
        <Text variant="label" color="white/35" style={episodeRowStyles.bold}>
          {String(episode)}
        </Text>
      )}
    </Box>
  );
}
