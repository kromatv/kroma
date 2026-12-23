import { useStyles } from '#ui/core/styles';
import { typeSpec as textRoles } from '#ui/core/tokens';
// The chrome around a plot: the ruled ground, the two scales, the key and the
// readout. None of it is drawn into the SVG - it is laid out and painted with
// the theme, so the grid and the labels follow the ground the way every other
// surface in the kit does.

import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { Legend } from '#ui/components/molecules/legend';
import { styles } from '#ui/core';
import { useChart } from './chart-context';
import { type ChartLabelSpot, px, sampleX, spreadLabels, ticksOf, yAt } from './chart-scale';

/** Which edge a scale is drawn along. */
type ChartEdge = 'bottom' | 'left';

const TICKS = 5;

/** What each scale reserves for its labels when the caller says nothing. */
const AXIS_ROOM: Record<ChartEdge, number> = { left: 52, bottom: 20 };

const AXIS_GAP = 8;
const TICK_HALF = 8;
const LABEL_ROOM = 72;

// One label every so many samples, so a minute of polling does not print sixty
// names over each other.
function spacing(count: number, width: number): number {
  const slots = Math.max(1, Math.floor(width / LABEL_ROOM));
  return Math.max(1, Math.ceil(count / slots));
}

interface ChartGridProps {
  /** How many rules, both ends included. Defaults to 5. */
  ticks?: number;
}

/** The ruled ground a plot is read against: one horizontal rule per level. */
function ChartGrid({ ticks = TICKS }: Readonly<ChartGridProps>) {
  const state = useChart('Grid');
  return (
    <Box absolute start={0} top={0} w={state.plot.width} h={state.plot.height}>
      {ticksOf(state.domain, ticks).map((level) => (
        <Box
          key={level}
          absolute
          start={0}
          end={0}
          h={1}
          bg="tint/5"
          top={px(yAt(level, state.domain, state.plot))}
        />
      ))}
    </Box>
  );
}

interface ChartAxisProps {
  /** Which edge the scale runs along. */
  edge: ChartEdge;
  /** How many levels a left scale labels, both ends included. Defaults to 5.
   *  A bottom scale draws whatever the points are named, so it ignores this. */
  ticks?: number;
  /** How much room the labels are given, in px. Defaults to 52 on the left and
   *  20 along the bottom. */
  room?: number;
  /** A bottom scale labels one sample in every `every`, counting back from the
   *  newest so that one is always named. Defaults to as many as fit. */
  every?: number;
  /** Overrides the Root's `format` for this scale. */
  format?: (value: number) => string;
}

function BottomLabel({ name, spot }: Readonly<{ name: string; spot: ChartLabelSpot }>) {
  const s = useStyles(sDefinition);
  return (
    <Box absolute top={AXIS_GAP / 2} start={px(spot.start)} w={LABEL_ROOM} align={spot.align}>
      <Text variant="meta" color="textDim" style={s.tick} lines={1}>
        {name}
      </Text>
    </Box>
  );
}

function LeftAxis({
  ticks,
  band,
  format,
}: Readonly<{ ticks: number; band: number; format?: (value: number) => string }>) {
  const s = useStyles(sDefinition);
  const state = useChart('Axis');
  const write = format ?? state.format;
  return (
    <Box w={band} h={state.plot.height} shrink={0}>
      {ticksOf(state.domain, ticks).map((level) => (
        <Box
          key={level}
          absolute
          end={AXIS_GAP}
          top={px(yAt(level, state.domain, state.plot)) - TICK_HALF}
        >
          <Text variant="meta" color="textDim" style={s.tick} lines={1}>
            {write(level)}
          </Text>
        </Box>
      ))}
    </Box>
  );
}

function namedEvery(labels: readonly string[], count: number, step: number): number[] {
  return labels.flatMap((name, at) => (name && (count - 1 - at) % step === 0 ? [at] : []));
}

function BottomAxis({ band, every }: Readonly<{ band: number; every?: number }>) {
  const state = useChart('Axis');
  const shown = namedEvery(
    state.labels,
    state.count,
    every ?? spacing(state.count, state.plot.width),
  );
  const xs = shown.map((at) => sampleX(state, at));
  const spots = spreadLabels(xs, state.plot.width, LABEL_ROOM);
  return (
    <Box h={band} w={state.plot.width} shrink={0}>
      {shown.map((at, slot) => {
        const spot = spots[slot];
        return spot ? <BottomLabel key={at} name={state.labels[at] ?? ''} spot={spot} /> : null;
      })}
    </Box>
  );
}

/** One edge's scale: its levels and their labels. */
function ChartAxis({ edge, ticks = TICKS, room, every, format }: Readonly<ChartAxisProps>) {
  const band = room ?? AXIS_ROOM[edge];
  if (edge === 'left') {
    return <LeftAxis ticks={ticks} band={band} format={format} />;
  }
  return <BottomAxis band={band} every={every} />;
}

/** The key to the plot's colours, one entry per named series. */
function ChartLegend() {
  const state = useChart('Legend');
  const named = state.series.filter((entry) => entry.label);
  if (named.length === 0) {
    return null;
  }
  return (
    <Legend.Root>
      {named.map((entry) => (
        <Legend.Item key={entry.series} color={entry.color}>
          {entry.label}
        </Legend.Item>
      ))}
    </Legend.Root>
  );
}

interface ChartFooterProps {
  /** The caption: an average, a total, the window the samples cover. */
  children?: ReactNode;
}

/** The caption under a plot, on the key's row and pushed to the far end. */
function ChartFooter({ children }: Readonly<ChartFooterProps>) {
  useChart('Footer');
  return (
    <Text variant="meta" color="textDim">
      {children}
    </Text>
  );
}

const sDefinition = styles({
  tick: { font: 'ui', fontSize: textRoles.overline.size, fontWeight: '500' },
});

export type { ChartAxisProps, ChartEdge, ChartFooterProps, ChartGridProps };
export { AXIS_ROOM, ChartAxis, ChartFooter, ChartGrid, ChartLegend };
