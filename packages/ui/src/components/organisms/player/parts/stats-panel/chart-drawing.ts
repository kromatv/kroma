import {
  bandPath,
  type ChartBox,
  type Extent,
  endPoint,
  extentOf,
  px,
  seriesPath,
  yAt,
} from '#ui/components/organisms/player/lib/chart-geometry';
import type { PlayerMeter } from '#ui/components/organisms/player/types';
import type { ColorValue } from '#ui/core';
import { SERIES_COLORS } from '#ui/core/tokens';
import type { SampleHistory } from './stats-series';

const [, , LAST_COLOR] = SERIES_COLORS;

/** One meter as its chart draws it. */
export interface ChartSeries {
  key: string;
  display: string;
  color: ColorValue;
  data: readonly number[];
}

/** The meters with their samples and colours, resolved before any geometry so a
 * trace and its legend can never drift apart. Past the end of the palette the
 * last colour repeats: a made-up hue would fail the colourblind checks. */
export function chartSeries(
  meters: readonly PlayerMeter[],
  history: SampleHistory,
  slot: number,
): ChartSeries[] {
  return meters.map(({ key, display, color }, at) => ({
    key,
    display,
    color: color ?? SERIES_COLORS[slot + at] ?? LAST_COLOR,
    data: history.get(key) ?? [],
  }));
}

/** One series drawn: its line, and the dot on its newest sample. */
export interface ChartTrace {
  key: string;
  color: ColorValue;
  line: string;
  dot: { x: number; y: number } | null;
}

// Closes an open trace down to the baseline so one path can be filled as an
// area: cheaper, and exactly aligned with the line it sits under.
function closeToBaseline(d: string, box: ChartBox): string {
  const [, start] = /^M([\d.]+) /.exec(d) ?? [];
  return start ? `${d}L${box.width} ${box.height}L${start} ${box.height}Z` : '';
}

function bandOf([upper, lower]: readonly ChartSeries[], extent: Extent, box: ChartBox): string {
  return upper && lower ? bandPath(upper.data, lower.data, extent, box) : '';
}

/** Every path of one chart, on the one axis its series share. */
export function drawChart(
  series: readonly ChartSeries[],
  box: ChartBox,
  { band = false, reference }: { band?: boolean; reference?: number },
) {
  const extent = extentOf(
    series.map(({ data }) => data),
    reference,
  );
  const traces = series.map<ChartTrace>(({ key, color, data }) => ({
    key,
    color,
    line: seriesPath(data, extent, box),
    dot: endPoint(data, extent, box),
  }));
  const alone = traces.length === 1 ? traces[0] : undefined;
  return {
    traces,
    // Under a LONE trace only: a pair has the band between them carrying the
    // fill, and a second wash there turns the plot to mud.
    area: alone ? closeToBaseline(alone.line, box) : '',
    band: band ? bandOf(series, extent, box) : '',
    referenceY: reference == null ? null : px(yAt(reference, extent, box)),
  };
}
