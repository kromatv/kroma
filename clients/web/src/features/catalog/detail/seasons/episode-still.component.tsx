import type { MediaItem } from '@kromatv/client/media';
import { posterColors } from '@kromatv/core';
import {
  activeTheme,
  Box,
  color,
  useStyleScope,
  useStyles,
  useThemeVersion,
  WatchedBadge,
} from '@kromatv/ui/kit';
import { IconPlayerPlayFilled } from '@tabler/icons-react';
import { episodeRowStyles, STILL_W } from '#web/features/catalog/detail/episode-row-styles';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { wash } from '#web/shared/lib/style/art-styles';
import { Image } from '#web/shared/ui';

function PlayFace({ hovered }: Readonly<{ hovered: boolean }>) {
  const scope = useStyleScope();
  useThemeVersion();
  const s = useStyles(episodeRowStyles);
  return (
    <Box w={44} h={44} center radius="circle" bg="bg/50" style={hovered ? s.lift : s.frost}>
      <IconPlayerPlayFilled size={18} color={color('white', activeTheme(scope.theme))} />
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

type Watching = Readonly<{ watched: boolean; progress: number | null; hovered: boolean }>;

function StillFaces({ watched, progress, hovered }: Watching) {
  return (
    <>
      {watched ? <WatchedBadge size={28} /> : null}
      <PlayFace hovered={hovered} />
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
  const s = useStyles(episodeRowStyles);
  const [from, to] = posterColors(episode.id);
  return (
    <Box
      w={STILL_W}
      aspect={16 / 9}
      shrink={0}
      center
      overflow="hidden"
      radius="md"
      style={wash(from, to, 135, scope)}
    >
      <Image
        src={client.media.artwork.backdropFor(episode)}
        fit="cover"
        fill
        style={watching.watched ? s.dimmed : undefined}
      />
      <Box fill style={s.scrim} />
      <StillFaces {...watching} />
    </Box>
  );
}
