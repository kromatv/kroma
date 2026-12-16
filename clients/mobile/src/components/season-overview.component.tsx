import type { Season } from '@kromatv/client/media';
import { Box } from '@kromatv/ui/kit';
import { ExpandableText } from '#mobile/components/ui';

/** The summary of the season on screen, when it has one of its own. */
export function SeasonOverview({ season }: Readonly<{ season: Season | undefined }>) {
  if (!season?.overview) {
    return null;
  }
  return (
    <Box mb={8}>
      <ExpandableText>{season.overview}</ExpandableText>
    </Box>
  );
}
