import { EpisodeNow, EpisodeNowRoom, PeopleRail, type SeasonFeed, TitleStory } from '@kromatv/app';
import type { CastMember, Season, Show } from '@kromatv/client/media';
import { seenShare } from '@kromatv/core';
import { Box, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { GenreChips } from '#mobile/components/detail.component';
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

/** What stands under a series' picture: what plays it, its story, the episode it goes on with, who
 *  plays in it, then all its episodes. */
export function SeriesBody({ show, cast, actions, ...page }: SeriesBodyProps) {
  const { isAwaited, seasons, feed, seen, upNext } = page;
  const gutters = useGutters();
  const { metadata } = show;
  return (
    <>
      <Box style={[s.actions, gutters.style]}>{actions}</Box>
      <TitleStory tagline={metadata?.tagline} overview={metadata?.overview}>
        <GenreChips meta={metadata} />
      </TitleStory>
      <Now upNext={upNext} seen={seen} />
      <PeopleRail cast={cast} crew={metadata?.crew} />
      <EpisodeFeed all={seasons} feed={feed} seen={seen} isAwaited={isAwaited} />
    </>
  );
}
