import type { TileHold } from '@kromatv/app';
import type { MediaItem, ProgressEntry } from '@kromatv/client/media';
import { sizedImageUrl, titleRuntime } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { Box, radius as cornerRadius, Icon, styles, Text } from '@kromatv/ui/kit';
import { Pressable } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';
import { radius, type } from '#mobile/lib/theme';
import { useDownloadAction } from './download-action.hook';
import { DownloadButton } from './download-button.component';
import { FadeImage } from './fade-image.component';
import { RowEnd } from './row-end.component';
import { TitleMenu } from './title-menu/title-menu.component';
import { episodeName } from './title-page/episode-lines';
import { WatchedBar } from './title-page/watched-bar.component';

interface EpisodeRowProps {
  episode: MediaItem;
  progress: ProgressEntry | undefined;
  watched: boolean;
}

const episodeFacts = (episode: MediaItem, t: Translate): string[] =>
  [
    episode.episode === null ? '' : t('content.episodeN', { n: episode.episode }),
    titleRuntime(t, episode),
  ].filter(Boolean);

const spokenEpisode = ({ episode, watched }: EpisodeRowProps, t: Translate): string =>
  [
    episodeName(episode),
    ...episodeFacts(episode, t),
    watched ? t('content.watched') : '',
    episode.metadata?.overview,
  ]
    .filter(Boolean)
    .join(', ');

/** An episode on its series page: played on a press, its own actions on a
 *  long one, with its download over its end. */
export function EpisodeRow(props: Readonly<EpisodeRowProps>) {
  return (
    <Box>
      <TitleMenu title={{ kind: 'episode', item: props.episode }} lift="card">
        {(hold) => <EpisodeTile {...props} hold={hold} />}
      </TitleMenu>
      <RowEnd>
        <DownloadButton item={props.episode} />
      </RowEnd>
    </Box>
  );
}

function EpisodeThumb({ episode, progress }: Readonly<Omit<EpisodeRowProps, 'watched'>>) {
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
  const t = useT();
  const facts = episodeFacts(episode, t).join(' · ');
  const overview = episode.metadata?.overview;
  return (
    <Box style={s.epText}>
      <Box style={s.epTitleRow}>
        <Text lines={2} style={s.epTitle}>
          {episodeName(episode)}
        </Text>
        {watched ? <Icon name="check" size={14} thickness={2.4} color="success" /> : null}
      </Box>
      {facts ? <Text style={s.epMeta}>{facts}</Text> : null}
      {overview ? (
        <Text lines={2} style={s.epOverview}>
          {overview}
        </Text>
      ) : null}
    </Box>
  );
}

function EpisodeTile({ hold, ...row }: Readonly<EpisodeRowProps & { hold?: TileHold }>) {
  const { episode, progress, watched } = row;
  const t = useT();
  const { play } = usePlay();
  const { offered } = useDownloadAction(episode);
  return (
    <Pressable
      {...hold}
      accessibilityRole="button"
      accessibilityLabel={spokenEpisode(row, t)}
      onPress={() => void play(episode.id)}
      style={({ pressed }) => [s.episode, pressed && s.episodePressed, offered && s.episodeRoom]}
    >
      <EpisodeThumb episode={episode} progress={progress} />
      <EpisodeText episode={episode} watched={watched} />
    </Pressable>
  );
}

const s = styles({
  episode: { row: true, align: 'center', gap: 12, p: 8, mx: -8, radius: radius.md },
  episodePressed: { bg: 'surface1' },
  episodeRoom: { pe: 54 },
  epThumb: { w: 128, h: 72 },
  epPlayBadge: { fill: true, center: true },
  epPlayCircle: { center: true, w: 34, h: 34, bg: 'bg/55', radius: cornerRadius.tile },
  epText: { flex: true, gap: 3 },
  epOverview: { ...type.small, color: 'textMuted', lineHeight: 17, fontWeight: '400' },
  epTitleRow: { row: true, align: 'center', gap: 6 },
  epTitle: { ...type.body, shrink: 1, fontWeight: '600' },
  epMeta: { ...type.small },
});
