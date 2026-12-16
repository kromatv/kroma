import type { ElementCounts } from '@kromatv/client/pipeline';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { type ColorValue, Row } from '@kromatv/ui/kit';
import { ConsoleFilters } from '#admin/shared/console/console-filters.component';
import { Chip } from '#admin/shared/console/table-console';

/** The two facets the pipeline table is narrowed by. */
export interface PipelineFacets {
  status: string;
  kind: string;
}

/** Where the pipeline table opens: the titles that need attention, of every kind. */
export const FIRST_FACETS: PipelineFacets = { status: 'attention', kind: 'all' };

function narrowedBy(facets: PipelineFacets): number {
  return Number(facets.status !== FIRST_FACETS.status) + Number(facets.kind !== FIRST_FACETS.kind);
}

/** How many titles each chip stands for, with those that need attention. */
export type Tally = Partial<ElementCounts> & { attention: number };

interface Facet {
  value: string;
  label: MessageKey;
  count: keyof Tally;
  dot?: ColorValue;
}

const STATUSES: readonly Facet[] = [
  { value: 'attention', label: 'pipeline.filter.attention', count: 'attention', dot: 'accent' },
  { value: 'failed', label: 'pipeline.filter.failed', count: 'failed', dot: 'danger' },
  { value: 'running', label: 'pipeline.filter.running', count: 'running', dot: 'accent' },
  { value: 'pending', label: 'pipeline.filter.pending', count: 'pending', dot: 'text/45' },
  { value: 'ok', label: 'pipeline.filter.ok', count: 'ok', dot: 'success' },
  { value: 'all', label: 'pipeline.filter.all', count: 'total' },
];

const KINDS: readonly Facet[] = [
  { value: 'all', label: 'pipeline.filter.allTypes', count: 'total' },
  { value: 'film', label: 'pipeline.filter.films', count: 'film' },
  { value: 'series', label: 'pipeline.filter.series', count: 'series' },
  { value: 'episode', label: 'pipeline.filter.episodes', count: 'episode' },
];

interface FiltersProps {
  facets: PipelineFacets;
  tally: Tally;
  onNarrow: (change: Partial<PipelineFacets>) => void;
}

/** The two rows of chips above the pipeline table: what state a title is in,
 *  then what kind of title it is, each with how many there are. */
export function PipelineFilters({ facets, tally, onNarrow }: Readonly<FiltersProps>) {
  const t = useT();
  const chip = (facet: keyof PipelineFacets, tone: 'accent' | 'blue', choice: Facet) => (
    <Chip
      key={`${facet}-${choice.value}`}
      label={t(choice.label)}
      count={tally[choice.count]}
      dot={choice.dot}
      on={facets[facet] === choice.value}
      tone={tone}
      onClick={() => onNarrow({ [facet]: choice.value })}
    />
  );
  const reset = () => onNarrow(FIRST_FACETS);
  return (
    <ConsoleFilters.Root active={narrowedBy(facets)} onReset={reset} stacked>
      <ConsoleFilters.Item label={t('pipeline.colStatus')}>
        <Row wrap gap={10}>
          {STATUSES.map((choice) => chip('status', 'accent', choice))}
        </Row>
      </ConsoleFilters.Item>
      <ConsoleFilters.Item label={t('admin.colType')}>
        <Row wrap gap={8}>
          {KINDS.map((choice) => chip('kind', 'blue', choice))}
        </Row>
      </ConsoleFilters.Item>
    </ConsoleFilters.Root>
  );
}
