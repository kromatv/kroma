import { useT } from '@kromatv/module-sdk';
import { EmptyState, Table, useBreakpoint } from '@kromatv/ui/kit';
import type { DownloadHandlers } from './download-actions-menu.component';
import { DOWNLOAD_BOXES } from './download-columns';
import { DownloadList } from './download-list.component';
import { DownloadRowView } from './download-row.component';
import type { LiveDl } from './download-state';
import { DownloadTableHead } from './download-table-head.component';
import type { DownloadView } from './schemas';
import type { DownloadsTable } from './use-downloads-table.hook';

interface DownloadQueueProps {
  queue: DownloadsTable;
  live: Readonly<Record<string, LiveDl>>;
  busy: boolean;
  handlersFor: (dl: DownloadView) => DownloadHandlers;
}

function QueueTable({ queue, live, busy, handlersFor }: Readonly<DownloadQueueProps>) {
  const t = useT();
  return (
    <Table.Root
      columns={DOWNLOAD_BOXES}
      label={t('admin.downloadsTitle')}
      sort={queue.sort}
      onSortChange={queue.onSortChange}
    >
      <DownloadTableHead headings={queue.headings} />
      <Table.Body>
        {queue.table.getRowModel().rows.map(({ id, original: dl }) => (
          <DownloadRowView
            key={id}
            dl={dl}
            live={live[dl.id]}
            busy={busy}
            handlers={handlersFor(dl)}
          />
        ))}
      </Table.Body>
    </Table.Root>
  );
}

function QueueEmpty() {
  const t = useT();
  return (
    <EmptyState.Root size="sm" icon="download">
      <EmptyState.Title>{t('downloads.empty')}</EmptyState.Title>
    </EmptyState.Root>
  );
}

/** The download queue: a table that sorts by its headings from the `md` width
 *  up, one row per download below it, where a phone has no room for columns. */
export function DownloadQueue(props: Readonly<DownloadQueueProps>) {
  const phone = useBreakpoint() === 'base';
  const downloads = props.queue.table.getRowModel().rows.map((row) => row.original);
  if (downloads.length === 0) {
    return <QueueEmpty />;
  }
  if (phone) {
    const { live, busy, handlersFor } = props;
    return <DownloadList downloads={downloads} live={live} busy={busy} handlersFor={handlersFor} />;
  }
  return <QueueTable {...props} />;
}
