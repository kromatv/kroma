import { SeasonBanner } from '@kromatv/app';
import type { Season } from '@kromatv/client/media';
import { episodeTally, seasonTitle } from '@kromatv/core';
import { Box, styles, Text } from '@kromatv/ui/kit';
import { SeasonOverview } from '#mobile/components/season-overview.component';
import { EpisodeRow } from '#mobile/components/show-episodes.component';
import { useT } from '#mobile/lib/i18n';
import { spacing } from '#mobile/lib/theme';
import { SeasonDownload } from './season-download.component';
import type { SeenEpisodes } from './show-page.hook';

const s = styles({
  season: { gap: 4 },
  head: { row: true, between: true, align: 'center', gap: spacing.md, mb: spacing.sm },
  words: { flex: true, minW: 0, gap: 2 },
});

function SeasonWords({ season }: Readonly<{ season: Season }>) {
  const t = useT();
  const { title, number } = seasonTitle(t, season);
  const held = season.episodes.length;
  return (
    <Box style={s.words}>
      {number ? (
        <Text variant="meta" color="textMuted">
          {number}
        </Text>
      ) : null}
      <Text variant="heading" level={3}>
        {title}
      </Text>
      <Text variant="meta" color="textMuted">
        {episodeTally(t, { held, total: held + (season.missing?.length ?? 0) })}
      </Text>
    </Box>
  );
}

/** One season in the list of a series: its name, how much of it is here, then its episodes. */
export function FeedSeason({ season, seen }: Readonly<{ season: Season; seen: SeenEpisodes }>) {
  return (
    <Box style={s.season}>
      <Box style={s.head}>
        <SeasonWords season={season} />
        <SeasonDownload episodes={season.episodes} />
      </Box>
      {season.bannerUrl ? (
        <Box mb={spacing.sm}>
          <SeasonBanner url={season.bannerUrl} />
        </Box>
      ) : null}
      <SeasonOverview season={season} />
      {season.episodes.map((episode) => (
        <EpisodeRow
          key={episode.id}
          episode={episode}
          progress={seen.progress.get(episode.id)}
          watched={seen.watched.has(episode.id)}
        />
      ))}
    </Box>
  );
}
