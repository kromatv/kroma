import type { MediaItem, Show } from '@kromatv/client/media';
import { posterColors } from '@kromatv/core';
import {
  Box,
  FocusPlace,
  FocusRegion,
  gutter,
  Img,
  styles,
  tintGradient,
  Veil,
} from '@kromatv/ui/kit';
import type { ShowDetailState } from '#tv/features/catalog/detail/use-show-detail.hook';
import { usePlayTitle } from '#tv/features/catalog/full-item';
import { SECTION_LEAD } from '#tv/features/catalog/screen-style';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';
import { useClient } from '#tv/shared/navigation/router';
import { useWatched } from '#tv/shared/providers/watched.component';
import { melt } from '#tv/shared/ui/melt';
import { EpisodeLine } from './episode-line.component';
import { EpisodePanel } from './episode-panel.component';
import { SeasonHead, SeasonLine } from './season-lines.component';
import { SeasonWords } from './season-words.component';
import { SlidingList } from './sliding-list.component';
import { type EpisodeFeed, useEpisodeFeed } from './use-episode-feed.hook';
import { LINE_H } from './use-list-travel.hook';

const ROWS = 9;
const SEASONS_W = 230;
const LIST_W = 580;
const GAP = 32;
const STILL_W = 1280;

const RAMP = [melt(90, { from: 2, to: 52 }), melt(0, { to: 70 }), melt(180, { to: 22 })].join(', ');

const s = styles({
  stage: {
    row: true,
    h: SECTION_LEAD + ROWS * LINE_H,
    pt: SECTION_LEAD,
    px: gutter.tv,
    gap: GAP,
  },
  seasons: { w: SEASONS_W },
  list: { w: LIST_W },
  panel: { flex: true, minW: 0, justify: 'flex-end', ps: 40 },
  art: { absolute: true, end: 0, top: 0, bottom: 0 },
});

interface ArtProps {
  episode: MediaItem;
  fallback: string;
  /** Where it starts across the stage, past the lists. */
  start: number;
}

function Art({ episode, fallback, start }: Readonly<ArtProps>) {
  const { artwork } = useClient().media;

  return (
    <Box style={[s.art, { start }]} aria-hidden>
      <Img
        src={artwork.backdropFor(episode, STILL_W) ?? fallback}
        background={tintGradient(posterColors(episode.id))}
        position="50% 30%"
        layered
        opaque
        fill
      />
      <Veil ramp={RAMP} />
    </Box>
  );
}

function useSeen({ progress }: ShowDetailState) {
  const watched = useWatched();
  return ({ id }: MediaItem) => ({ watched: watched.has(id), progress: progress.of(id) });
}

interface EpisodesStageProps {
  show: Show;
  page: ShowDetailState;
  backdrop: string;
  onHold: (title: HeldTitle) => void;
}

type SideProps = Readonly<Pick<EpisodesStageProps, 'page' | 'onHold'> & { feed: EpisodeFeed }>;

function Seasons({ feed }: Pick<SideProps, 'feed'>) {
  const { seasons, season, onSeason } = feed;
  const at = seasons.findIndex(({ number }) => number === season?.number);

  return (
    <Box style={s.seasons}>
      <SlidingList
        data={seasons}
        at={at}
        rows={ROWS}
        renderLine={(one, place) => (
          <SeasonLine season={one} shown={place === at} onReach={onSeason} />
        )}
      />
    </Box>
  );
}

function Episodes({ page, feed, onHold }: SideProps) {
  const play = usePlayTitle();
  const seenOf = useSeen(page);
  const { lines, at, chosen, onEpisode } = feed;

  return (
    <Box style={s.list}>
      <SlidingList
        data={lines}
        at={at}
        rows={ROWS}
        asked={chosen}
        renderLine={({ season, episode }, place) =>
          episode ? (
            <EpisodeLine
              episode={episode}
              {...seenOf(episode)}
              shown={place === at}
              onReach={onEpisode}
              onPlay={play}
              onHold={(item) => onHold({ kind: 'episode', item })}
            />
          ) : (
            <SeasonHead season={season} />
          )
        }
      />
    </Box>
  );
}

interface PanelProps extends Pick<EpisodesStageProps, 'show' | 'page'> {
  feed: EpisodeFeed;
}

function Panel({ show, page, feed: { told, season, episode } }: Readonly<PanelProps>) {
  const play = usePlayTitle();
  const seenOf = useSeen(page);
  if (told === 'season' && season) {
    return <SeasonWords season={season} />;
  }
  return episode ? (
    <EpisodePanel
      episode={episode}
      showTitle={show.title}
      seen={seenOf(episode)}
      onPlay={() => play(episode)}
      onToggleWatched={() => page.progress.toggleWatched(episode.id)}
    />
  ) : null;
}

/** The episodes of a series on one screen: its seasons down one side, the episodes of all of them in
 *  one list beside it, and the one the remote is on over its own picture. */
export function EpisodesStage({ show, page, backdrop, onHold }: Readonly<EpisodesStageProps>) {
  const feed = useEpisodeFeed(page);
  const several = feed.seasons.length > 1;
  const beside = several ? SEASONS_W + GAP + LIST_W : LIST_W;

  return (
    <FocusRegion style={s.stage}>
      {feed.episode ? (
        <Art episode={feed.episode} fallback={backdrop} start={beside - gutter.tv} />
      ) : null}
      {several ? (
        <FocusPlace at={0}>
          <Seasons feed={feed} />
        </FocusPlace>
      ) : null}
      <FocusPlace at={1} preferred>
        <Episodes page={page} feed={feed} onHold={onHold} />
      </FocusPlace>
      <FocusPlace at={2}>
        <Box style={s.panel}>
          <Panel show={show} page={page} feed={feed} />
        </Box>
      </FocusPlace>
    </FocusRegion>
  );
}
