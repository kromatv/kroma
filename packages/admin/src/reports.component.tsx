import type { Report, ReportCounts } from '@kromatv/client/reports';
import { useAdminHost, useCap, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { PageHeader } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ReportDrawer, type ReportActions } from '#admin/report-drawer.component';
import { matching, type ReportFilter, WAITING } from '#admin/reports-filter';
import { ReportsFilters } from '#admin/reports-filters.component';
import { ReportsTable } from '#admin/reports-table.component';
import { ConsoleSearch, ConsoleSummary, flash } from '#admin/table-console';

const POLL_MS = 30000;

function useReportQueue() {
  const t = useT();
  const { client } = useAdminHost();
  const { data, reload } = usePoll(['admin', 'reports'], () => client.reports.list(), POLL_MS);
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
  return { data, actions };
}

interface HeaderProps {
  q: string;
  counts: ReportCounts | undefined;
  onSearch: (q: string) => void;
}

function ReportsHeader({ q, counts, onSearch }: Readonly<HeaderProps>) {
  const t = useT();
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.reportsTitle')}</PageHeader.Title>
        <PageHeader.Actions>
          <ConsoleSearch
            value={q}
            onChange={onSearch}
            placeholder={t('reports.searchPlaceholder')}
          />
        </PageHeader.Actions>
      </PageHeader.Root>
      <ConsoleSummary
        total={counts?.total ?? 0}
        totalLabel={t('reports.totalLabel')}
        accent={counts?.open ?? 0}
        accentLabel={t('reports.openLabel')}
      />
    </>
  );
}

/** The problems viewers reported, to search, narrow and triage. A report opens
 *  in a drawer; resolving, dismissing and deleting need `reports.manage`. */
export function ReportsScreen() {
  const canManage = useCap('reports.manage');
  const { data, actions } = useReportQueue();
  const [filter, setFilter] = useState<ReportFilter>(WAITING);
  const narrow = (change: Partial<ReportFilter>) => setFilter((was) => ({ ...was, ...change }));
  const open = (report: Report) => void ReportDrawer.call({ report, canManage, actions });
  const reports = data?.reports ?? [];
  return (
    <>
      <ReportsHeader q={filter.q} counts={data?.counts} onSearch={(q) => narrow({ q })} />
      <ReportsFilters reports={reports} counts={data?.counts} filter={filter} onNarrow={narrow} />
      <ReportsTable
        rows={matching(reports, filter)}
        loaded={data !== null}
        filed={reports.length > 0}
        onOpen={open}
      />
    </>
  );
}
