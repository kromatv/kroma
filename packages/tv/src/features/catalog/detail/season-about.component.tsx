import type { Season } from '@kromatv/client/media';
import { seasonTitle } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';

const READABLE = 1100;

/** The name and the summary of the season on screen, when it has either of
 * its own. */
export function SeasonAbout({ season }: Readonly<{ season: Season }>) {
  const t = useT();
  if (!season.name && !season.overview) {
    return null;
  }
  return (
    <Box gap={10} maxW={READABLE}>
      <Text variant="headingTv" lines={1}>
        {seasonTitle(t, season).title}
      </Text>
      {season.overview ? (
        <Text variant="bodyTv" lines={3} color="text/82">
          {season.overview}
        </Text>
      ) : null}
    </Box>
  );
}
