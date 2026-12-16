import { Table } from '@kromatv/ui/kit';
import { DownloadActionsMenu, type DownloadHandlers } from './download-actions-menu.component';
import {
  RowAddedCell,
  RowProgressCell,
  RowSpeedCell,
  RowStatusCell,
  RowTitleCell,
} from './download-cells.component';
import { downloadState, type LiveDl } from './download-state';
import type { DownloadView } from './schemas';

interface DownloadRowProps {
  dl: DownloadView;
  live?: LiveDl;
  busy: boolean;
  handlers: DownloadHandlers;
}

/** One download as a row of the queue's table. */
export function DownloadRowView({ dl, live, busy, handlers }: Readonly<DownloadRowProps>) {
  const state = downloadState(dl, live);
  const { status, progress, stat, tone, active } = state;
  return (
    <Table.Row>
      <Table.Cell>
        <RowTitleCell dl={dl} />
      </Table.Cell>
      <Table.Cell>
        <RowProgressCell dl={dl} progress={progress} tone={tone} />
      </Table.Cell>
      <Table.Cell>
        <RowSpeedCell dl={dl} active={active} stat={stat} />
      </Table.Cell>
      <Table.Cell>
        <RowStatusCell dl={dl} status={status} tone={tone} active={active} showClient={false} />
      </Table.Cell>
      <Table.Cell>
        <RowAddedCell dl={dl} />
      </Table.Cell>
      <Table.Cell>
        <DownloadActionsMenu dl={dl} state={state} busy={busy} handlers={handlers} />
      </Table.Cell>
    </Table.Row>
  );
}
