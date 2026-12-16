import { Box } from '#ui/components/atoms/box';
import { scaler } from '#ui/components/organisms/player/lib/metrics';
import { seekBar, seekBarPaint } from '#ui/components/organisms/player/lib/style';
import { type StyleScope, sharedStyle, style, styles, themed, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { gradient } from '#ui/lib/style/css';

const TRACK_GROWN = 10;

const playedFill = themed((theme) =>
  style(
    gradient(
      `linear-gradient(90deg, ${seekBarPaint(theme).played[0]}, ${seekBarPaint(theme).played[1]})`,
    ),
  ),
);

const sDefinition = styles({ inert: { pointerEvents: 'none' } });

function grownStyle(scale: number, scope: StyleScope) {
  const height = scaler(scale)(TRACK_GROWN);
  return sharedStyle(`seek:grown:${scale}`, { height, pointerEvents: 'none' }, scope);
}

interface SeekSegmentProps {
  span: number;
  played: number;
  buffed: number | null;
  marked: boolean;
  grown: boolean;
  scale: number;
}

/** One chapter's stretch of the seek bar, as wide as the chapter is long, with
 *  its buffered and played fills. */
export function SeekSegment(props: Readonly<SeekSegmentProps>) {
  const { span, played, buffed, marked, grown, scale } = props;
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const paint = seekBar(scope.theme);
  const lift = grown ? grownStyle(scale, scope) : s.inert;

  return (
    <Box
      flex={span}
      h="100%"
      radius="pill"
      overflow="hidden"
      bg={marked ? paint.marked : paint.track}
      style={lift}
    >
      {buffed == null ? null : (
        <Box fill radius="pill" bg={paint.buffered} style={{ end: `${(1 - buffed) * 100}%` }} />
      )}
      <Box
        fill
        radius="pill"
        style={[playedFill(scope.theme), { end: `${(1 - played) * 100}%` }]}
      />
    </Box>
  );
}
