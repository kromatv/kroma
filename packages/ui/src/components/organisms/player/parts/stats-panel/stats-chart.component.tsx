import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { useChromeText } from '#ui/components/organisms/player/hooks/use-chrome-text.hook';
import type { PlayerMeter } from '#ui/components/organisms/player/types';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { type ChartSeries, chartSeries } from './chart-drawing';
import { ChartPlot } from './chart-plot.component';
import type { SampleHistory } from './stats-series';

export interface StatsChartProps {
  /** Meters sharing this chart's axis, in draw order: only ever ones that share
   *  a unit (see PlayerMeter.chart). */
  meters: readonly PlayerMeter[];
  history: SampleHistory;
  /** Plot width. The panel gives the chart band its full inner width. */
  width: number;
  /** Palette offset, so slot assignment is stable across charts: the second
   *  chart's first series is the palette's next colour, not its first. */
  slot: number;
}

const sDefinition = styles({
  title: {
    font: 'ui',
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  value: {
    font: 'ui',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  foot: { font: 'ui', fontWeight: '500' },
});

const titleOf = (meters: readonly PlayerMeter[]) =>
  meters.find((meter) => meter.chartLabel)?.chartLabel ??
  meters.map((meter) => meter.label).join(' · ');

/** One live chart of the stats panel, with every series sharing its axis. */
export function StatsChart({ meters, history, width, slot }: Readonly<StatsChartProps>) {
  const s = useStyles(sDefinition);
  const sized = useChromeText();
  const series = chartSeries(meters, history, slot);
  const reference = meters.find((meter) => meter.reference)?.reference;

  return (
    <Box gap={6}>
      <Box row align="center" between gap={16}>
        <Text style={[s.title, sized('figureTitle')]} color="text/50" lines={1}>
          {titleOf(meters)}
        </Text>
        <Legend series={series} />
      </Box>
      <ChartPlot
        series={series}
        band={meters[0]?.band}
        reference={reference?.value}
        width={width}
      />
      {reference ? (
        <Text style={[s.foot, sized('figureTitle')]} color="text/38">
          {reference.label}
        </Text>
      ) : null}
    </Box>
  );
}

// The value carries identity in text and the dot carries it in colour, so the
// chart still reads in greyscale.
function Legend({ series }: Readonly<{ series: readonly ChartSeries[] }>) {
  const s = useStyles(sDefinition);
  const sized = useChromeText();
  return (
    <Box row align="center" gap={14} shrink={0}>
      {series.map(({ key, display, color }) => (
        <Box key={key} row align="center" gap={6}>
          {series.length > 1 ? <Box w={7} h={7} radius="circle" bg={color} /> : null}
          <Text style={[s.value, sized('figure')]} color="text/82">
            {display}
          </Text>
        </Box>
      ))}
    </Box>
  );
}
