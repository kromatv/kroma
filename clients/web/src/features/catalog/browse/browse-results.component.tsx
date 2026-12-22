import { AlphabetRail } from '@kromatv/app';
import type { BandPage } from '@kromatv/client/media';
import type { Sortable, Spoken } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, type IconName, useBreakpoint } from '@kromatv/ui/kit';
import { type ReactElement, useRef } from 'react';
import { BrowseControls } from '#web/features/catalog/browse/browse-controls.component';
import type { BrowseSearch, MoveSearch } from '#web/features/catalog/browse/browse-search';
import { showsRail } from '#web/features/catalog/browse/rail-room';
import { useBrowseBands } from '#web/features/catalog/browse/use-browse-bands.hook';
import type { BrowseView } from '#web/features/catalog/browse/use-browse-view.hook';
import { useLetterJump } from '#web/features/catalog/browse/use-letter-jump.hook';
import { useVisibleLetters } from '#web/features/catalog/browse/use-visible-letters.hook';
import type { GridInsert } from '#web/features/catalog/use-grid-inserts.hook';

const RAIL_RESERVE = { base: 0, md: 48, lg: 32, tv: 24 } as const;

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
  ...controls
}: Readonly<BrowseResultsProps<T> & { view: BrowseView<T> }>) {
  const grid = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const { sort, titles, marks, letters } = view;
  const bands = useBrowseBands(page, titles, sort);
  const range = useVisibleLetters(marks, grid, bar);
  const jump = useLetterJump({ sort, marks, grid, bar, onSearch: controls.onSearch });
  const wide = useBreakpoint() !== 'base';
  const hasRail = showsRail({ wide, titles: titles.length, letters: letters.size });

  return (
    <>
      <BrowseControls innerRef={bar} {...controls} />
      {titles.length === 0 ? (
        <NoMatch icon={emptyIcon} />
      ) : (
        <Box pe={hasRail ? RAIL_RESERVE : undefined}>
          <div ref={grid}>{renderGrid(titles, bands)}</div>
        </Box>
      )}
      {hasRail ? <AlphabetRail available={letters} range={range} onJump={jump} /> : null}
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
