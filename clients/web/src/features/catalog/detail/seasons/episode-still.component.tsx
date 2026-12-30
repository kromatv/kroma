import type { MediaItem } from '@kromatv/client/media';
import { posterColors } from '@kromatv/core';
import { Box, Icon, useStyleScope, useThemeVersion, WatchedBadge } from '@kromatv/ui/kit';
import { episodeRowStyles, STILL_WIDTH } from '#web/features/catalog/detail/episode-row-styles';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { wash } from '#web/shared/lib/style/art-styles';
import { Image } from '#web/shared/ui';

function PlayFace() {
  return (
    <Box style={episodeRowStyles.play}>
      <Icon name="player-play-filled" size={18} color="white" />
    </Box>
  );
}

function WatchedBar({ share }: Readonly<{ share: number }>) {
  return (
    <Box absolute start={0} end={0} bottom={0} h={4} bg="white/25">
      <Box h="100%" bg="accent" w={`${share}%`} />
    </Box>
  );
}

type Watching = Readonly<{ watched: boolean; progress: number | null }>;

function StillFaces({ watched, progress }: Watching) {
  return (
    <>
      {watched ? <WatchedBadge size={28} /> : null}
      <PlayFace />
      {progress != null && !watched ? <WatchedBar share={progress} /> : null}
    </>
  );
}

/** The picture of an episode on disk, with Play over it: dimmed under a check
 * once watched, or with how much of it was watched along its foot. */
export function EpisodeStill({
  episode,
  ...watching
}: Watching & Readonly<{ episode: MediaItem }>) {
  const { client } = useWebRuntime();
  const scope = useStyleScope();
  useThemeVersion();
  const [from, to] = posterColors(episode.id);
  return (
    <Box style={[episodeRowStyles.still, wash(from, to, 135, scope)]}>
      <Image
        src={client.media.artwork.backdropFor(episode, STILL_WIDTH)}
        fit="cover"
        fill
        style={watching.watched ? episodeRowStyles.dimmed : undefined}
      />
      <Box fill style={episodeRowStyles.scrim} />
      <StillFaces {...watching} />
    </Box>
  );
}
