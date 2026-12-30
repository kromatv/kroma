import type { SeasonFeed } from '@kromatv/app';
import type { Season } from '@kromatv/client/media';
import { seasonLabel } from '@kromatv/core';
import { Box, Button, styles, Text } from '@kromatv/ui/kit';
import { Loading } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';
import { FeedSeason } from './feed-season.component';
import { SeasonMenu } from './season-menu.component';
import type { SeenEpisodes } from './show-page.hook';

const s = styles({
  section: { mt: 40, gap: spacing.lg },
  bar: { row: true, wrap: true, between: true, align: 'center', gap: spacing.sm },
});

/** The way past the list: what follows it, by name, and how to go there. */
export interface PastEpisodes {
  label: string;
  go: () => void;
}

type SeasonsProps = Readonly<{
  all: readonly Season[];
  feed: SeasonFeed<Season>;
  /** Null where nothing follows the list. */
  past: PastEpisodes | null;
}>;

function SeasonJump({ all, feed: { drawn, pick } }: Omit<SeasonsProps, 'past'>) {
  const t = useT();
  const [first] = drawn;
  return first ? (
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
  ) : null;
}

function FeedBar({ past, ...seasons }: SeasonsProps) {
  return seasons.all.length > 1 ? (
    <Box style={s.bar}>
      <SeasonJump {...seasons} />
      {past ? (
        <Button
          variant="ghost"
          size="sm"
          iconRight="arrow-down"
          label={past.label}
          onPress={past.go}
        />
      ) : null}
    </Box>
  ) : null;
}

type EpisodeFeedProps = SeasonsProps & Readonly<{ seen: SeenEpisodes; isAwaited: boolean }>;

/** Every episode of a series in one list, a season after the other as the page scrolls, or nothing
 *  for a series with no season. `isAwaited` keeps its place while the server is asked for them. */
export function EpisodeFeed({ all, feed, past, seen, isAwaited }: EpisodeFeedProps) {
  const t = useT();
  const gutters = useGutters();
  const isEmpty = all.length === 0;
  if (isEmpty && !isAwaited) {
    return null;
  }
  return (
    <Box style={[s.section, gutters.style]}>
      <Text variant="h2" level={2}>
        {t('content.episodes')}
      </Text>
      <FeedBar all={all} feed={feed} past={past} />
      {isEmpty ? <Loading /> : null}
      {feed.drawn.map((season) => (
        <FeedSeason key={season.number} season={season} seen={seen} />
      ))}
    </Box>
  );
}
