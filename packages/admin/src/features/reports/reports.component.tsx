import type { Report, ReportCounts } from '@kromatv/client/reports';
import { useAdminHost, useCap, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, useBreakpoint } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ConsoleHeader } from '#admin/shared/console/console-header.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';
import { ConsoleToolbar } from '#admin/shared/console/console-toolbar.component';
import { ReportDrawer, type ReportActions } from '#admin/features/reports/report-drawer.component';
import { matching, type ReportFilter, WAITING } from '#admin/features/reports/reports-filter';
import { ReportsFilters } from '#admin/features/reports/reports-filters.component';
import { ReportsList } from '#admin/features/reports/reports-list.component';
import {
  type ReportsQueueProps,
  ReportsTable,
} from '#admin/features/reports/reports-table.component';
import { ConsoleSearch, ConsoleSummary, flash } from '#admin/shared/console/table-console';
import { Polled } from '#admin/shared/page/poll-status.component';

const POLL_MS = 30000;

function useReportQueue() {
  const t = useT();
  const { client } = useAdminHost();
  const { reload, ...poll } = usePoll(['admin', 'reports'], () => client.reports.list(), POLL_MS);
  const act = (notice: string, change: () => Promise<unknown>) =>
    change()
      .then(() => {
        flash(notice);
        void reload();
      })
      .catch((error: unknown) => {
        flash(t('reports.actionFailed'));
        throw error;
      });
  const actions: ReportActions = {
    resolve: (r) =>
      act(t('reports.toastResolved', { title: r.subjectTitle }), () =>
        client.reports.resolve(r.id),
      ),
    dismiss: (r) =>
      act(t('reports.toastDismissed', { title: r.subjectTitle }), () =>
        client.reports.dismiss(r.id),
      ),
    reopen: (r) =>
      act(t('reports.toastReopened', { title: r.subjectTitle }), () => client.reports.reopen(r.id)),
    remove: (r) =>
      act(t('reports.toastDeleted', { title: r.subjectTitle }), () => client.reports.delete(r.id)),
  };
  return { poll, actions };
}

interface HeaderProps {
  filter: ReportFilter;
  reports: readonly Report[];
  counts: ReportCounts | undefined;
  onNarrow: (change: Partial<ReportFilter>) => void;
}

function ReportsHeader({ filter, reports, counts, onNarrow }: Readonly<HeaderProps>) {
  const t = useT();
  const phone = useBreakpoint() === 'base';
  const search = (
    <ConsoleSearch
      value={filter.q}
      onChange={(q) => onNarrow({ q })}
      placeholder={t('reports.searchPlaceholder')}
    />
  );
  return (
    <>
      <ConsoleHeader title={t('admin.reportsTitle')} aside={phone ? null : search} />
      <ConsoleSummary
        total={counts?.total ?? 0}
        totalLabel={t('reports.totalLabel')}
        accent={counts?.open ?? 0}
        accentLabel={t('reports.openLabel')}
      />
      <Box mb={16}>
        <ConsoleToolbar
          search={phone ? search : null}
          filters={
            <ReportsFilters reports={reports} counts={counts} filter={filter} onNarrow={onNarrow} />
          }
        />
      </Box>
    </>
  );
}

function ReportsQueue(props: Readonly<ReportsQueueProps>) {
  const Queue = useBreakpoint() === 'base' ? ReportsList : ReportsTable;
  return <Queue {...props} />;
}

function NoReport({ any }: Readonly<{ any: boolean }>) {
  return <EmptyNote size="sm" icon="flag" title={any ? 'reports.noMatch' : 'reports.empty'} />;
}

/** The problems viewers reported, to search, narrow and triage. A report opens
 *  in a drawer; resolving, dismissing and deleting need `reports.manage`. */
export function ReportsScreen() {
  const canManage = useCap('reports.manage');
  const { poll, actions } = useReportQueue();
  const [filter, setFilter] = useState<ReportFilter>(WAITING);
  const narrow = (change: Partial<ReportFilter>) => setFilter((was) => ({ ...was, ...change }));
  const open = (report: Report) => void ReportDrawer.call({ report, canManage, actions });
  return (
    <>
      <ReportsHeader
        filter={filter}
        reports={poll.data?.reports ?? []}
        counts={poll.data?.counts}
        onNarrow={narrow}
      />
      <Polled poll={poll}>
        {(data) => (
          <ReportsQueue
            rows={matching(data.reports, filter)}
            empty={<NoReport any={data.reports.length > 0} />}
            onOpen={open}
          />
        )}
      </Polled>
    </>
  );
}
