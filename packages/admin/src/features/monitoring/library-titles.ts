import type { LibraryTitle, MonitorPreset, TitleRef } from '@kromatv/client/monitoring';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import type { useBreakpoint } from '@kromatv/ui/kit';
import { useMemo, useState } from 'react';
import type { LibraryFilter, LibraryState } from '#admin/shared/monitoring/monitoring-index-model';
import type { RowColumns } from '#admin/features/monitoring/monitoring-title-row.component';

const PER_PAGE = 50;

const FRESH: Omit<LibraryFilter, 'state'> = {
  kind: 'all',
  needle: '',
  sort: 'title',
  descending: false,
};

type BreakpointName = ReturnType<typeof useBreakpoint>;

const WIDE: ReadonlySet<BreakpointName> = new Set(['lg', 'tv']);

/** The view the shell keeps, and the change it is told of. */
export interface ViewProps {
  view: LibraryState;
  onView: (view: LibraryState) => void;
}

/** The index's filter: its view comes from the shell, the rest is the page's. */
export function useLibraryFilter({ view, onView }: ViewProps) {
  const [rest, setRest] = useState(FRESH);
  const filter = useMemo<LibraryFilter>(() => ({ ...rest, state: view }), [rest, view]);
  const setFilter = ({ state, ...next }: LibraryFilter) => {
    if (state !== view) {
      onView(state);
    }
    setRest(next);
  };
  return { filter, setFilter };
}

/** Which of the row's columns a screen of `breakpoint` has room for. */
export function libraryColumns(
  breakpoint: BreakpointName,
  rows: readonly LibraryTitle[],
): RowColumns {
  const wide = WIDE.has(breakpoint);
  return {
    counts: breakpoint !== 'base',
    extras: wide,
    airing: wide && rows.some((row) => row.nextAirDate !== null),
    search: breakpoint !== 'base',
  };
}

/** The rows of page `at` (from 1), held within the pages there are. */
export function pageOf<T>(rows: readonly T[], at: number) {
  const pageCount = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const shown = Math.min(at, pageCount);
  return { pageCount, page: rows.slice((shown - 1) * PER_PAGE, shown * PER_PAGE) };
}

/** The followable titles among `rows`, as the references the server takes. */
export function followRefs(rows: readonly LibraryTitle[]): TitleRef[] {
  return rows.flatMap((row) =>
    row.tmdbId === null ? [] : [{ kind: row.kind, tmdbId: row.tmdbId }],
  );
}

interface BulkAsk {
  chosen: readonly LibraryTitle[];
  say: (text: string) => void;
  onDone: () => Promise<unknown>;
}

/** Following and unfollowing every picked title at once. */
export function useLibraryBulk({ chosen, say, onDone }: BulkAsk) {
  const t = useT();
  const { client } = useAdminHost();
  const [busy, setBusy] = useState(false);
  const bulk = (run: () => Promise<unknown>, said: string) => {
    setBusy(true);
    void run()
      .then(() => {
        say(said);
        return onDone();
      })
      .catch(() => say(t('monitoring.actionFailed')))
      .finally(() => setBusy(false));
  };
  const follow = (preset: MonitorPreset | undefined) =>
    bulk(
      () => client.monitoring.bulk(followRefs(chosen), preset ? { preset } : {}),
      t('monitoring.bulkDone', { count: chosen.length }),
    );
  const unfollow = () =>
    bulk(
      () =>
        Promise.all(
          followRefs(chosen).map((ref) => client.monitoring.unmonitor(ref.kind, ref.tmdbId)),
        ),
      t('monitoring.bulkUndone', { count: chosen.length }),
    );
  return { busy, follow, unfollow };
}
