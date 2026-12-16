import type { Report } from '@kromatv/client/reports';
import { useT } from '@kromatv/ui';
import { ListRow, Surface, TableSkeleton } from '@kromatv/ui/kit';
import { categoryMeta } from '#admin/features/reports/report-meta';
import { ReportStatusPill } from '#admin/features/reports/report-status-pill.component';
import type { ReportsQueueProps } from '#admin/features/reports/reports-table.component';

function ReportItem({ report, onOpen }: Readonly<{ report: Report; onOpen: () => void }>) {
  const t = useT();
  const author = report.reportedByName ?? t('reports.unknownUser');
  const day = new Date(report.createdAt).toLocaleDateString();
  return (
    <ListRow.Root onPress={onOpen}>
      <ListRow.Label>{report.subjectTitle}</ListRow.Label>
      <ListRow.Hint lines={2}>
        {`${t(categoryMeta(report.category).labelKey)} · ${author} · ${day}`}
      </ListRow.Hint>
      <ListRow.Trailing>
        <ReportStatusPill status={report.status} />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

/** The queue as a phone reads it: one row per report the filters keep, its
 *  title, then its category, author and date, its status last; a press opens
 *  it. */
export function ReportsList({ rows, loaded, empty, onOpen }: Readonly<ReportsQueueProps>) {
  if (!loaded) {
    return <TableSkeleton rows={8} />;
  }
  if (rows.length === 0) {
    return (
      <Surface elevated pad="none" border="border" py={28}>
        {empty}
      </Surface>
    );
  }
  return (
    <ListRow.Group>
      {rows.map((report) => (
        <ReportItem key={report.id} report={report} onOpen={() => onOpen(report)} />
      ))}
    </ListRow.Group>
  );
}
