import type { PerfOverview, PerfWindow } from '@kromatv/client/performance';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { Box, Callout, PageHeader, useBreakpoint, useStableCallback } from '@kromatv/ui/kit';
import { PerfScopeDrawer } from '#admin/features/performance/performance-scope-drawer.component';
import { PerfScopeTable } from '#admin/features/performance/performance-scope-table.component';
import { PerfSegmentDrawer } from '#admin/features/performance/performance-segment-drawer.component';
import { PerfSegmentTable } from '#admin/features/performance/performance-segment-table.component';
import { PerfSlowDrawer } from '#admin/features/performance/performance-slow-drawer.component';
import { PerfSlowList } from '#admin/features/performance/performance-slow.component';
import { offNotice, segmentsOf } from '#admin/features/performance/performance-format';
import {
  closed,
  type OpenDrawer,
  openDrawer,
  PERF_TABS,
  type PerfSearch,
  type PerfTab,
  shownIn,
} from '#admin/features/performance/performance-tabs';
import { TabBar } from '#admin/shared/console/choice-bar.component';
import { PerfNavContext } from '#admin/features/performance/performance-nav';
import { PerfToolbar } from '#admin/features/performance/performance-toolbar.component';
import { type ReactNode, useMemo, useState } from 'react';
import { Polled, type PolledState } from '#admin/shared/page/poll-status.component';

const TAB_LABEL: Readonly<Record<PerfTab, MessageKey>> = {
  requests: 'perf.tabRequests',
  jobs: 'perf.tabJobs',
  statements: 'perf.tabStatements',
  functions: 'perf.tabFunctions',
  slow: 'perf.tabSlow',
};

interface PerformancePageProps {
  search: PerfSearch;
  onSearch: (next: PerfSearch) => void;
}

interface PerformanceScreenProps {
  /** The tab, period and drawers shown, as the shell keeps them (the web's
   *  URL). Left out, the page keeps its own, starting on the requests of the
   *  last hour. */
  search?: PerfSearch;
  onSearch?: (next: PerfSearch) => void;
}

type MeasuredTab = Exclude<PerfTab, 'slow'>;

const MEASURED: Readonly<Record<MeasuredTab, (overview: PerfOverview) => ReactNode>> = {
  requests: (overview) => <PerfScopeTable rows={overview.requests} labelKey="perf.tabRequests" />,
  jobs: (overview) => <PerfScopeTable rows={overview.jobs} labelKey="perf.tabJobs" />,
  statements: (overview) => (
    <PerfSegmentTable
      rows={segmentsOf(overview.segments, 'statements')}
      labelKey="perf.tabStatements"
    />
  ),
  functions: (overview) => (
    <PerfSegmentTable
      rows={segmentsOf(overview.segments, 'functions')}
      labelKey="perf.tabFunctions"
    />
  ),
};

interface DrawerProps {
  open: OpenDrawer;
  onClose: () => void;
}

function SlowDrawer({ open, onClose }: Readonly<DrawerProps>) {
  return open.slow ? <PerfSlowDrawer id={open.slow} onClose={onClose} /> : null;
}

function ScopeDrawer({ open, onClose }: Readonly<DrawerProps>) {
  if (open.scope) {
    return <PerfScopeDrawer row={open.scope} onClose={onClose} />;
  }
  return <SlowDrawer open={open} onClose={onClose} />;
}

function Drawers({
  search,
  overview,
  onSearch,
}: Readonly<PerformancePageProps & { overview: PerfOverview | null }>) {
  const close = () => onSearch(closed(search));
  const open = openDrawer(search, overview);
  if (open.segment) {
    return <PerfSegmentDrawer row={open.segment} onClose={close} />;
  }
  return <ScopeDrawer open={open} onClose={close} />;
}

type OverviewPoll = PolledState & { data: PerfOverview | null };

function Measured({ tab, poll }: Readonly<{ tab: MeasuredTab; poll: OverviewPoll }>) {
  return (
    <Polled poll={poll} rows={10}>
      {(data) => MEASURED[tab](data)}
    </Polled>
  );
}

function Body({
  tab,
  window,
  poll,
}: Readonly<{ tab: PerfTab; window: PerfWindow; poll: OverviewPoll }>) {
  if (tab === 'slow') {
    return <PerfSlowList window={window} />;
  }
  return <Measured tab={tab} poll={poll} />;
}

function OffNotice({ overview }: Readonly<{ overview: PerfOverview | null }>) {
  const t = useT();
  const notice = offNotice(overview);
  if (!notice) {
    return null;
  }
  return (
    <Box mb={16}>
      <Callout.Root tone="accent">
        <Callout.Title>{t(notice)}</Callout.Title>
      </Callout.Root>
    </Box>
  );
}

function Tabs({ tab, onTab }: Readonly<{ tab: PerfTab; onTab: (next: PerfTab) => void }>) {
  const t = useT();
  return (
    <TabBar
      label={t('perf.title')}
      value={tab}
      options={PERF_TABS}
      labels={TAB_LABEL}
      onChange={onTab}
    />
  );
}

function TabsLine({ children }: Readonly<{ children: ReactNode }>) {
  if (useBreakpoint() === 'base') {
    return null;
  }
  return (
    <Box mb={20} align="flex-start">
      {children}
    </Box>
  );
}

function PerfHeader() {
  const t = useT();
  return (
    <PageHeader.Root>
      <PageHeader.Title>{t('perf.title')}</PageHeader.Title>
      <PageHeader.Subtitle>{t('perf.sub')}</PageHeader.Subtitle>
    </PageHeader.Root>
  );
}

function PerformanceBody({ search, onSearch }: Readonly<PerformancePageProps>) {
  const { client } = useAdminHost();
  const { tab, window } = shownIn(search);
  const { reload, ...poll } = usePoll(
    ['admin', 'performance', window],
    () => client.performance.overview(window),
    10000,
  );
  const overview = poll.data;
  const tabs = <Tabs tab={tab} onTab={(next) => onSearch({ ...search, tab: next })} />;
  return (
    <>
      <PerfHeader />
      <PerfToolbar
        overview={overview}
        window={window}
        onWindow={(next) => onSearch({ ...search, window: next })}
        onSwitched={() => void reload()}
        tabs={tabs}
      />
      <OffNotice overview={overview} />
      <TabsLine>{tabs}</TabsLine>
      <Body tab={tab} window={window} poll={poll} />
      <Drawers search={search} overview={overview} onSearch={onSearch} />
    </>
  );
}

/** Where the server spends its time, per route, job, statement and function,
 *  with the slow requests, each opening a drawer with its detail. */
export function PerformanceScreen({ search, onSearch }: Readonly<PerformanceScreenProps>) {
  const [own, setOwn] = useState<PerfSearch>({});
  const shown = search ?? own;
  const go = useStableCallback((next: PerfSearch) => {
    setOwn(next);
    onSearch?.(next);
  });
  const nav = useMemo(() => ({ search: shown, go }), [shown, go]);
  return (
    <PerfNavContext value={nav}>
      <PerformanceBody search={shown} onSearch={go} />
    </PerfNavContext>
  );
}
