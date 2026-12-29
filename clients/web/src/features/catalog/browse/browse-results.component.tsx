import { AlphabetRail } from '@kromatv/app';
import type { BandPage, LibraryId } from '@kromatv/client/media';
import type { Shelf } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, EmptyState } from '@kromatv/ui/kit';
import { type ReactElement, useRef } from 'react';
import { BrowseControls } from '#web/features/catalog/browse/browse-controls.component';
import { BROWSE_COPY } from '#web/features/catalog/browse/browse-copy';
import type { BrowseSearch, MoveSearch } from '#web/features/catalog/browse/browse-search';
import type { Browsable, BrowseView } from '#web/features/catalog/browse/browse-views';
import { useBrowseBands } from '#web/features/catalog/browse/use-browse-bands.hook';
import { useLetterJump } from '#web/features/catalog/browse/use-letter-jump.hook';
import { useVisibleLetters } from '#web/features/catalog/browse/use-visible-letters.hook';
import type { GridInsert } from '#web/features/catalog/use-grid-breaks.hook';

export interface BrowseResultsProps<T extends Browsable> {
  /** Whose sections the grid lays across it. */
  page: BandPage;
  items: readonly T[];
  /** The libraries the filter bar offers, and the one `items` are of. */
  shelves: readonly Shelf[];
  picked: LibraryId | undefined;
  search: BrowseSearch;
  onSearch: MoveSearch;
  renderGrid: (view: T[], inserts: (columns: number) => GridInsert[]) => ReactElement;
}

/** The bar that filters and sorts a catalogue, the grid of what it keeps, and
 * the A to Z beside a long one. */
export function BrowseResults<T extends Browsable>({
  view,
  page,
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
        <NothingToBrowse page={page} says="search.noResults" />
      ) : (
        <Box pe={reserve}>
          <div ref={grid}>{renderGrid(titles, bands)}</div>
        </Box>
      )}
      {reserve > 0 ? <AlphabetRail available={letters} range={range} onJump={jump} /> : null}
    </>
  );
}

/** A browse page's icon over the reason it lists nothing. */
export function NothingToBrowse({ page, says }: Readonly<{ page: BandPage; says: MessageKey }>) {
  const t = useT();
  return (
    <EmptyState.Root icon={BROWSE_COPY[page].icon}>
      <EmptyState.Title>{t(says)}</EmptyState.Title>
    </EmptyState.Root>
  );
}
