import { Box, Row } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { fontSizes as textSizes } from '#ui/core/tokens';
import { type ChartSeries, type ChartState, useChart } from './chart-context';
import { px, sampleX } from './chart-scale';

const CURSOR_GAP = 12;
const READOUT_MAX = 200;
const DOT = 7;

function Reading({ entry, value }: Readonly<{ entry: ChartSeries; value: string }>) {
  const s = useStyles(sDefinition);
  return (
    <Row between gap={12}>
      <Row gap={7}>
        <Box w={DOT} h={DOT} shrink={0} radius="circle" bg={entry.color} />
        <Text variant="meta" color="textMuted" lines={1}>
          {entry.label ?? entry.series}
        </Text>
      </Row>
      <Text variant="meta" style={s.readout}>
        {value}
      </Text>
    </Row>
  );
}

function Readout({ state, at }: Readonly<{ state: ChartState; at: number }>) {
  const name = state.labels[at];
  return (
    <Box bg="surface2" borderWidth={1} border="border" radius="sm" px={10} py={8} gap={4}>
      {name ? (
        <Text variant="meta" color="textMuted" lines={1}>
          {name}
        </Text>
      ) : null}
      {state.series.map((entry) => {
        const value = entry.column[at] ?? null;
        return value === null ? null : (
          <Reading key={entry.series} entry={entry} value={state.format(value)} />
        );
      })}
    </Box>
  );
}

// The rule is drawn AT the pointer, so taking events it becomes their target and
// the plot reads `offsetX` from a box one pixel wide: the readout jumps to the
// first sample, the rule follows it away from the pointer, and the pair
// flickers. Every part of the plot is decoration and none of it takes the pointer.
function Rule({ x, height }: Readonly<{ x: number; height: number }>) {
  return <Box absolute top={0} start={x} w={1} h={height} bg="tint/14" pointerEvents="none" />;
}

/** The readout for the sample under the pointer, and the rule marking it.
 *  Writing one is also what makes the plot track a pointer at all. */
export function ChartTooltip() {
  const state = useChart('Tooltip');
  const at = state.active;
  if (at === null || at < 0 || at >= state.count) {
    return null;
  }
  const x = px(sampleX(state, at));
  const past = x > state.plot.width / 2;
  return (
    <>
      <Rule x={x} height={state.plot.height} />
      <Box
        absolute
        top={0}
        maxW={READOUT_MAX}
        pointerEvents="none"
        {...(past ? { end: state.plot.width - x + CURSOR_GAP } : { start: x + CURSOR_GAP })}
      >
        <Readout state={state} at={at} />
      </Box>
    </>
  );
}

const sDefinition = styles({
  readout: {
    font: 'ui',
    fontSize: textSizes.caption,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
