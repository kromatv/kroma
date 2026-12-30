import { EpisodeNow, EpisodeNowRoom, PeopleRail, type SeasonFeed, TitleStory } from '@kromatv/app';
import type { CastMember, Season, Show } from '@kromatv/client/media';
import { billing, seenShare } from '@kromatv/core';
import { Box, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { GenreChips } from '#mobile/components/detail.component';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';
import { EpisodeFeed } from './episode-feed.component';
import type { SeenEpisodes } from './show-page.hook';
import type { NextEpisode } from './up-next.hook';

type SeriesBodyProps = Readonly<{
  show: Show;
  isAwaited: boolean;
  seasons: readonly Season[];
  feed: SeasonFeed<Season>;
  seen: SeenEpisodes;
  upNext: NextEpisode;
  cast: readonly CastMember[];
  actions: ReactNode;
  /** Goes to the foot of the page, past the episodes. */
  onSkip: () => void;
}>;

const s = styles({ actions: { pt: spacing.md, gap: spacing.md, maxW: 640 } });

function Now({ upNext, seen }: Pick<SeriesBodyProps, 'upNext' | 'seen'>) {
  const { next, isAwaited } = upNext;
  if (next) {
    const shareOf = seenShare([...seen.progress.values()], [...seen.watched]);
    return <EpisodeNow episode={next.item} share={shareOf(next.item.id)} />;
  }
  return isAwaited ? <EpisodeNowRoom /> : null;
}

/** What stands under a series' picture: what plays it, its story, the episode it goes on with, all
 *  its episodes, then who plays in it. */
export function SeriesBody({ show, cast, actions, onSkip, ...page }: SeriesBodyProps) {
  const { isAwaited, seasons, feed, seen, upNext } = page;
  const gutters = useGutters();
  const t = useT();
  const { metadata } = show;
  const people = { cast, crew: metadata?.crew };
  const past = billing(t, people).length > 0 ? { label: t('content.cast'), go: onSkip } : null;
  return (
    <>
      <Box style={[s.actions, gutters.style]}>{actions}</Box>
      <TitleStory tagline={metadata?.tagline} overview={metadata?.overview}>
        <GenreChips meta={metadata} />
      </TitleStory>
      <Now upNext={upNext} seen={seen} />
      <EpisodeFeed {...{ feed, past, seen, isAwaited }} all={seasons} />
      <PeopleRail {...people} />
    </>
  );
}
