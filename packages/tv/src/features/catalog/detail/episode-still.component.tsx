import type { MediaItem } from '@kromatv/client/media';
import { posterColors, titleRuntime } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  CARD_SCRIM,
  gradient,
  Icon,
  Img,
  Progress,
  radius as cornerRadius,
  styles,
  Text,
  tintGradient,
  WatchedBadge,
  typeSpec as textRoles,
} from '@kromatv/ui/kit';
import { type EpisodeSeen, percentUnderWay } from '#tv/features/catalog/detail/episode-facts';

const STILL_W = 240;
const PLAY_DISC = 54;
const CHIP_BG = 'bg/68';

interface EpisodeStillProps {
  episode: MediaItem;
  still: string | null;
  seen: EpisodeSeen;
  playLit: boolean;
}

/** An episode's picture with its number, its runtime and how far the viewer is
 * in it. Its play disc lights up while the row's play button has the focus. */
export function EpisodeStill({ episode, still, seen, playLit }: Readonly<EpisodeStillProps>) {
  const t = useT();
  const percent = percentUnderWay(seen);
  return (
    <Box w={STILL_W} aspect={16 / 9} center radius="lg" overflow="hidden" bg="surface2" shrink={0}>
      <Img
        src={still}
        background={tintGradient(posterColors(episode.id))}
        radius="lg"
        position="50% 30%"
        fill
        style={seen.watched ? s.dimmed : undefined}
      />
      <Box fill pointerEvents="none" radius="lg" style={gradient(CARD_SCRIM)} />
      <PlayDisc lit={playLit} />
      <StillChips episode={episode} />
      {seen.watched ? <WatchedBadge corner="top-end" /> : null}
      {percent === null ? null : (
        <Box absolute start={0} end={0} bottom={0}>
          <Progress
            label={t('content.progressWatched', { percent })}
            value={percent / 100}
            rounded={false}
          />
        </Box>
      )}
    </Box>
  );
}

function PlayDisc({ lit }: Readonly<{ lit: boolean }>) {
  return (
    <Box w={PLAY_DISC} h={PLAY_DISC} center radius="pill" bg={lit ? 'accent' : 'bg/50'}>
      <Icon name="player-play-filled" size={20} color={lit ? 'accentInk' : 'white'} />
    </Box>
  );
}

function StillChips({ episode }: Readonly<{ episode: MediaItem }>) {
  const t = useT();
  const runtime = titleRuntime(t, episode);
  return (
    <>
      {episode.episode === null ? null : (
        <Box absolute top={10} start={10} px={9} py={4} radius={cornerRadius.badge} bg={CHIP_BG}>
          <Text style={s.number}>{t('content.episodeN', { n: episode.episode })}</Text>
        </Box>
      )}
      {runtime ? (
        <Box absolute bottom={11} end={11} px={8} py={3} radius={cornerRadius.xs} bg={CHIP_BG}>
          <Text style={s.runtime}>{runtime}</Text>
        </Box>
      ) : null}
    </>
  );
}

const s = styles({
  dimmed: { opacity: 0.55 },
  number: {
    fontSize: textRoles.footnoteTv.size,
    lineHeight: 29,
    fontWeight: '700',
    letterSpacing: 0.72,
    textTransform: 'uppercase',
  },
  runtime: {
    fontSize: textRoles.footnoteTv.size,
    lineHeight: 29,
    fontWeight: '700',
    color: 'text/90',
    tabular: true,
  },
});
