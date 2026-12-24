import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Select, type SortColumn, useBreakpoint } from '@kromatv/ui/kit';
import {
  type HistorySearch,
  type HistorySort,
  historyOrderedBy,
  historySort,
} from '#admin/features/history/history-query';
import { ConsoleFilters } from '#admin/shared/console/console-filters.component';
import { FilterTrigger } from '#admin/shared/console/filter-trigger.component';

type Order = SortColumn & { column: HistorySort; labelKey: MessageKey };

const ORDERS: readonly Order[] = [
  { column: 'endedAt', direction: 'desc', labelKey: 'admin.colWhen' },
  { column: 'watchedMs', direction: 'desc', labelKey: 'admin.colWatched' },
  { column: 'title', direction: 'asc', labelKey: 'admin.colTitle' },
  { column: 'username', direction: 'asc', labelKey: 'admin.colUser' },
];

interface HistoryOrderProps {
  search: HistorySearch;
  onSearchChange: (next: HistorySearch) => void;
}

/** What orders the plays on a phone, whose list has no column to press. */
export function HistoryOrder({ search, onSearchChange }: Readonly<HistoryOrderProps>) {
  const t = useT();
  const pick = (next: string) =>
    onSearchChange(
      historyOrderedBy(
        search,
        ORDERS.filter(({ column }) => column === next),
      ),
    );
  if (useBreakpoint() !== 'base') {
    return null;
  }
  const label = t('browse.sortBy');
  return (
    <ConsoleFilters.Item label={label}>
      <Select.Root label={label} value={historySort(search)[0]?.column} onValueChange={pick}>
        <FilterTrigger />
        {ORDERS.map(({ column, labelKey }) => (
          <Select.Item key={column} value={column} label={t(labelKey)} />
        ))}
      </Select.Root>
    </ConsoleFilters.Item>
  );
}
