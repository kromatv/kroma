import type { BandPage } from '@kromatv/client/media';
import type { SortMode } from '@kromatv/core';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { placeBands } from '#web/features/catalog/browse/browse-bands';
import { HomeSectionView } from '#web/features/catalog/home/home-sections.component';
import { SpotlightInset } from '#web/features/catalog/home/spotlight-band.component';
import type { GridInsert } from '#web/features/catalog/use-grid-inserts.hook';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

/** Days since the epoch where the viewer is, so what a page picks turns at
 * their midnight rather than at the server's. */
export function viewerDay(now = Date.now()): number {
  return Math.floor((now - new Date(now).getTimezoneOffset() * MINUTE_MS) / DAY_MS);
}

/** The read of the sections `page` lays across its grid in `sort` order today. */
export function bandsQuery(runtime: WebRuntime, page: BandPage, sort: SortMode) {
  return runtime.queries.userQueries.bands(page, { sort, day: viewerDay() });
}

/** What the grid of `page` lays across it for the columns it has: the sections
 * the server picked, each kept to the titles of `view` and placed among them. */
export function useBrowseBands(
  page: BandPage,
  view: readonly { id: string }[],
  sort: SortMode,
): (columns: number) => GridInsert[] {
  const { data: sections } = useQuery(bandsQuery(useWebRuntime(), page, sort));
  const order = useMemo(() => view.map(({ id }) => id), [view]);
  return useCallback(
    (columns: number) =>
      placeBands({ sections: sections ?? [], order, columns, sort }).map(({ row, section }) => ({
        key: section.id,
        row,
        node: (
          <SpotlightInset>
            <HomeSectionView section={section} />
          </SpotlightInset>
        ),
      })),
    [sections, order, sort],
  );
}
