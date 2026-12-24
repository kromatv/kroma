import type { MetricRange, MetricsSnapshot } from '@kromatv/client/admin';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Section } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import {
  type ChartScope,
  type Choice,
  FilterSelect,
  METRIC_RANGES,
  PanelFilters,
  useChoice,
  useRangeOptions,
  useScopeOptions,
} from '#admin/features/dashboard/dashboard-filters';
import { ConsoleFilters } from '#admin/shared/console/console-filters.component';
import { EmptyLine } from '#admin/shared/page/empty-line.component';
import { firstRead, type PolledState } from '#admin/shared/page/poll-status.component';
import { ReadFailed } from '#admin/shared/page/read-failed.component';

const LIVE_POLL_MS = 5000;
const STORED_POLL_MS = 60000;

const DEFAULT_SAMPLE_MS = 3000;

export interface MetricsWindow {
  range: Choice<MetricRange>;
  metrics: MetricsSnapshot | null;
  poll: PolledState<MetricsSnapshot>;
}

/** Each chart calls this for itself: three charts on one range share the
 *  query, and moving one leaves the other two where they were. */
export function useMetricsWindow(): MetricsWindow {
  const { client } = useAdminHost();
  const range = useChoice(useRangeOptions(METRIC_RANGES), 'live');
  const { data, failed, error } = usePoll(
    ['admin', 'metrics', range.value],
    () => client.admin.metrics(range.value),
    range.value === 'live' ? LIVE_POLL_MS : STORED_POLL_MS,
  );
  return { range, metrics: data, poll: { data, failed, error } };
}

export function useScopeChoice<S extends ChartScope>(scopes: readonly [S, ...S[]]): Choice<S> {
  return useChoice(useScopeOptions(scopes), scopes[0]);
}

export function startedAtOf(metrics: MetricsSnapshot | null): number | undefined {
  const startedAt = metrics?.startedAt ?? 0;
  return startedAt === 0 ? undefined : startedAt;
}

export function stepSecOf(metrics: MetricsSnapshot | null): number {
  const stepSecs = metrics?.stepSecs ?? 0;
  return stepSecs > 0 ? stepSecs : (metrics?.sampleIntervalMs ?? DEFAULT_SAMPLE_MS) / 1000;
}

function meanOf(mean: number | undefined, values: readonly number[]): number {
  if (mean !== undefined) {
    return mean;
  }
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

type SeriesKey = keyof MetricsSnapshot['series'];

/** The samples of one series, none before the server answers. */
export function seriesOf(metrics: MetricsSnapshot | null, key: SeriesKey): number[] {
  return metrics?.series[key] ?? [];
}

/** The mean the server measured over the window, else the mean of the samples. */
export function averageOf(metrics: MetricsSnapshot | null, key: SeriesKey): number {
  return meanOf(metrics?.means?.[key], seriesOf(metrics, key));
}

interface Children {
  children: ReactNode;
}

interface ResourceSectionProps<S extends ChartScope> extends Children {
  title: string;
  scope: Choice<S>;
  shown: MetricsWindow;
}

export function ResourceSection<S extends ChartScope>({
  title,
  scope,
  shown,
  children,
}: Readonly<ResourceSectionProps<S>>) {
  const t = useT();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{title}</Section.Title>
        <Section.Actions>
          <PanelFilters range={shown.range} others={[scope]}>
            <ConsoleFilters.Item label={t('logs.source')}>
              <FilterSelect label={t('logs.source')} choice={scope} />
            </ConsoleFilters.Item>
          </PanelFilters>
        </Section.Actions>
      </Section.Header>
      <Measured poll={shown.poll}>{children}</Measured>
    </Section.Root>
  );
}

function Measured({ poll, children }: Readonly<Pick<MetricsWindow, 'poll'> & Children>) {
  if (firstRead(poll).failed) {
    return <ReadFailed error={poll.error} />;
  }
  return poll.data?.complete === false ? (
    <EmptyLine icon="chart-line" title="admin.rangeIncomplete" />
  ) : (
    children
  );
}
