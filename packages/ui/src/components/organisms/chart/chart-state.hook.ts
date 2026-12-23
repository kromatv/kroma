import { defineControl, typed, useControl } from '#ui/lib/control';
import type { ChartState } from './chart-context';
import type { ChartRootProps } from './chart-props';
import { type ChartBox, domainOf } from './chart-scale';
import { isMark, seriesOf, topsOf } from './chart-series';
import type { ReactNode } from 'react';

const round = (value: number) => String(Math.round(value * 100) / 100);

const chartControl = defineControl('chart', {
  state: { active: typed<number | null>(null) },
});

type Asked = Omit<ChartRootProps, 'width' | 'height' | 'children'>;

// Left to the React Compiler to memoise, and it has to be: a manual `useMemo`
// here is one the compiler cannot preserve (it sees a dependency mutated further
// down), so writing one costs the whole hook its memoisation. Every part reads
// this, so a fresh object per render would redraw every mark, axis and readout
// whenever anything above the chart did.
/** What every part of a chart reads: its series, their scale and the readout. */
export function useChartState(
  { data, x, min, max, format = round, label, ...held }: Readonly<Asked>,
  kids: ReactNode[],
  plot: ChartBox,
): ChartState {
  const [{ active, setActive }] = useControl(chartControl, held);
  const series = seriesOf(kids.filter(isMark), data);
  const baseline = series.some(({ mark }) => mark !== 'line');
  return {
    data,
    count: data.length,
    plot,
    domain: domainOf(topsOf(series), { min, max, baseline }),
    series,
    band: series.some(({ mark }) => mark === 'bar'),
    labels: data.map((point) => (x ? String(point[x] ?? '') : '')),
    format,
    label,
    active,
    setActive,
  };
}
