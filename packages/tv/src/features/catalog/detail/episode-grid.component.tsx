import type { ItemId, MediaItem } from '@kromatv/client/media';
import { Box, Grid, ScrollEdge, useGrowingCount } from '@kromatv/ui/kit';
import { EpisodeRow } from '#tv/features/catalog/detail/episode-row.component';
import { CONTENT_W } from '#tv/shared/stage';

const ROW_GAP = 14;
const CHUNK = 8;
const STILL_ART_W = 480;

interface EpisodeGridProps {
  episodes: readonly MediaItem[];
  stillFor: (episode: MediaItem, width: number) => string | null;
  isWatched: (id: ItemId) => boolean;
  progressOf: (id: ItemId) => number | null;
  onPlay: (episode: MediaItem) => void;
  onToggleWatched: (id: ItemId) => void;
  onReport: (episode: MediaItem) => void;
  onRead: (episode: MediaItem) => void;
}

/** A season's episodes, one to a line. They mount a few at a time as the focus
 * comes down to them: a long season holds more controls than a television can
 * draw at once. */
export function EpisodeGrid({ episodes, ...grid }: Readonly<EpisodeGridProps>) {
  const { count, isNearEnd, grow, hasMore } = useGrowingCount(episodes.length, CHUNK);
  return (
    <Box>
      <Grid width={CONTENT_W} columns={1} gap={ROW_GAP}>
        {episodes.slice(0, count).map((episode, index) => (
          <EpisodeRow
            key={episode.id}
            episode={episode}
            still={grid.stillFor(episode, STILL_ART_W)}
            watched={grid.isWatched(episode.id)}
            progress={grid.progressOf(episode.id)}
            onPlay={() => grid.onPlay(episode)}
            onToggleWatched={() => grid.onToggleWatched(episode.id)}
            onReport={() => grid.onReport(episode)}
            onRead={() => grid.onRead(episode)}
            onFocus={isNearEnd(index) ? grow : undefined}
          />
        ))}
      </Grid>
      {hasMore ? <ScrollEdge onNear={grow} /> : null}
    </Box>
  );
}
