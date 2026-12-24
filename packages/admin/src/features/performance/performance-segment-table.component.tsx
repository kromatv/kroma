import { TABULAR } from '@kromatv/module-sdk';
import type { PerfSegmentRow } from '@kromatv/client/performance';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { type SortColumn, Table } from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  figuresLine,
  figuresOf,
  SEGMENT_FIGURES,
  SEGMENT_SORT,
  shortLabel,
  sortRows,
} from '#admin/features/performance/performance-format';
import {
  type PerfColumn,
  PerfEmpty,
  PerfTable,
} from '#admin/features/performance/performance-table.component';
import { PerfRow } from '#admin/features/performance/performance-list.component';
import { PerfName } from '#admin/features/performance/performance-name.component';
import { TextCell } from '#admin/shared/console/headed-table.component';

const COLUMNS: readonly PerfColumn[] = [
  { column: 'label', labelKey: 'perf.colStatement', flex: 1, min: 260 },
  { column: 'count', labelKey: 'perf.colCalls', width: 84, align: 'end' },
  { column: 'total', labelKey: 'perf.colTotal', width: 96, align: 'end' },
  { column: 'p95', labelKey: 'perf.colP95', width: 92, align: 'end' },
  { column: 'max', labelKey: 'perf.colMax', width: 92, align: 'end' },
  { column: 'rows', labelKey: 'perf.colRowsPerCall', width: 120, align: 'end' },
];

function SegmentRow({ row }: Readonly<{ row: PerfSegmentRow }>) {
  const t = useT();
  const label = shortLabel(row.label);
  return (
    <PerfRow open={{ segment: row.key }} name={label} meta={figuresLine(row, t)} flags={row.flags}>
      <Table.Cell>
        <PerfName name={label} origin={row.origin ?? row.kind} flags={row.flags} />
      </Table.Cell>
      {figuresOf(row, SEGMENT_FIGURES).map(([column, value]) => (
        <TextCell key={column} style={TABULAR} lines={1}>
          {value}
        </TextCell>
      ))}
    </PerfRow>
  );
}

/** Statements, spans or measured calls, heaviest first until the reader sorts
 *  them otherwise; a row opens its drawer. */
export function PerfSegmentTable({
  rows,
  labelKey,
}: Readonly<{ rows: readonly PerfSegmentRow[]; labelKey: MessageKey }>) {
  const [sort, setSort] = useState<readonly SortColumn[]>([{ column: 'total', direction: 'desc' }]);
  if (rows.length === 0) {
    return <PerfEmpty icon="database" labelKey="perf.empty" />;
  }
  return (
    <PerfTable columns={COLUMNS} labelKey={labelKey} sort={sort} onSortChange={setSort}>
      {sortRows(rows, sort, SEGMENT_SORT).map((row) => (
        <SegmentRow key={row.key} row={row} />
      ))}
    </PerfTable>
  );
}
