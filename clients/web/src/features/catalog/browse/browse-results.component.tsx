import { AlphabetRail } from '@kromatv/app';
import type { BandPage } from '@kromatv/client/media';
import type { Sortable, Spoken } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, type IconName } from '@kromatv/ui/kit';
import { type ReactElement, useRef } from 'react';
import { BrowseControls } from '#web/features/catalog/browse/browse-controls.component';
import type { BrowseSearch, MoveSearch } from '#web/features/catalog/browse/browse-search';
import { useBrowseBands } from '#web/features/catalog/browse/use-browse-bands.hook';
import type { BrowseView } from '#web/features/catalog/browse/use-browse-view.hook';
import { useLetterJump } from '#web/features/catalog/browse/use-letter-jump.hook';
import { useVisibleLetters } from '#web/features/catalog/browse/use-visible-letters.hook';
import type { GridInsert } from '#web/features/catalog/use-grid-inserts.hook';

/** A title a browse page lists. */
export type Browsable = Sortable & Spoken & { id: string; backdrop: string | null };

export interface BrowseResultsProps<T extends Browsable> {
  /** Whose sections the grid lays across it. */
  page: BandPage;
  items: readonly T[];
  emptyIcon: IconName;
  search: BrowseSearch;
  onSearch: MoveSearch;
  renderGrid: (view: T[], inserts: (columns: number) => GridInsert[]) => ReactElement;
}

/** The bar that filters and sorts a catalogue, the grid of what it keeps, and
 * the A to Z beside a long one. */
export function BrowseResults<T extends Browsable>({
  view,
  page,
  emptyIcon,
  renderGrid,
  reserve,
  ...controls
}: Readonly<BrowseResultsProps<T> & { view: BrowseView<T>; reserve: number }>) {
  const grid = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const { sort, titles, marks, letters } = view;
  const bands = useBrowseBands(page, titles, sort);
  const range = useVisibleLetters(marks, grid, bar);
  const jump = useLetterJump({ sort, marks, grid, bar, onSearch: controls.onSearch });

  return (
    <>
      <BrowseControls innerRef={bar} reserve={reserve} {...controls} />
      {titles.length === 0 ? (
        <NoMatch icon={emptyIcon} />
      ) : (
        <Box pe={reserve}>
          <div ref={grid}>{renderGrid(titles, bands)}</div>
        </Box>
      )}
      {reserve > 0 ? <AlphabetRail available={letters} range={range} onJump={jump} /> : null}
    </>
  );
}

function NoMatch({ icon }: Readonly<{ icon: IconName }>) {
  const t = useT();
  return (
    <EmptyState.Root icon={icon}>
      <EmptyState.Title>{t('search.noResults')}</EmptyState.Title>
    </EmptyState.Root>
  );
}
