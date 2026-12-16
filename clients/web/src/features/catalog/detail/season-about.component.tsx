import { seasonTitle } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, classes, Text, useStyles } from '@kromatv/ui/kit';

import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import { page } from '#web/shared/ui';

const READABLE = 760;

/** The name and the summary of the season on screen, when it has either of
 * its own. */
export function SeasonAbout({ season }: Readonly<{ season: TitleSeason }>) {
  const t = useT();
  const pageScoped = useStyles(page);
  if (!season.ownName && !season.overview) {
    return null;
  }
  const { title, number } = seasonTitle(t, { number: season.number, name: season.ownName });
  return (
    <div className={classes(pageScoped.gutter)}>
      <Box gap={6} mt={16} mb={8} maxW={READABLE}>
        {number ? (
          <Text variant="overline" color="white/55">
            {number}
          </Text>
        ) : null}
        <h3>
          <Text variant="title">{title}</Text>
        </h3>
        {season.overview ? (
          <Text variant="body" color="white/70">
            {season.overview}
          </Text>
        ) : null}
      </Box>
    </div>
  );
}
