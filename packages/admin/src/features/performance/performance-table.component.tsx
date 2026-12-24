import type { MessageKey } from '@kromatv/i18n';
import { type IconName, type SortColumn, type TableColumn, useBreakpoint } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { HeadedTable } from '#admin/shared/console/headed-table.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';
import { PerfList } from '#admin/features/performance/performance-list.component';

/** A column of a Performance table, headed by a message. */
export interface PerfColumn extends TableColumn {
  labelKey: MessageKey;
}

interface PerfTableProps {
  columns: readonly PerfColumn[];
  labelKey: MessageKey;
  sort: readonly SortColumn[];
  onSortChange: (next: readonly SortColumn[]) => void;
  children: ReactNode;
}

/** The frame every Performance table shares: sortable headings, widths the
 *  reader can drag, and the rows the caller already ordered, each a
 *  `PerfRow`. On a phone the rows are a list, under a select for the column
 *  they are ordered by. */
export function PerfTable({ labelKey, ...table }: Readonly<PerfTableProps>) {
  if (useBreakpoint() === 'base') {
    return <PerfList {...table} />;
  }
  return <HeadedTable labelKey={labelKey} {...table} required resizable />;
}

/** What a Performance tab shows when its period measured nothing. */
export function PerfEmpty({ icon, labelKey }: Readonly<{ icon: IconName; labelKey: MessageKey }>) {
  return <EmptyNote icon={icon} title={labelKey} />;
}
