import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Focusable, Icon, Row, SegmentGroup, styles, Text, useStyles } from '@kromatv/ui/kit';
import { ChoiceBar } from '#admin/shared/console/choice-bar.component';
import { ConsoleFilters } from '#admin/shared/console/console-filters.component';
import type {
  LibraryFilter,
  LibraryKind,
  LibrarySort,
  LibraryState,
} from '#admin/shared/monitoring/monitoring-index-model';
import {
  COLUMN,
  COLUMN_GAP,
  POSTER_W,
  type RowColumns,
} from '#admin/features/monitoring/monitoring-title-row.component';

const sDefinition = styles({
  head: { row: true, align: 'center', gap: 8, px: 10, py: 8, mx: -10, my: -8 },
});

const STATES: readonly LibraryState[] = [
  'all',
  'monitored',
  'unmonitored',
  'missing',
  'continuing',
];

const STATE_LABEL: Readonly<Record<LibraryState, MessageKey>> = {
  all: 'monitoring.filter.all',
  monitored: 'monitoring.filter.followed',
  unmonitored: 'monitoring.filter.unfollowed',
  missing: 'monitoring.filter.withMissing',
  continuing: 'monitoring.filter.continuing',
};

interface FilterProps {
  filter: LibraryFilter;
  onChange: (next: LibraryFilter) => void;
}

function activeFilters(filter: LibraryFilter): number {
  return Number(filter.kind !== 'all') + Number(filter.state !== 'all');
}

function KindSegments({ filter, onChange }: Readonly<FilterProps>) {
  const t = useT();
  return (
    <SegmentGroup.Root
      value={filter.kind}
      onValueChange={(kind: LibraryKind) => onChange({ ...filter, kind })}
      label={t('admin.colType')}
    >
      <SegmentGroup.Item value="all">
        <SegmentGroup.Label>{t('monitoring.filter.allKinds')}</SegmentGroup.Label>
      </SegmentGroup.Item>
      <SegmentGroup.Item value="movie">
        <SegmentGroup.Label>{t('monitoring.filter.movies')}</SegmentGroup.Label>
      </SegmentGroup.Item>
      <SegmentGroup.Item value="show">
        <SegmentGroup.Label>{t('monitoring.filter.shows')}</SegmentGroup.Label>
      </SegmentGroup.Item>
    </SegmentGroup.Root>
  );
}

export function LibraryFilters({ filter, onChange }: Readonly<FilterProps>) {
  const t = useT();
  const reset = () => onChange({ ...filter, kind: 'all', state: 'all' });
  return (
    <ConsoleFilters.Root active={activeFilters(filter)} onReset={reset}>
      <ConsoleFilters.Item label={t('admin.colType')}>
        <KindSegments filter={filter} onChange={onChange} />
      </ConsoleFilters.Item>
      <ConsoleFilters.Item label={t('monitoring.colFollowed')}>
        <ChoiceBar
          label={t('monitoring.colFollowed')}
          value={filter.state}
          options={STATES}
          labels={STATE_LABEL}
          onChange={(state) => onChange({ ...filter, state })}
        />
      </ConsoleFilters.Item>
    </ConsoleFilters.Root>
  );
}

interface Heading {
  shown: keyof RowColumns;
  width: number;
  label: MessageKey;
  sort?: LibrarySort;
  end?: boolean;
}

const HEADINGS: readonly Heading[] = [
  { shown: 'counts', width: COLUMN.status, label: 'monitoring.colStatus' },
  { shown: 'counts', width: COLUMN.held, label: 'monitoring.statOnDisk' },
  { shown: 'counts', width: COLUMN.missing, label: 'monitoring.colMissing', sort: 'missing' },
  { shown: 'extras', width: COLUMN.size, label: 'monitoring.colSize', sort: 'size', end: true },
  { shown: 'airing', width: COLUMN.airing, label: 'monitoring.colNextAiring', end: true },
];

interface SortProps {
  filter: LibraryFilter;
  onSort: (sort: LibrarySort) => void;
}

function HeadingCell({ heading, filter, onSort }: Readonly<SortProps & { heading: Heading }>) {
  const t = useT();
  const label = t(heading.label);
  return (
    <Box w={heading.width} shrink={0} align={heading.end ? 'flex-end' : undefined}>
      {heading.sort ? (
        <SortName filter={filter} sort={heading.sort} label={label} onPress={onSort} />
      ) : (
        <Text variant="overline" color="textMuted" lines={1}>
          {label}
        </Text>
      )}
    </Box>
  );
}

interface HeadProps extends FilterProps {
  columns: RowColumns;
  selecting: boolean;
}

export function LibraryHead({ filter, columns, selecting, onChange }: Readonly<HeadProps>) {
  const t = useT();
  const onSort = (sort: LibrarySort) =>
    onChange({ ...filter, sort, descending: filter.sort === sort ? !filter.descending : false });
  return (
    <Row align="center" gap={COLUMN_GAP} px={16} py={10} minW={0}>
      {selecting ? <Box w={20} shrink={0} /> : null}
      <Box w={POSTER_W} shrink={0} />
      <Box flex minW={0}>
        <SortName filter={filter} sort="title" label={t('monitoring.colTitle')} onPress={onSort} />
      </Box>
      {HEADINGS.filter((heading) => columns[heading.shown]).map((heading) => (
        <HeadingCell key={heading.label} heading={heading} filter={filter} onSort={onSort} />
      ))}
      <Box
        w={columns.search ? COLUMN.search + COLUMN_GAP + COLUMN.follow : COLUMN.follow}
        shrink={0}
        align="flex-end"
      >
        <Box minW={COLUMN.follow} align="center">
          <Text variant="overline" color="textMuted" lines={1}>
            {t('monitoring.colFollowed')}
          </Text>
        </Box>
      </Box>
    </Row>
  );
}

function SortName({
  filter,
  sort,
  label,
  onPress,
}: Readonly<{
  filter: LibraryFilter;
  sort: LibrarySort;
  label: string;
  onPress: (sort: LibrarySort) => void;
}>) {
  const s = useStyles(sDefinition);
  const on = filter.sort === sort;
  return (
    <Focusable label={label} onPress={() => onPress(sort)} style={s.head}>
      <Text variant="overline" color={on ? 'accentText' : 'textMuted'} lines={1}>
        {label}
      </Text>
      {on ? (
        <Icon name={filter.descending ? 'chevron-down' : 'chevron-up'} size={14} color="accent" />
      ) : null}
    </Focusable>
  );
}
