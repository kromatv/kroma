import { TABULAR } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Menu, Row, Table, Text } from '@kromatv/ui/kit';
import { useCallerName } from '#admin/shared/network/network-callers.hook';
import { flowVolume } from '#admin/shared/network/network-format';
import type { DestinationGroup } from '#admin/shared/network/network-host-groups';
import type { HostAction } from '#admin/shared/network/network-host-rule.hook';
import { RouteBadge } from '#admin/shared/network/network-route-badge.component';
import {
  type HeadedColumn,
  HeadedTable,
  TextCell,
} from '#admin/shared/console/headed-table.component';

const COLUMNS: readonly HeadedColumn[] = [
  { labelKey: 'network.colHost', flex: 2, min: 180 },
  { labelKey: 'network.colCallers', flex: 1.2, min: 140 },
  { labelKey: 'network.colRoute', flex: 1, min: 96 },
  { labelKey: 'network.colCount', width: 150, align: 'end' },
  { labelKey: 'network.colVolume', flex: 1, min: 96, align: 'end' },
  { labelKey: 'network.colLastSeen', flex: 1, min: 120 },
  { labelKey: null, width: 56, align: 'end' },
];

interface DestinationRowProps {
  group: DestinationGroup;
  callerName: (caller: string) => string;
  onHostAction: (host: string, action: HostAction) => void;
}

function DestinationRow({ group, callerName, onHostAction }: Readonly<DestinationRowProps>) {
  const t = useT();
  const fmt = useFormat();
  return (
    <Table.Row>
      <Table.Cell>
        <Box minW={0}>
          <Text variant="label" lines={1}>
            {group.host}
          </Text>
          <Text variant="meta" color="textDim" lines={1}>
            {group.purposes.join(', ')}
          </Text>
        </Box>
      </Table.Cell>
      <TextCell color="textMuted" lines={2}>
        {group.callers.map(callerName).join(', ')}
      </TextCell>
      <Table.Cell>
        <Row gap={6} wrap>
          {group.routes.map((route) => (
            <RouteBadge key={route} route={route} />
          ))}
        </Row>
      </Table.Cell>
      <Table.Cell>
        <Box align="flex-end">
          <Text variant="meta" style={TABULAR}>
            {group.count}
          </Text>
          {group.blocked > 0 ? (
            <Text variant="meta" color="danger" style={TABULAR}>
              {t('network.blockedCount', { count: group.blocked })}
            </Text>
          ) : null}
        </Box>
      </Table.Cell>
      <TextCell color="textMuted" style={TABULAR} lines={1}>
        {flowVolume(group, fmt)}
      </TextCell>
      <TextCell color="textDim" lines={1}>
        {fmt.elapsed(group.lastAt)}
      </TextCell>
      <Table.Cell>
        <Menu.Root label={t('network.hostActions', { host: group.host })} align="end">
          <Menu.Trigger />
          <Menu.Item icon="shield-lock" onSelect={() => onHostAction(group.host, 'vpn')}>
            {t('network.vpnHost')}
          </Menu.Item>
          <Menu.Separator />
          <Menu.Item icon="ban" tone="danger" onSelect={() => onHostAction(group.host, 'block')}>
            {t('network.blockHost')}
          </Menu.Item>
        </Menu.Root>
      </Table.Cell>
    </Table.Row>
  );
}

interface DestinationTableProps {
  groups: readonly DestinationGroup[];
  onHostAction: (host: string, action: HostAction) => void;
}

export function DestinationTable({ groups, onHostAction }: Readonly<DestinationTableProps>) {
  const callerName = useCallerName();
  return (
    <HeadedTable labelKey="network.tabDestinations" columns={COLUMNS}>
      {groups.map((group) => (
        <DestinationRow
          key={group.host}
          group={group}
          callerName={callerName}
          onHostAction={onHostAction}
        />
      ))}
    </HeadedTable>
  );
}
