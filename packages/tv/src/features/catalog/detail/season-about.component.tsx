import type { Season } from '@kromatv/client/media';
import { seasonTitle } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';
import { LongText } from '#tv/features/catalog/long-text.component';

const READABLE = 1100;

interface SeasonAboutProps {
  season: Season;
  showTitle: string;
}

/** The name and the summary of the season on screen, when it has either of
 * its own. */
export function SeasonAbout({ season, showTitle }: Readonly<SeasonAboutProps>) {
  const t = useT();
  if (!season.name && !season.overview) {
    return null;
  }
  const { title } = seasonTitle(t, season);
  return (
    <Box gap={14} maxW={READABLE} mb={24}>
      <Text variant="headingTv" lines={1}>
        {title}
      </Text>
      {season.overview ? (
        <LongText kicker={showTitle} title={title}>
          {season.overview}
        </LongText>
      ) : null}
    </Box>
  );
}
