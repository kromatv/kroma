import type { Listener, ListenerExposure } from '@kromatv/client/network';
import type { MessageKey } from '@kromatv/i18n';
import { TABULAR, useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Table, type TableColumn, Text } from '@kromatv/ui/kit';
import { useCallerName } from '#admin/shared/network/network-callers.hook';
import { type BadgeFace, FaceBadge } from '#admin/shared/network/network-face-badge.component';
import { destination } from '#admin/shared/network/network-format';
import { PollStatus } from '#admin/shared/network/network-poll-status.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const LISTENERS_POLL_MS = 15000;

interface ListenerColumn extends TableColumn {
  labelKey: MessageKey;
}

const COLUMNS: readonly ListenerColumn[] = [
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
      <Table.Cell>
        <Text variant="label" lines={1}>
          {callerName(listener.owner)}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <Text variant="meta" color="textMuted" lines={1}>
          {listener.purpose}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <Text variant="meta" style={TABULAR} lines={1}>
          {where(listener)}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <Text variant="meta" color="textMuted">
          {listener.protocol.toUpperCase()}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <FaceBadge faces={EXPOSURE} value={listener.exposure} />
      </Table.Cell>
    </Table.Row>
  );
}

function ListenerTable({ listeners }: Readonly<{ listeners: readonly Listener[] }>) {
  const t = useT();
  const callerName = useCallerName();
  if (listeners.length === 0) {
    return <EmptyNote icon="plug" title="network.listenersEmpty" />;
  }
  return (
    <Table.Root label={t('network.tabListeners')} columns={COLUMNS}>
      <Table.Header>
        <Table.Row>
          {COLUMNS.map((column) => (
            <Table.Cell key={column.labelKey}>{t(column.labelKey)}</Table.Cell>
          ))}
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {listeners.map((listener) => (
          <ListenerRow key={listenerKey(listener)} listener={listener} callerName={callerName} />
        ))}
      </Table.Body>
    </Table.Root>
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
    <>
      <PollStatus poll={poll} rows={4} />
      {poll.data ? <ListenerTable listeners={poll.data.listeners} /> : null}
    </>
  );
}
