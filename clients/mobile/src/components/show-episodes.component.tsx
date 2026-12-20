import type { MediaItem, ProgressEntry } from '@kromatv/client/media';
import { sizedImageUrl, titleRuntime } from '@kromatv/core';
import {
  Box,
  Button,
  radius as cornerRadius,
  Icon,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { Pressable } from 'react-native';
import { useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';
import { radius, type } from '#mobile/lib/theme';
import { DownloadButton } from './download-button.component';
import { FadeImage } from './fade-image.component';
import { ProgressRing } from './progress-ring.component';
import { TitleMenu } from './title-menu/title-menu.component';

/** Enqueues every not-yet-downloaded episode; while transferring it shows x/y
 * and a tap cancels the remainder. */
export function SeasonDownload({ episodes }: Readonly<{ episodes: MediaItem[] }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const downloads = useDownloads();
  const states = episodes.map((ep) => downloads.stateFor(ep.id));
  const done = states.filter((st) => st.status === 'done').length;
  const busy = states.filter((st) => st.status === 'downloading' || st.status === 'queued').length;

  if (episodes.length === 0) {
    return null;
  }
  if (done === episodes.length) {
    return (
      <Box style={s.seasonDl}>
        <Icon name="check" size={16} thickness={2.4} color="accentText" />
        <Text style={s.seasonDlLabel}>{t('offline.downloaded')}</Text>
      </Box>
    );
  }
  if (busy > 0) {
    return (
      <Button
        variant="ghost"
        size="sm"
        hitSlop={8}
        label={`${done}/${episodes.length}`}
        onPress={() => {
          for (const ep of episodes) {
            const st = downloads.stateFor(ep.id);
            if (st.status === 'downloading' || st.status === 'queued') {
              downloads.cancel(ep.id);
            }
          }
        }}
      >
        <ProgressRing progress={-1} size={18} />
      </Button>
    );
  }
  return (
    <Button
      variant="ghost"
      size="sm"
      hitSlop={8}
      icon="download"
      label={t('offline.downloadSeason')}
      onPress={() => {
        for (const ep of episodes) {
          downloads.start(ep);
        }
      }}
    />
  );
}

export function UpNextCard({ next, frac }: Readonly<{ next: MediaItem; frac: number }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const client = useClient();
  const { play } = usePlay();
  return (
    <Pressable
      onPress={() => void play(next.id)}
      style={({ pressed }) => [s.upNextCard, pressed && { opacity: 0.85 }]}
    >
      <Box>
        <FadeImage
          uri={sizedImageUrl(client.media.artwork.backdropFor(next), 480)}
          seed={next.id}
          radius={radius.sm}
          style={s.upNextThumb}
        />
        {frac > 0 ? (
          <Box style={s.upNextTrack}>
            <Box style={[s.upNextFill, { width: `${frac * 100}%` }]} />
          </Box>
        ) : null}
      </Box>
      <Box style={s.upNextText}>
        <Text style={s.upNextLabel}>{t('content.upNext')}</Text>
        <Text lines={2} style={s.upNextTitle}>
          {next.episode != null ? `${next.episode}. ` : ''}
          {next.episodeTitle ?? next.title}
        </Text>
      </Box>
      <Icon name="player-play-filled" size={20} />
    </Pressable>
  );
}

interface EpisodeRowProps {
  episode: MediaItem;
  progress: ProgressEntry | undefined;
  watched: boolean;
}

export function EpisodeRow(props: Readonly<EpisodeRowProps>) {
  return (
    <TitleMenu title={{ kind: 'episode', item: props.episode }} radius={radius.md}>
      {(onLongPress) => <EpisodeTile {...props} onLongPress={onLongPress} />}
    </TitleMenu>
  );
}

function watchedShare(episode: MediaItem, progress: ProgressEntry | undefined): number {
  const total = progress?.durationMs ?? episode.durationMs ?? 0;
  return progress && total > 0 ? Math.min(1, progress.positionMs / total) : 0;
}

function EpisodeThumb({ episode, share }: Readonly<{ episode: MediaItem; share: number }>) {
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
      {share > 0 ? (
        <Box style={s.epProgressTrack}>
          <Box style={[s.epProgressFill, { width: `${share * 100}%` }]} />
        </Box>
      ) : null}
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
          {episode.episode != null ? `${episode.episode}. ` : ''}
          {episode.episodeTitle ?? episode.title}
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
  onLongPress,
}: Readonly<EpisodeRowProps & { onLongPress?: () => void }>) {
  const s = useStyles(sDefinition);
  const { play } = usePlay();
  return (
    <Pressable
      onPress={() => void play(episode.id)}
      onLongPress={onLongPress}
      style={({ pressed }) => [s.episode, pressed && s.episodePressed]}
    >
      <EpisodeThumb episode={episode} share={watchedShare(episode, progress)} />
      <EpisodeText episode={episode} watched={watched} />
      <DownloadButton item={episode} />
    </Pressable>
  );
}

const sDefinition = styles({
  seasonDl: { row: true, align: 'center', gap: 8 },
  seasonDlLabel: { ...type.caption, color: 'accentText', fontWeight: '600' },
  upNextCard: {
    row: true,
    align: 'center',
    gap: 12,
    p: 8,
    pe: 16,
    bg: 'surface1',
    radius: radius.md,
  },
  upNextThumb: { w: 120, h: 68 },
  upNextTrack: {
    absolute: true,
    end: 5,
    bottom: 5,
    start: 5,
    h: 3,
    bg: 'text/30',
    radius: cornerRadius.track,
  },
  upNextFill: { h: 3, bg: 'accent', radius: cornerRadius.track },
  upNextText: { flex: true, gap: 2 },
  upNextLabel: { ...type.small, color: 'accentText', fontWeight: '700' },
  upNextTitle: { ...type.body, fontWeight: '600' },
  episode: { row: true, align: 'center', gap: 12, p: 8, w: '100%', radius: radius.md },
  episodePressed: { bg: 'surface1' },
  epThumb: { w: 140, h: 79 },
  epPlayBadge: { fill: true, center: true },
  epPlayCircle: { center: true, w: 34, h: 34, bg: 'bg/55', radius: cornerRadius.tile },
  epProgressTrack: {
    absolute: true,
    end: 5,
    bottom: 5,
    start: 5,
    h: 3,
    bg: 'text/30',
    radius: cornerRadius.track,
  },
  epProgressFill: { h: 3, bg: 'accent', radius: cornerRadius.track },
  epText: { flex: true, gap: 3 },
  epOverview: { ...type.small, color: 'textMuted', lineHeight: 17, fontWeight: '400' },
  epTitleRow: { row: true, align: 'center', gap: 6 },
  epTitle: { ...type.body, shrink: 1, fontWeight: '600' },
  epMeta: { ...type.small },
});
