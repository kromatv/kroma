import type { InboundRow } from '@kromatv/client/network';
import type { MessageKey } from '@kromatv/i18n';
import { TABULAR } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Table, Text } from '@kromatv/ui/kit';
import { flowVolume } from '#admin/shared/network/network-format';
import { ViaBadge } from '#admin/features/network/network-via-badge.component';
import { type DeviceKind, deviceInfo } from '@kromatv/core';
import {
  type HeadedColumn,
  HeadedTable,
  TextCell,
} from '#admin/shared/console/headed-table.component';

const COLUMNS: readonly HeadedColumn[] = [
  { labelKey: 'network.colClient', flex: 1.8, min: 180 },
  { labelKey: 'network.colAddress', flex: 1.2, min: 130 },
  { labelKey: 'network.colRoute', width: 120 },
  { labelKey: 'network.colRequests', width: 110, align: 'end' },
  { labelKey: 'network.colVolume', flex: 1, min: 96, align: 'end' },
  { labelKey: 'network.colLastSeen', flex: 1, min: 120 },
];

const KIND_LABEL: Record<DeviceKind, MessageKey> = {
  tv: 'network.clientTv',
  mobile: 'network.clientMobile',
  desktop: 'network.clientDesktop',
};

function InboundTableRow({ row }: Readonly<{ row: InboundRow }>) {
  const t = useT();
  const fmt = useFormat();
  const device = deviceInfo(row.userAgent, t('network.clientUnknown'));
  return (
    <Table.Row>
      <Table.Cell>
        <Box minW={0}>
          <Text variant="label" lines={1}>
            {device.label}
          </Text>
          <Text variant="meta" color="textDim" lines={1}>
            {t(KIND_LABEL[device.kind])}
          </Text>
        </Box>
      </Table.Cell>
      <TextCell style={TABULAR} lines={1}>
        {row.address}
      </TextCell>
      <Table.Cell>
        <ViaBadge via={row.via} />
      </Table.Cell>
      <TextCell style={TABULAR}>{row.count}</TextCell>
      <TextCell color="textMuted" style={TABULAR} lines={1}>
        {flowVolume(row, fmt)}
      </TextCell>
      <TextCell color="textDim" lines={1}>
        {fmt.elapsed(row.lastAt)}
      </TextCell>
    </Table.Row>
  );
}

/** One row per client: what it is, where it came from and how, and how much it asked for. */
export function InboundTable({ rows }: Readonly<{ rows: readonly InboundRow[] }>) {
  return (
    <HeadedTable labelKey="network.tabInbound" columns={COLUMNS}>
      {rows.map((row) => (
        <InboundTableRow key={`${row.address}|${row.via}|${row.userAgent}`} row={row} />
      ))}
    </HeadedTable>
  );
}
