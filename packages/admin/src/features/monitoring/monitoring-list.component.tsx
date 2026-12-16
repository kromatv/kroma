import type { LibraryTitle } from '@kromatv/client/monitoring';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  Divider,
  Pagination,
  Row,
  Surface,
  TableSkeleton,
  Text,
  useBreakpoint,
} from '@kromatv/ui/kit';
import { useMemo, useState } from 'react';
import { ConsoleToolbar } from '#admin/shared/console/console-toolbar.component';
import { EmptyCard } from '#admin/features/monitoring/empty-card.component';
import { MonitorTitlesDialog } from '#admin/features/monitoring/monitoring-add-dialog.component';
import { BulkBar } from '#admin/features/monitoring/monitoring-bulk.component';
import {
  filterLibrary,
  type LibraryFilter,
  titleKey,
} from '#admin/shared/monitoring/monitoring-index-model';
import {
  MonitoringNotice,
  type MonitoringNoticeState,
  useMonitoringNotice,
} from '#admin/features/monitoring/monitoring-notice.component';
import {
  LibraryRow,
  type RowColumns,
} from '#admin/features/monitoring/monitoring-title-row.component';
import { PageActions } from '#admin/shared/console/page-actions.component';
import {
  LibraryFilters,
  LibraryHead,
} from '#admin/features/monitoring/monitoring-toolbar.component';
import { ConsoleSearch } from '#admin/shared/console/table-console';
import {
  followRefs,
  libraryColumns,
  pageOf,
  useLibraryBulk,
  useLibraryFilter,
  type ViewProps,
} from '#admin/features/monitoring/library-titles';
import { useLibraryIndex, useTitleFollow } from '#admin/shared/monitoring/use-monitoring';
import { usePicked } from '#admin/features/monitoring/use-picked.hook';

type Say = MonitoringNoticeState['say'];

function useSelection(shown: readonly LibraryTitle[]) {
  const pick = usePicked<LibraryTitle>(titleKey);
  const [selecting, setSelecting] = useState(false);
  const selectable = shown.filter((row) => row.tmdbId !== null);
  const leave = () => {
    setSelecting(false);
    pick.clear();
  };
  return {
    ...pick,
    selecting,
    selectable,
    leave,
    chosen: [...pick.picked.values()],
    everything: selectable.every((row) => pick.picked.has(titleKey(row))),
    flip: () => (selecting ? leave() : setSelecting(true)),
    all: () => pick.add(selectable),
  };
}

type Selection = ReturnType<typeof useSelection>;

interface ToolbarProps {
  filter: LibraryFilter;
  onFilter: (next: LibraryFilter) => void;
  select: Selection;
  onAdd: () => void;
}

function LibraryToolbar({ filter, onFilter, select, onAdd }: Readonly<ToolbarProps>) {
  const t = useT();
  return (
    <Box mb={16}>
      <ConsoleToolbar
        search={
          <ConsoleSearch
            value={filter.needle}
            onChange={(needle) => onFilter({ ...filter, needle })}
            placeholder={t('monitoring.searchPlaceholder')}
          />
        }
        filters={<LibraryFilters filter={filter} onChange={onFilter} />}
        actions={
          <PageActions
            primary={{ label: t('monitoring.addTitle'), icon: 'plus', onPress: onAdd }}
            more={[
              {
                label: t(select.selecting ? 'monitoring.selectDone' : 'monitoring.select'),
                icon: 'checkbox',
                pressed: select.selecting,
                onPress: select.flip,
              },
            ]}
          />
        }
      />
    </Box>
  );
}

function LibraryEmpty({ none, onAdd }: Readonly<{ none: boolean; onAdd: () => void }>) {
  const t = useT();
  if (!none) {
    return <EmptyCard icon="search" title="monitoring.noMatch" />;
  }
  return (
    <EmptyCard icon="radar" title="monitoring.empty">
      <Button icon="plus" label={t('monitoring.addTitle')} onPress={onAdd} />
    </EmptyCard>
  );
}

interface PagerProps {
  at: number;
  onAt: (page: number) => void;
  pageCount: number;
  shown: number;
  total: number;
}

function LibraryPager({ at, onAt, pageCount, shown, total }: Readonly<PagerProps>) {
  const t = useT();
  if (pageCount <= 1) {
    return null;
  }
  return (
    <Row wrap gap={12} align="center" justify="space-between">
      <Text variant="meta" color="textDim">
        {t('monitoring.shownOf', { shown, total })}
      </Text>
      <Pagination.Root
        page={at}
        pageCount={pageCount}
        onPageChange={onAt}
        label={t('monitoring.title')}
        size="sm"
      />
    </Row>
  );
}

