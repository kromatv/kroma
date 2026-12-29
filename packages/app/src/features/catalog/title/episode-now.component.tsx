import type { MediaItem } from '@kromatv/client/media';
import { episodePlace, posterColors, titleRuntime } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  color,
  Focusable,
  FocusRing,
  Icon,
  Img,
  Progress,
  styles,
  Text,
  type Theme,
  tintGradient,
  useTheme,
  Veil,
} from '@kromatv/ui/kit';
import type { Room } from '#app/shared/layout/section-room';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { SectionRoom } from '../home/shapes/section-room.component';

const PICTURE_W = { narrow: 960, wide: 1600 } as const;

const s = styles({
  hit: { w: '100%' },
  room: { minH: 400, mt: 24, '@lg': { minH: 480 } },
  band: { justify: 'flex-end', overflow: 'hidden', pb: 8 },
  words: { gap: 14, maxW: 760 },
  names: { row: true, align: 'flex-end', gap: 16 },
  lines: { flex: true, minW: 0, gap: 8 },
  play: { center: true, w: 56, h: 56, radius: 'pill', bg: 'white', shrink: 0 },
});

function bandRamp(theme: Theme): string {
  const bg = (token: string) => color(token, theme);
  return `linear-gradient(180deg, ${bg('bg')} 0%, ${bg('bg/20')} 26%, ${bg('bg/10')} 44%, ${bg('bg/80')} 74%, ${bg('bg')} 100%)`;
}

function Picture({ episode, width }: Readonly<{ episode: MediaItem; width: number }>) {
  const { client, imageUrl } = useAppPlatform();
  const backdrop = client?.media.artwork.backdropFor(episode, width);
  const ramp = bandRamp(useTheme());

  return (
    <>
      <Img
        src={backdrop ? imageUrl(backdrop) : null}
        background={tintGradient(posterColors(episode.id))}
        position="50% 30%"
        opaque
        fill
      />
      <Veil ramp={ramp} />
    </>
  );
}

const nameOf = ({ metadata, episodeTitle, title }: MediaItem) =>
  metadata?.title ?? episodeTitle ?? title;

interface EpisodeNowProps {
  /** The episode the series goes on with. */
  episode: MediaItem;
  /** How much of it was seen, from 0 to 1. */
  share: number;
}

function Words({ episode, share }: Readonly<EpisodeNowProps>) {
  const t = useT();
  const { metadata } = episode;
  const cue = t(share > 0 ? 'content.continueWatching' : 'content.upNext');

  return (
    <Box style={s.words}>
      <Box style={s.names}>
        <Box style={s.lines}>
          <Text variant="label" onArt>
            {[cue, episodePlace(t, episode)].filter(Boolean).join(' · ')}
          </Text>
          <Text variant="h1" lines={2} onArt>
            {nameOf(episode)}
          </Text>
          <Text variant="label" lines={2} onArt>
            {metadata?.overview ?? titleRuntime(t, episode)}
          </Text>
        </Box>
        <FocusRing style={s.play}>
          <Icon name="player-play-filled" size={22} color="black" />
        </FocusRing>
      </Box>
      {share > 0 ? <Progress value={share} thickness={4} label={nameOf(episode)} /> : null}
    </Box>
  );
}

function Band({ room, ...now }: Readonly<EpisodeNowProps & { room: Room }>) {
  return (
    <Box style={[s.room, s.band, room.across.margin]}>
      <Picture episode={now.episode} width={room.wide ? PICTURE_W.wide : PICTURE_W.narrow} />
      <Box style={room.across.gutters}>
        <Words {...now} />
      </Box>
    </Box>
  );
}

/** Where the episode comes, while the server is asked for it. */
export function EpisodeNowRoom() {
  return <Box style={s.room} />;
}

/** The episode a series goes on with: its season, its number and its name over its picture from edge
 *  to edge. A press plays it. */
export function EpisodeNow(now: Readonly<EpisodeNowProps>) {
  const t = useT();
  const { PlayLink, PlayPress } = useAppPlatform();
  const { id } = now.episode;
  const place = episodePlace(t, now.episode);

  return (
    <PlayPress>
      {(play) => (
        <Focusable
          label={[t(now.share > 0 ? 'player.resume' : 'player.play'), place, nameOf(now.episode)]
            .filter(Boolean)
            .join(', ')}
          onPress={() => play(id)}
          focusScale={1}
          style={s.hit}
          asChild
        >
          <PlayLink id={id}>
            <SectionRoom>{(room) => <Band {...now} room={room} />}</SectionRoom>
          </PlayLink>
        </Focusable>
      )}
    </PlayPress>
  );
}
