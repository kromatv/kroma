import type { PerfSlowRequest, PerfWindow } from '@kromatv/client/performance';
import { useFormat, useT } from '@kromatv/ui';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { type SortColumn, Table, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  figuresOf,
  formatMs,
  SLOW_FIGURES,
  SLOW_SORT,
  sortRows,
} from '#admin/features/performance/performance-format';
import {
  type PerfColumn,
  PerfEmpty,
  PerfNumber,
  PerfTable,
} from '#admin/features/performance/performance-table.component';
import { PerfRow } from '#admin/features/performance/performance-list.component';
import { Polled } from '#admin/shared/page/poll-status.component';

const COLUMNS: readonly PerfColumn[] = [
  { column: 'at', labelKey: 'perf.colAt', width: 130 },
  { column: 'name', labelKey: 'perf.colName', flex: 2.4, min: 220 },
  { labelKey: 'perf.colStatus', width: 80, align: 'end' },
  { column: 'total', labelKey: 'perf.colTotal', width: 96, align: 'end' },
  { column: 'sql', labelKey: 'perf.colSql', width: 120, align: 'end' },
  { labelKey: 'perf.colRepeat', flex: 1, min: 120, align: 'end' },
];

function SlowRow({ row }: Readonly<{ row: PerfSlowRequest }>) {
  const t = useT();
  const at = useFormat().elapsed(row.atMs);
  const total = t('perf.listTotal', { time: formatMs(row.totalMs) });
  return (
    <PerfRow open={{ slow: row.id }} name={row.name} meta={`${at} · ${total}`}>
      <Table.Cell>
        <Text variant="meta" color="textDim" lines={1}>
          {at}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <Text variant="label" font="mono" lines={1}>
          {row.name}
        </Text>
      </Table.Cell>
      {figuresOf(row, SLOW_FIGURES).map(([column, value]) => (
        <Table.Cell key={column}>
          <PerfNumber>{value}</PerfNumber>
        </Table.Cell>
      ))}
    </PerfRow>
  );
}

function SlowTable({ requests }: Readonly<{ requests: readonly PerfSlowRequest[] }>) {
  const [sort, setSort] = useState<readonly SortColumn[]>([{ column: 'at', direction: 'desc' }]);
  if (requests.length === 0) {
    return <PerfEmpty icon="stopwatch" labelKey="perf.emptySlow" />;
  }
  return (
    <PerfTable columns={COLUMNS} labelKey="perf.tabSlow" sort={sort} onSortChange={setSort}>
      {sortRows(requests, sort, SLOW_SORT).map((row) => (
        <SlowRow key={row.id} row={row} />
      ))}
    </PerfTable>
  );
}

/** The requests of the period that were slow or ran one segment in a loop,
 *  newest first; a row opens its waterfall. */
export function PerfSlowList({ window }: Readonly<{ window: PerfWindow }>) {
  const { client } = useAdminHost();
  const poll = usePoll(
    ['admin', 'performance', 'slow', window],
    () => client.performance.slow(window),
    10000,
  );
  return (
    <>
      <Polled poll={poll}>{(data) => <SlowTable requests={data.requests} />}</Polled>
    </>
  );
}
