import type { Listener, ListenerExposure } from '@kromatv/client/network';
import { TABULAR, useAdminHost, usePoll } from '@kromatv/module-sdk';
import { Table } from '@kromatv/ui/kit';
import { useCallerName } from '#admin/shared/network/network-callers.hook';
import { type BadgeFace, FaceBadge } from '#admin/shared/network/network-face-badge.component';
import { destination } from '#admin/shared/network/network-format';
import { Polled } from '#admin/shared/page/poll-status.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';
import {
  type HeadedColumn,
  HeadedTable,
  TextCell,
} from '#admin/shared/console/headed-table.component';

const LISTENERS_POLL_MS = 15000;

const COLUMNS: readonly HeadedColumn[] = [
  { labelKey: 'network.colOwner', flex: 1.2, min: 120 },
  { labelKey: 'network.colPurpose', flex: 1, min: 120 },
  { labelKey: 'network.colAddress', flex: 1.4, min: 140 },
  { labelKey: 'network.colProtocol', width: 112 },
  { labelKey: 'network.colExposure', width: 112 },
];

const EXPOSURE: Record<ListenerExposure, BadgeFace> = {
  network: { tone: 'warning', labelKey: 'network.exposureNetwork' },
  loopback: { tone: 'neutral', labelKey: 'network.exposureLoopback' },
};

function where(listener: Listener): string {
  return listener.port === undefined
    ? listener.address
    : destination(listener.address, listener.port);
}

function listenerKey(listener: Listener): string {
  return `${listener.protocol}:${where(listener)}`;
}

interface ListenerRowProps {
  listener: Listener;
  callerName: (caller: string) => string;
}

function ListenerRow({ listener, callerName }: Readonly<ListenerRowProps>) {
  return (
    <Table.Row>
      <TextCell variant="label" lines={1}>
        {callerName(listener.owner)}
      </TextCell>
      <TextCell color="textMuted" lines={1}>
        {listener.purpose}
      </TextCell>
      <TextCell style={TABULAR} lines={1}>
        {where(listener)}
      </TextCell>
      <TextCell color="textMuted">{listener.protocol.toUpperCase()}</TextCell>
      <Table.Cell>
        <FaceBadge faces={EXPOSURE} value={listener.exposure} />
      </Table.Cell>
    </Table.Row>
  );
}

function ListenerTable({ listeners }: Readonly<{ listeners: readonly Listener[] }>) {
  const callerName = useCallerName();
  if (listeners.length === 0) {
    return <EmptyNote icon="plug" title="network.listenersEmpty" />;
  }
  return (
    <HeadedTable labelKey="network.tabListeners" columns={COLUMNS}>
      {listeners.map((listener) => (
        <ListenerRow key={listenerKey(listener)} listener={listener} callerName={callerName} />
      ))}
    </HeadedTable>
  );
}

export function NetworkListeners() {
  const { client } = useAdminHost();
  const poll = usePoll(
    ['admin', 'network', 'listeners'],
    () => client.network.listeners(),
    LISTENERS_POLL_MS,
  );
  return (
    <Polled poll={poll} rows={4}>
      {(data) => <ListenerTable listeners={data.listeners} />}
    </Polled>
  );
}
