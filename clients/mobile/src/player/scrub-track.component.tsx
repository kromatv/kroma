import { type Chapter, seekBar } from '@kromatv/ui';
import { Box, styles, useStyleScope, useStyles, useThemeVersion } from '@kromatv/ui/kit';
import { LinearGradient } from 'expo-linear-gradient';
import { shareOf } from './scrub-geometry';

const BAR_HEIGHT = 6;
const SLIM_BAR_HEIGHT = 3;
const LEFT = { x: 0, y: 0.5 };
const RIGHT = { x: 1, y: 0.5 };

const percent = (share: number) => `${share * 100}%` as const;

/** The paints of the kit's seek bar, in the theme on screen. */
export function useSeekPaint() {
  const scope = useStyleScope();
  useThemeVersion();
  return seekBar(scope.theme);
}

function ChapterTicks({
  chapters,
  durMs,
}: Readonly<{ chapters: readonly Chapter[]; durMs: number }>) {
  const s = useStyles(definition);
  return chapters
    .filter(({ startMs }) => startMs > 0 && startMs < durMs)
    .map(({ startMs }) => (
      <Box key={startMs} style={[s.tick, { start: percent(shareOf(startMs, durMs)) }]} />
    ));
}

/** What a scrub bar fills: what is loaded, what was played, and a tick where
 * each chapter starts. */
export function ScrubTrack({
  played,
  loaded,
  chapters,
  durMs,
  slim,
}: Readonly<{
  played: number;
  loaded: number;
  chapters: readonly Chapter[];
  durMs: number;
  slim: boolean;
}>) {
  const s = useStyles(definition);
  const paint = useSeekPaint();
  return (
    <Box style={[s.track, slim && s.slim, { backgroundColor: paint.track }]}>
      <Box style={[s.fill, { backgroundColor: paint.buffered, width: percent(loaded) }]} />
      <LinearGradient
        colors={paint.played}
        start={LEFT}
        end={RIGHT}
        style={[s.fill, { width: percent(played) }]}
      />
      <ChapterTicks chapters={chapters} durMs={durMs} />
    </Box>
  );
}

const definition = styles({
  track: { h: BAR_HEIGHT, radius: BAR_HEIGHT / 2, overflow: 'hidden' },
  slim: { h: SLIM_BAR_HEIGHT },
  fill: { absolute: true, top: 0, bottom: 0, start: 0, radius: BAR_HEIGHT / 2 },
  tick: { absolute: true, top: 0, bottom: 0, w: 2.5, bg: 'bg/90' },
});
