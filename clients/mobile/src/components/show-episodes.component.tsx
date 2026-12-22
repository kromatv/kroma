import type { TileHold } from '@kromatv/app';
import type { MediaItem, ProgressEntry } from '@kromatv/client/media';
import { sizedImageUrl, titleRuntime } from '@kromatv/core';
import { Box, radius as cornerRadius, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { Pressable } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';
import { radius, type } from '#mobile/lib/theme';
import { DownloadButton } from './download-button.component';
import { FadeImage } from './fade-image.component';
import { TitleMenu } from './title-menu/title-menu.component';
import { episodeName } from './title-page/episode-lines';
import { WatchedBar } from './title-page/watched-bar.component';

interface EpisodeRowProps {
  episode: MediaItem;
  progress: ProgressEntry | undefined;
  watched: boolean;
}

/** An episode on its series page: played on a press, its own actions on a
 *  long one. */
export function EpisodeRow(props: Readonly<EpisodeRowProps>) {
  return (
    <TitleMenu title={{ kind: 'episode', item: props.episode }} radius={radius.md}>
      {(hold) => <EpisodeTile {...props} hold={hold} />}
    </TitleMenu>
  );
}

function EpisodeThumb({ episode, progress }: Readonly<Omit<EpisodeRowProps, 'watched'>>) {
  const s = useStyles(sDefinition);
  const client = useClient();
  return (
    <Box>
      <FadeImage
        uri={sizedImageUrl(client.media.artwork.backdropFor(episode), 480)}
        seed={episode.id}
        radius={radius.sm}
        style={s.epThumb}
      />
      <Box style={s.epPlayBadge}>
        <Box style={s.epPlayCircle}>
          <Icon name="player-play-filled" size={15} />
        </Box>
      </Box>
      <WatchedBar item={episode} progress={progress} />
    </Box>
  );
}

function EpisodeText({ episode, watched }: Readonly<{ episode: MediaItem; watched: boolean }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const runtime = titleRuntime(t, episode);
  const overview = episode.metadata?.overview;
  return (
    <Box style={s.epText}>
      <Box style={s.epTitleRow}>
        <Text lines={1} style={s.epTitle}>
          {episodeName(episode)}
        </Text>
        {watched ? <Icon name="check" size={14} thickness={2.4} color="success" /> : null}
      </Box>
      {runtime ? <Text style={s.epMeta}>{runtime}</Text> : null}
      {overview ? (
        <Text lines={2} style={s.epOverview}>
          {overview}
        </Text>
      ) : null}
    </Box>
  );
}

function EpisodeTile({
  episode,
  progress,
  watched,
  hold,
}: Readonly<EpisodeRowProps & { hold?: TileHold }>) {
  const s = useStyles(sDefinition);
  const { play } = usePlay();
  return (
    <Pressable
      {...hold}
      onPress={() => void play(episode.id)}
      style={({ pressed }) => [s.episode, pressed && s.episodePressed]}
    >
      <EpisodeThumb episode={episode} progress={progress} />
      <EpisodeText episode={episode} watched={watched} />
      <DownloadButton item={episode} />
    </Pressable>
  );
}

const sDefinition = styles({
  episode: { row: true, align: 'center', gap: 12, p: 8, w: '100%', radius: radius.md },
  episodePressed: { bg: 'surface1' },
  epThumb: { w: 140, h: 79 },
  epPlayBadge: { fill: true, center: true },
  epPlayCircle: { center: true, w: 34, h: 34, bg: 'bg/55', radius: cornerRadius.tile },
  epText: { flex: true, gap: 3 },
  epOverview: { ...type.small, color: 'textMuted', lineHeight: 17, fontWeight: '400' },
  epTitleRow: { row: true, align: 'center', gap: 6 },
  epTitle: { ...type.body, shrink: 1, fontWeight: '600' },
  epMeta: { ...type.small },
});