function useFollowSaid(say: Say) {
  const t = useT();
  return useTitleFollow({
    onSaved: (row, monitored, undo) => {
      const key = monitored ? 'monitoring.saidFollowed' : 'monitoring.saidUnfollowed';
      say(t(key, { title: row.title }), undo);
    },
    onFailed: () => say(t('monitoring.actionFailed')),
  });
}

interface TableProps extends Pick<ToolbarProps, 'filter' | 'onFilter' | 'select'> {
  rows: readonly LibraryTitle[];
  shown: readonly LibraryTitle[];
  say: Say;
}

interface PageProps extends Pick<TableProps, 'select' | 'say'> {
  page: readonly LibraryTitle[];
  columns: RowColumns;
}

function LibraryPage({ page, columns, select, say }: Readonly<PageProps>) {
  const follow = useFollowSaid(say);
  return page.map((row) => (
    <Box key={titleKey(row)}>
      <Divider spacing={0} color="tint/4" />
      <LibraryRow
        row={row}
        columns={columns}
        selecting={select.selecting}
        selected={select.picked.has(titleKey(row))}
        saving={follow.isSaving(row)}
        onFollow={follow.set}
        onSelect={select.toggle}
      />
    </Box>
  ));
}

function LibraryTable({ rows, shown, filter, onFilter, select, say }: Readonly<TableProps>) {
  const columns = libraryColumns(useBreakpoint(), rows);
  const [at, setAt] = useState(1);
  const { page, pageCount } = pageOf(shown, at);
  return (
    <Box gap={16}>
      <Surface members radius="xl" border="border">
        <LibraryHead
          filter={filter}
          columns={columns}
          selecting={select.selecting}
          onChange={onFilter}
        />
        <LibraryPage page={page} columns={columns} select={select} say={say} />
      </Surface>
      <LibraryPager
        at={at}
        onAt={setAt}
        pageCount={pageCount}
        shown={page.length}
        total={shown.length}
      />
    </Box>
  );
}

function LibraryBody({
  loading,
  onAdd,
  ...table
}: Readonly<TableProps & { loading: boolean; onAdd: () => void }>) {
  if (loading) {
    return <TableSkeleton rows={8} />;
  }
  if (table.shown.length === 0) {
    return <LibraryEmpty none={table.rows.length === 0} onAdd={onAdd} />;
  }
  return <LibraryTable {...table} />;
}

interface SelectionProps {
  select: Selection;
  say: Say;
  reload: () => Promise<void>;
}

function SelectionActions({ select, say, reload }: Readonly<SelectionProps>) {
  const bulk = useLibraryBulk({
    chosen: select.chosen,
    say,
    onDone: () => {
      select.leave();
      return reload();
    },
  });
  return (
    <BulkBar
      count={select.chosen.length}
      matching={select.selectable.length}
      everything={select.everything}
      shows={select.chosen.some((row) => row.kind === 'show')}
      busy={bulk.busy}
      onFollow={bulk.follow}
      onUnfollow={bulk.unfollow}
      onSelectAll={select.all}
      onClear={select.clear}
    />
  );
}

/** Every title of the library, as the Titles tab of the library page. */
export function LibraryTitles(props: Readonly<ViewProps>) {
  const { notice, on, say } = useMonitoringNotice();
  const { data, reload } = useLibraryIndex();
  const { filter, setFilter } = useLibraryFilter(props);
  const [adding, setAdding] = useState(false);
  const rows = useMemo(() => data ?? [], [data]);
  const shown = useMemo(() => filterLibrary(rows, filter), [rows, filter]);
  const select = useSelection(shown);
  const edit = { filter, onFilter: setFilter, select, onAdd: () => setAdding(true) };
  return (
    <>
      <LibraryToolbar {...edit} />
      <LibraryBody {...edit} loading={data === null} rows={rows} shown={shown} say={say} />
      <SelectionActions select={select} say={say} reload={reload} />
      <MonitorTitlesDialog
        open={adding}
        monitored={followRefs(rows.filter((row) => row.monitored))}
        onClose={() => setAdding(false)}
        onDone={(message) => {
          say(message);
          void reload();
        }}
      />
      <MonitoringNotice notice={notice} on={on} lifted={select.chosen.length > 0} />
    </>
  );
}
