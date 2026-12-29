import type { MediaItem } from '@kromatv/client/media';
import { formatRuntime, titleRuntime } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Focusable, Icon, ProgressRing, styles, Text } from '@kromatv/ui/kit';
import { memo } from 'react';
import {
  type EpisodeSeen,
  percentUnderWay,
  remainingMs,
} from '#tv/features/catalog/detail/episode-facts';

const MARK = 30;
const WHOLE = 100;

const s = styles({
  line: { row: true, align: 'center', gap: 18, h: '100%', px: 20, radius: 'xl' },
  shown: { bg: 'surface2' },
  names: { flex: true, minW: 0 },
});

export const episodeName = ({ metadata, episodeTitle, title }: MediaItem) =>
  episodeTitle ?? metadata?.title ?? title;

function useWords(): (episode: MediaItem, seen: EpisodeSeen) => string {
  const t = useT();
  const seenWords = (episode: MediaItem, seen: EpisodeSeen) => {
    if (seen.watched) {
      return t('content.watched');
    }
    const left = remainingMs(episode, seen);
    return percentUnderWay(seen) === null || left === 0
      ? titleRuntime(t, episode)
      : t('content.timeLeft', { time: formatRuntime(t, left) });
  };
  return (episode, seen) => {
    const place = episode.episode === null ? null : t('content.episodeN', { n: episode.episode });
    return [place, seenWords(episode, seen)].filter(Boolean).join(' · ');
  };
}

function Mark({ seen }: Readonly<{ seen: EpisodeSeen }>) {
  const percent = percentUnderWay(seen);
  if (seen.watched) {
    return <Icon name="check" size={MARK} color="accentText" />;
  }
  return percent === null ? null : (
    <Box aria-hidden>
      <ProgressRing value={percent / WHOLE} size={MARK} thickness={4} fill="accent" eased={false} />
    </Box>
  );
}

interface NamesProps {
  name: string;
  words: string;
  color: 'text' | 'textMuted';
}

function Names({ name, words, color }: Readonly<NamesProps>) {
  return (
    <Box style={s.names}>
      <Text variant="labelTv" color={color} lines={1}>
        {name}
      </Text>
      {words ? (
        <Text variant="metaTv" color="textMuted" lines={1}>
          {words}
        </Text>
      ) : null}
    </Box>
  );
}

interface EpisodeLineProps extends EpisodeSeen {
  episode: MediaItem;
  /** Whether its picture is the one on screen. */
  shown: boolean;
  onReach: (episode: MediaItem) => void;
  onPlay: (episode: MediaItem) => void;
  onHold: (episode: MediaItem) => void;
}

/** One episode on a line: its name, then its number in its season and how much of it is left. OK
 *  plays it. */
export const EpisodeLine = memo(function EpisodeLine(props: Readonly<EpisodeLineProps>) {
  const { episode, watched, progress, shown, onReach, onPlay, onHold } = props;
  const seen = { watched, progress };
  const name = episodeName(episode);
  const words = useWords()(episode, seen);
  const quiet = watched ? 'textMuted' : 'text';

  return (
    <Focusable
      label={[name, words].filter(Boolean).join(', ')}
      onPress={() => onPlay(episode)}
      onLongPress={() => onHold(episode)}
      onFocus={() => onReach(episode)}
      preferred={shown}
      focusScale={1}
      style={[s.line, shown ? s.shown : null]}
    >
      <Names name={name} words={words} color={quiet} />
      <Mark seen={seen} />
    </Focusable>
  );
});
