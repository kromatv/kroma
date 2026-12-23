// @vitest-environment jsdom
import { Permission, User } from '@kromatv/client/accounts';
import { createQueryClient } from '@kromatv/client/query';
import { brandedId } from '@kromatv/module-sdk';
import { KitProvider } from '@kromatv/ui/kit';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DashboardScreen } from '#admin/features/dashboard/dashboard.component';
import { HistoryScreen } from '#admin/features/history/history.component';
import { JobDetailPanel } from '#admin/features/jobs/jobs-detail.component';
import { JobsScreen } from '#admin/features/jobs/jobs.component';
import { LibrariesScreen } from '#admin/features/libraries/libraries.component';
import { LogsScreen } from '#admin/features/logs/logs.component';
import { ModuleDetailScreen } from '#admin/features/modules/module-detail.component';
import { ModuleLogs } from '#admin/features/modules/module-logs.component';
import { ModuleNetwork } from '#admin/features/modules/module-network.component';
import { ModulesScreen } from '#admin/features/modules/modules.component';
import { MonitoringDetailScreen } from '#admin/features/monitoring/monitoring-detail.component';
import { LibraryTitles } from '#admin/features/monitoring/monitoring-list.component';
import { NotificationDeliveries } from '#admin/features/notifications/notification-deliveries.component';
import { PerfSlowList } from '#admin/features/performance/performance-slow.component';
import { PerformanceScreen } from '#admin/features/performance/performance.component';
import { PipelineScreen } from '#admin/features/pipeline/pipeline.component';
import { ReportsScreen } from '#admin/features/reports/reports.component';
import { RequestDetailScreen } from '#admin/features/requests/request-detail.component';
import { RequestsQueue } from '#admin/features/requests/requests-queue.component';
import { UpcomingList } from '#admin/features/requests/upcoming-list.component';
import { StorageScreen } from '#admin/features/storage/storage.component';
import { UsersScreen } from '#admin/features/users/users.component';
import { LibraryVisibility } from '#admin/shared/access/library-visibility.component';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';

const REASON = 'The disk is full';

const OWNER = User.parse({
  id: 'u1',
  email: 'owner@kroma.test',
  username: 'owner',
  permissions: Permission.options,
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

const JOB = brandedId('JobKey').parse('library.scan');
const REQUEST = brandedId('RequestId').parse('r1');

const refuse = () => Promise.resolve(Response.json({ error: REASON }, { status: 500 }));

const client = createQueryClient({ baseUrl: 'http://kroma.test', fetch: refuse });

beforeEach(() => {
  vi.stubGlobal('fetch', refuse);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each<[string, () => ReactNode]>([
  ['the watch history', () => <HistoryScreen search={{}} onSearchChange={() => undefined} />],
  ['the background jobs', () => <JobsScreen />],
  ['the runs of a job', () => <JobDetailPanel jobKey={JOB} />],
  ['the libraries', () => <LibrariesScreen />],
  ['the logs', () => <LogsScreen />],
  ['the logs of a module', () => <ModuleLogs id="tv.kroma.torrents" />],
  ['a module', () => <ModuleDetailScreen id="tv.kroma.torrents" />],
  ['what a module reached', () => <ModuleNetwork id="tv.kroma.torrents" />],
  ['the modules', () => <ModulesScreen />],
  ['the titles of the library', () => <LibraryTitles view="all" onView={() => undefined} />],
  ['a followed title', () => <MonitoringDetailScreen kind="movie" tmdbId={603} />],
  ['the notifications sent', () => <NotificationDeliveries />],
  ['the measures', () => <PerformanceScreen />],
  ['the slow requests', () => <PerfSlowList window="24h" />],
  ['the pipeline', () => <PipelineScreen />],
  ['the reports', () => <ReportsScreen />],
  ['a media request', () => <RequestDetailScreen id={REQUEST} />],
  ['the media requests', () => <RequestsQueue />],
  ['what is due to land', () => <UpcomingList />],
  ['the storage', () => <StorageScreen />],
  ['the members', () => <UsersScreen />],
  [
    'the libraries a member may see',
    () => <LibraryVisibility granted={[]} onChange={() => undefined} />,
  ],
])('says why %s cannot be read', async (_, Page) => {
  render(
    <ConsoleStage client={client} user={OWNER}>
      <KitProvider>
        <Page />
      </KitProvider>
    </ConsoleStage>,
  );

  expect(await screen.findAllByText(REASON)).not.toHaveLength(0);
  expect(screen.queryByText(/nothing|no .* yet|empty/i)).toBeNull();
});

it('says why under the title of every section of the dashboard', async () => {
  render(
    <ConsoleStage client={client} user={OWNER}>
      <KitProvider>
        <DashboardScreen />
      </KitProvider>
    </ConsoleStage>,
  );

  await waitFor(() => expect(screen.getAllByText(REASON)).toHaveLength(8));
  expect(screen.queryByText(/nothing|no account/i)).toBeNull();
});
