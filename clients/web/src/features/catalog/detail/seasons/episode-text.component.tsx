import { Box, Text } from '@kromatv/ui/kit';
import { episodeRowStyles } from '#web/features/catalog/detail/episode-row-styles';

type Props = Readonly<{
  name: string;
  tone: 'text' | 'white/55' | 'white/70';
  facts: string;
  overview: string | null | undefined;
}>;

/** The words of an episode's row: its name, a few facts under it, and what
 * happens in it. */
export function EpisodeText({ name, tone, facts, overview }: Props) {
  return (
    <Box minW={0} flex gap={4}>
      <Text variant="label" lines={2} color={tone} style={episodeRowStyles.bold}>
        {name}
      </Text>
      <Text variant="meta" color="white/55">
        {facts}
      </Text>
      {overview ? (
        <Text variant="meta" color="white/60" lines={2} mt={2}>
          {overview}
        </Text>
      ) : null}
    </Box>
  );
}
