import type { HistoryBucket } from '@kromatv/client/admin';
import { useFormat, useLocale, useT } from '@kromatv/ui';
import { Box, Chart, type ChartPoint, type ColorValue, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { KIND_SERIES } from '#admin/features/dashboard/chart-palette';
import { timeAxisNames } from '#admin/features/dashboard/dashboard-time-axis';

const DEFAULT_STEP_SEC = 3;

const METRICS_HEIGHT = 208;
const HISTORY_HEIGHT = 256;
const NEWEST_LABEL_HANG = 24;

export interface MetricsSeries {
  field: string;
  label: string;
  data: number[];
  color: ColorValue;
  fill?: boolean;
}

function sampleTimes(count: number, stepSec: number, startedAtSec?: number): number[] {
  const step = stepSec * 1000;
  const first = startedAtSec === undefined ? Date.now() - (count - 1) * step : startedAtSec * 1000;
  return Array.from({ length: count }, (_, at) => first + at * step);
}

function samplesOf(series: readonly MetricsSeries[], names: readonly string[]): ChartPoint[] {
  return names.map((name, at) => {
    const point: ChartPoint = { at: name };
    for (const one of series) {
      point[one.field] = one.data[at] ?? null;
    }
    return point;
  });
}

interface MetricsChartProps {
  series: MetricsSeries[];
  max: number;
  formatValue: (value: number) => string;
  label: string;
  footer?: ReactNode;
  startedAtSec?: number;
  stepSec?: number;
}

type MetricsSamplesProps = Pick<MetricsChartProps, 'series' | 'startedAtSec' | 'stepSec'>;

type AxisLanguage = Parameters<typeof timeAxisNames>[2];

function metricsSamples(
  { series, startedAtSec, stepSec = DEFAULT_STEP_SEC }: MetricsSamplesProps,
  language: AxisLanguage,
): ChartPoint[] {
  const count = Math.max(0, ...series.map((one) => one.data.length));
  const times = sampleTimes(count, stepSec, startedAtSec);
  return samplesOf(series, timeAxisNames(times, stepSec, language));
}

function marksOf(series: readonly MetricsSeries[]): ReactNode[] {
  return series.map((one) =>
    one.fill ? (
      <Chart.Area key={one.field} series={one.field} label={one.label} color={one.color} />
    ) : (
      <Chart.Line key={one.field} series={one.field} label={one.label} color={one.color} />
    ),
  );
}

const s = styles({ chart: { pe: NEWEST_LABEL_HANG, '@md': { pe: 0 } } });

export function MetricsChart({ footer, ...plot }: Readonly<MetricsChartProps>) {
  const t = useT();
  const locale = useLocale();
  const { time } = useFormat();
  return (
    <Box style={s.chart}>
      <Chart.Root
        data={metricsSamples(plot, { locale, t, time })}
        x="at"
        height={METRICS_HEIGHT}
        min={0}
        max={plot.max}
        format={plot.formatValue}
        label={plot.label}
      >
        <Chart.Grid />
        {marksOf(plot.series)}
        <Chart.Axis edge="left" />
        <Chart.Axis edge="bottom" />
        <Chart.Tooltip />
        <Chart.Legend />
        {footer ? <Chart.Footer>{footer}</Chart.Footer> : null}
      </Chart.Root>
    </Box>
  );
}

export function HistoryBars({
  buckets,
  label,
  footer,
}: Readonly<{ buckets: HistoryBucket[]; label: string; footer?: ReactNode }>) {
  const t = useT();
  const fmt = useFormat();
  const data = buckets.map((bucket) => ({
    at: bucket.label,
    movie: bucket.filmsMs,
    tv: bucket.tvMs,
  }));
  return (
    <Chart.Root data={data} x="at" height={HISTORY_HEIGHT} format={fmt.hours} label={label} min={0}>
      <Chart.Grid />
      <Chart.Bar series="movie" label={t('admin.kindMovie')} color={KIND_SERIES.movie} />
      <Chart.Bar series="tv" label={t('admin.kindTv')} color={KIND_SERIES.tv} stack />
      <Chart.Axis edge="left" />
      <Chart.Axis edge="bottom" />
      <Chart.Tooltip />
      <Chart.Legend />
      {footer ? <Chart.Footer>{footer}</Chart.Footer> : null}
    </Chart.Root>
  );
}
