import { Box, Text, useStyles } from '@kromatv/ui/kit';
import { episodeRowStyles, STILL_W } from '#web/features/catalog/detail/episode-row-styles';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { Image } from '#web/shared/ui';

/** The picture of a missing episode, or its number where the provider has none. */
export function GapStill({ episode, still }: Readonly<{ episode: number; still: string | null }>) {
  const { client } = useWebRuntime();
  const s = useStyles(episodeRowStyles);
  const src = client.media.artwork.resolve(still);
  return (
    <Box w={STILL_W} aspect={16 / 9} shrink={0} center overflow="hidden" radius="md" bg="white/4">
      {src ? (
        <>
          <Image src={src} fit="cover" fill style={s.dimmed} />
          <Box fill style={s.scrim} />
        </>
      ) : (
        <Text variant="label" color="white/35" style={s.bold}>
          {String(episode)}
        </Text>
      )}
    </Box>
  );
}
