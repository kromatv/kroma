import { type GenreCount, SORT_MODES, type SortMode } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import {
  Box,
  classes,
  Row,
  SORT_ICON,
  type StyleScope,
  sharedStyle,
  styles,
  useBreakpoint,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { type ReactNode, type RefObject, useRef } from 'react';

import { GenreSelect } from '#web/features/catalog/browse/genre-select.component';
import { GenreStrip } from '#web/features/catalog/browse/genre-strip.component';
import { useStuck } from '#web/features/catalog/browse/use-stuck.hook';
import { PAGE_GUTTER } from '#web/shared/ui/page/page';
import { SortSelect } from '#web/shared/ui/select/sort-select.component';

const SORT_LABEL_KEY: Record<SortMode, MessageKey> = {
  added: 'browse.sort.added',
  release: 'browse.sort.release',
  title: 'browse.sort.title',
  rating: 'browse.sort.rating',
};

// Matches the mobile topbar's height, so the pinned bar docks under it below lg
// and flush with the window at lg, where that topbar is not rendered.
const DOCK_TOP = 'calc(max(0.625rem, env(safe-area-inset-top)) + 2.75rem)';

// `position: sticky` and `env()` have no React Native spelling, so the bar's own
// box stays CSS; everything it contains is the kit's.
const barStyleDefinition = styles({
  root: {
    position: 'sticky',
    zIndex: 30,
    mt: 24,
    mb: 24,
    pt: 10,
    pb: 10,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: 'transparent',
    transition: 'background-color .3s, border-color .3s, box-shadow .3s',
  },
  stuck: {
    borderBottomColor: 'white/6',
    bg: 'bg/85',
    backdropFilter: 'blur(24px)',
    WebkitBackdropFilter: 'blur(24px)',
  },
});

interface BarBox {
  gutter: number;
  reserve: number;
  top: number | string;
}

const barGeometry = ({ gutter, reserve, top }: BarBox, scope: StyleScope) =>
  sharedStyle(
    `bar:${gutter}:${reserve}:${top}`,
    {
      marginStart: -gutter,
      marginEnd: -gutter,
      paddingStart: gutter,
      paddingEnd: gutter + reserve,
      top,
    },
    scope,
  );

export interface BrowseBarProps {
  sort: SortMode;
  onSort: (mode: SortMode) => void;
  genres: GenreCount[];
  genre?: string;
  onGenre: (genre: string | undefined) => void;
  /** More filter selects. On a phone they share the Genres select's line,
   *  under the chips; wider, they sit before the sort. */
  filters?: ReactNode;
  /** The bar's root element, for callers that need its docked height (the
   *  letter-jump scroll offset). A wrapper div would break `position: sticky`. */
  innerRef?: RefObject<HTMLDivElement | null>;
  /** What the bar keeps clear at its end for the A to Z rail, in px. */
  reserve?: number;
}

/** The controls above a catalogue grid: a line of quick genre chips, a Genres
 * select carrying the full list, and a sort select, pinned as a glass toolbar
 * once the page scrolls. Purely presentational: the parent owns the state (URL
 * search params), so it stays shareable and survives a refresh. */
export function BrowseBar({
  sort,
  onSort,
  genres,
  genre,
  onGenre,
  filters,
  innerRef,
  reserve = 0,
}: Readonly<BrowseBarProps>) {
  const fallbackRef = useRef<HTMLDivElement>(null);
  const bar = innerRef ?? fallbackRef;
  const picks = { genres, genre, onGenre };
  const hasGenres = genres.length > 0;

  return (
    <div ref={bar} className={useBarLook(bar, reserve)}>
      <BarRows
        phone={useBreakpoint() === 'base'}
        strip={hasGenres ? <GenreStrip {...picks} /> : <Box flex />}
        genreSelect={hasGenres ? <GenreSelect {...picks} /> : null}
        filters={filters}
        sorter={
          <SortSelect
            modes={SORT_MODES}
            sort={sort}
            onSort={onSort}
            labels={SORT_LABEL_KEY}
            icons={SORT_ICON}
          />
        }
      />
    </div>
  );
}

function useBarLook(bar: RefObject<HTMLDivElement | null>, reserve: number): string | undefined {
  const scope = useStyleScope();
  useThemeVersion();
  const barStyle = useStyles(barStyleDefinition);
  const stuck = useStuck(bar);
  const step = useBreakpoint();
  const wide = step === 'lg' || step === 'tv';
  return classes(
    barStyle.root,
    stuck ? barStyle.stuck : null,
    barGeometry({ gutter: PAGE_GUTTER[step], reserve, top: wide ? 0 : DOCK_TOP }, scope),
  );
}

interface BarRowsProps {
  phone: boolean;
  strip: ReactNode;
  genreSelect: ReactNode;
  filters: ReactNode;
  sorter: ReactNode;
}

function BarRows({ phone, strip, genreSelect, filters, sorter }: Readonly<BarRowsProps>) {
  if (!phone) {
    return (
      <Row gap={12} wrap>
        {strip}
        <Row gap={12} wrap>
          {genreSelect}
          {filters}
          {sorter}
        </Row>
      </Row>
    );
  }
  return (
    <>
      <Row gap={12} align="center">
        {strip}
        {sorter}
      </Row>
      {genreSelect || filters ? (
        <Row gap={12} mt={10}>
          {genreSelect}
          {filters}
        </Row>
      ) : null}
    </>
  );
}
