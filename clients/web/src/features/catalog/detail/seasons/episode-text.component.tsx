import { Box, Text, useStyles } from '@kromatv/ui/kit';
import { episodeRowStyles } from '#web/features/catalog/detail/episode-row-styles';

type Props = Readonly<{
  name: string;
  tone: 'text' | 'white/55' | 'white/70';
  facts: string;
  overview: string | null | undefined;
}>;

/** The words of an episode's row: its name, a few facts beside it, and what
 * happens in it. */
export function EpisodeText({ name, tone, facts, overview }: Props) {
  const s = useStyles(episodeRowStyles);
  return (
    <Box minW={0} flex>
      <Box row align="center" gap={10} mb={6}>
        <Text variant="label" lines={1} color={tone} style={s.bold}>
          {name}
        </Text>
        {facts ? (
          <Text variant="meta" color="white/45" shrink={0}>
            {facts}
          </Text>
        ) : null}
      </Box>
      {overview ? (
        <Text variant="meta" color="white/60" lines={2}>
          {overview}
        </Text>
      ) : null}
    </Box>
  );
}
