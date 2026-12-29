import type { SeasonFeed } from '@kromatv/app';
import type { Season } from '@kromatv/client/media';
import { seasonLabel } from '@kromatv/core';
import { Box, styles, Text } from '@kromatv/ui/kit';
import { Loading } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';
import { FeedSeason } from './feed-season.component';
import { SeasonMenu } from './season-menu.component';
import type { SeenEpisodes } from './show-page.hook';

const s = styles({
  section: { mt: 40, gap: spacing.lg },
  head: { row: true, between: true, align: 'center', gap: spacing.md },
  title: { shrink: 1 },
});

type SeasonsProps = Readonly<{ all: readonly Season[]; feed: SeasonFeed<Season> }>;

function SeasonJump({ all, feed: { drawn, pick } }: SeasonsProps) {
  const t = useT();
  const [first] = drawn;
  if (!first || all.length < 2) {
    return null;
  }
  return (
    <SeasonMenu
      label={seasonLabel(t, first)}
      seasons={all.map((season) => ({
        number: season.number,
        label: seasonLabel(t, season),
        episodes: season.episodes.length,
      }))}
      chosen={all.indexOf(first)}
      onChoose={(place) => {
        const chosen = all[place];
        if (chosen) {
          pick(chosen.number);
        }
      }}
    />
  );
}

type EpisodeFeedProps = SeasonsProps & Readonly<{ seen: SeenEpisodes; isAwaited: boolean }>;

/** Every episode of a series in one list, a season after the other as the page scrolls, or nothing
 *  for a series with no season. `isAwaited` keeps its place while the server is asked for them. */
export function EpisodeFeed({ all, feed, seen, isAwaited }: EpisodeFeedProps) {
  const t = useT();
  const gutters = useGutters();
  const isEmpty = all.length === 0;
  if (isEmpty && !isAwaited) {
    return null;
  }
  return (
    <Box style={[s.section, gutters.style]}>
      <Box style={s.head}>
        <Text variant="h2" level={2} style={s.title}>
          {t('content.episodes')}
        </Text>
        <SeasonJump all={all} feed={feed} />
      </Box>
      {isEmpty ? <Loading /> : null}
      {feed.drawn.map((season) => (
        <FeedSeason key={season.number} season={season} seen={seen} />
      ))}
    </Box>
  );
}
