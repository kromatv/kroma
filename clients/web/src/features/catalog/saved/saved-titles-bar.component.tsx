import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Chip, type IconName, Row, SegmentGroup, useBreakpoint } from '@kromatv/ui/kit';
import {
  SAVED_SORTS,
  SAVED_TAB_COPY,
  SAVED_TABS,
  type SavedFacets,
  type SavedFilter,
  type SavedKind,
  type SavedSort,
  type SavedTab,
} from '#web/features/catalog/saved/saved-titles';
import { SortSelect } from '#web/shared/ui/select/sort-select.component';

const SORT_LABEL_KEY: Record<SavedSort, MessageKey> = {
  recent: 'content.sortRecent',
  title: 'content.sortTitle',
  year: 'content.sortYear',
  rating: 'content.sortRating',
};

const SORT_ICON: Record<SavedSort, IconName> = {
  recent: 'history',
  title: 'sort-ascending-letters',
  year: 'calendar',
  rating: 'star',
};

export interface SavedTitlesBarProps {
  tab: SavedTab;
  onTab: (tab: SavedTab) => void;
  facets: SavedFacets;
  filter: SavedFilter;
  onFilter: (filter: SavedFilter) => void;
  sort: SavedSort;
  onSort: (sort: SavedSort) => void;
}

/** What narrows a saved list: which list, which kind of title, and its sort. On
 * a wide page they share one line, elsewhere the lists keep one of their own. */
export function SavedTitlesBar(props: Readonly<SavedTitlesBarProps>) {
  const step = useBreakpoint();
  const tabs = <Tabs {...props} stretch={step === 'base'} />;
  const chips = <Chips {...props} />;
  const sorter = props.facets.total > 0 ? <Sorter {...props} /> : null;

  if (step === 'lg' || step === 'tv') {
    return (
      <Row gap={16} align="center" justify="space-between" wrap mb={24}>
        <Row gap={16} align="center" shrink={1}>
          {tabs}
          {chips}
        </Row>
        {sorter}
      </Row>
    );
  }
  return (
    <Box gap={10} mb={20}>
      {tabs}
      <Row gap={8} align="flex-start" justify="space-between">
        {chips}
        {sorter}
      </Row>
    </Box>
  );
}

type TabsProps = Readonly<Pick<SavedTitlesBarProps, 'tab' | 'onTab'> & { stretch: boolean }>;

function Tabs({ tab, onTab, stretch }: TabsProps) {
  const t = useT();
  return (
    <SegmentGroup.Root<SavedTab>
      value={tab}
      onValueChange={onTab}
      size="sm"
      stretch={stretch}
      label={t('nav.myList')}
    >
      {SAVED_TABS.map((one) => (
        <SegmentGroup.Item key={one} value={one} icon={SAVED_TAB_COPY[one].icon}>
          <SegmentGroup.Label>{t(SAVED_TAB_COPY[one].label)}</SegmentGroup.Label>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}

type ChipsProps = Readonly<Pick<SavedTitlesBarProps, 'facets' | 'filter' | 'onFilter'>>;

function Chips({ facets, filter, onFilter }: ChipsProps) {
  const t = useT();
  const holdsBoth = facets.movies > 0 && facets.shows > 0;
  return (
    <Row gap={8} align="center" wrap shrink={1}>
      {holdsBoth || filter.kind !== 'all' ? (
        <KindChips facets={facets} filter={filter} onFilter={onFilter} />
      ) : null}
      {facets.unavailable > 0 ? (
        <Chip
          icon="clock"
          active={filter.unavailableOnly}
          pressed={filter.unavailableOnly}
          label={t('content.filterUnavailable')}
          count={facets.unavailable}
          onPress={() => onFilter({ ...filter, unavailableOnly: !filter.unavailableOnly })}
        />
      ) : null}
    </Row>
  );
}

function KindChips({ facets, filter, onFilter }: ChipsProps) {
  const t = useT();
  const choosing = (kind: SavedKind) => ({
    active: filter.kind === kind,
    pressed: filter.kind === kind,
    onPress: () => onFilter({ ...filter, kind }),
  });
  return (
    <>
      <Chip {...choosing('all')} label={t('content.filterAll')} />
      <Chip {...choosing('movie')} icon="movie" label={t('nav.films')} count={facets.movies} />
      <Chip {...choosing('show')} icon="device-tv" label={t('nav.series')} count={facets.shows} />
    </>
  );
}

function Sorter({ sort, onSort }: Readonly<Pick<SavedTitlesBarProps, 'sort' | 'onSort'>>) {
  return (
    <SortSelect
      modes={SAVED_SORTS}
      sort={sort}
      onSort={onSort}
      labels={SORT_LABEL_KEY}
      icons={SORT_ICON}
    />
  );
}
