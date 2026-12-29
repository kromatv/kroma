import { SeasonBanner } from '@kromatv/app';
import type { Season } from '@kromatv/client/media';
import { Box } from '@kromatv/ui/kit';
import { SeasonOverview } from '#mobile/components/season-overview.component';
import { EpisodeRow } from '#mobile/components/show-episodes.component';
import { spacing } from '#mobile/lib/theme';
import type { SeenEpisodes } from './show-page.hook';

/** What a season holds, under its name: its banner, what it tells, then its episodes. */
export function SeasonRows({ season, seen }: Readonly<{ season: Season; seen: SeenEpisodes }>) {
  return (
    <>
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
    </>
  );
}
