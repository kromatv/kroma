import type { Report, ReportCategory, ReportCounts } from '@kromatv/client/reports';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { type ColorValue, Row } from '@kromatv/ui/kit';
import { ConsoleFilters } from '#admin/shared/console/console-filters.component';
import { categoryMeta } from '#admin/features/reports/report-meta';
import { type ReportFilter, WAITING } from '#admin/features/reports/reports-filter';
import { Chip } from '#admin/shared/console/table-console';

interface Bucket {
  status: ReportFilter['status'];
  label: MessageKey;
  count: keyof ReportCounts;
  dot?: ColorValue;
}

const BUCKETS: readonly Bucket[] = [
  { status: 'open', label: 'reports.status.open', count: 'open', dot: 'accent' },
  { status: 'resolved', label: 'reports.status.resolved', count: 'resolved', dot: 'success' },
  { status: 'dismissed', label: 'reports.status.dismissed', count: 'dismissed', dot: 'glyph' },
  { status: 'all', label: 'reports.filterAll', count: 'total' },
];

const CATEGORIES: readonly ReportCategory[] = ['metadata', 'video', 'audio', 'subtitles', 'other'];

interface FiltersProps {
  reports: readonly Report[];
  counts: ReportCounts | undefined;
  filter: ReportFilter;
  onNarrow: (change: Partial<ReportFilter>) => void;
}

function StatusChips({ counts, filter, onNarrow }: Readonly<Omit<FiltersProps, 'reports'>>) {
  const t = useT();
  return (
    <Row wrap gap={10}>
      {BUCKETS.map((bucket) => (
        <Chip
          key={bucket.status}
          label={t(bucket.label)}
          count={counts?.[bucket.count]}
          dot={bucket.dot}
          on={filter.status === bucket.status}
          onClick={() => onNarrow({ status: bucket.status })}
        />
      ))}
    </Row>
  );
}

function CategoryChips({ reports, filter, onNarrow }: Readonly<Omit<FiltersProps, 'counts'>>) {
  const t = useT();
  const tally = (category: ReportCategory) =>
    reports.filter((report) => report.category === category).length;
  return (
    <Row wrap gap={8}>
      <Chip
        label={t('reports.filterAll')}
        on={filter.category === 'all'}
        tone="blue"
        onClick={() => onNarrow({ category: 'all' })}
      />
      {CATEGORIES.map((category) => (
        <Chip
          key={category}
          label={t(categoryMeta(category).labelKey)}
          count={tally(category)}
          tone="blue"
          on={filter.category === category}
          onClick={() => onNarrow({ category })}
        />
      ))}
    </Row>
  );
}

function narrowedBy(filter: ReportFilter): number {
  return Number(filter.status !== WAITING.status) + Number(filter.category !== WAITING.category);
}

/** The queue's two rows of chips: the triage state, then the category. */
export function ReportsFilters(props: Readonly<FiltersProps>) {
  const t = useT();
  const reset = () => props.onNarrow({ status: WAITING.status, category: WAITING.category });
  return (
    <ConsoleFilters.Root active={narrowedBy(props.filter)} onReset={reset} stacked>
      <ConsoleFilters.Item label={t('reports.colStatus')}>
        <StatusChips {...props} />
      </ConsoleFilters.Item>
      <ConsoleFilters.Item label={t('reports.colCategory')}>
        <CategoryChips {...props} />
      </ConsoleFilters.Item>
    </ConsoleFilters.Root>
  );
}
