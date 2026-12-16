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
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';

import { GenreSelect } from '#web/features/catalog/browse/genre-select.component';
import { GenreStrip } from '#web/features/catalog/browse/genre-strip.component';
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

const barGeometry = (gutter: number, top: number | string, scope: StyleScope) =>
  sharedStyle(
    `bar:${gutter}:${top}`,
    {
      marginStart: -gutter,
      marginEnd: -gutter,
      paddingStart: gutter,
      paddingEnd: gutter,
      top,
    },
    scope,
  );

/** True once a `position: sticky` element has docked at its `top` offset. */
function useStuck(bar: RefObject<HTMLDivElement | null>): boolean {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const el = bar.current;
      if (!el) {
        return;
      }
      const top = Number.parseFloat(getComputedStyle(el).top) || 0;
      setStuck(el.getBoundingClientRect().top <= top + 1);
    };
    const onScroll = () => {
      if (raf === 0) {
        raf = requestAnimationFrame(measure);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    measure();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf !== 0) {
        cancelAnimationFrame(raf);
      }
    };
  }, [bar]);
  return stuck;
}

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
}

/** The controls above a catalogue grid: a line of quick genre chips, a Genres
 * select carrying the full list, and a sort select, pinned as a glass toolbar
 * once the page scrolls. Purely presentational the parent owns the state (URL
 * search params), so it stays shareable and survives a refresh. */
export function BrowseBar({
  sort,
  onSort,
  genres,
  genre,
  onGenre,
  filters,
  innerRef,
}: Readonly<BrowseBarProps>) {
  const scope = useStyleScope();
  useThemeVersion();

  const barStyle = useStyles(barStyleDefinition);
  const fallbackRef = useRef<HTMLDivElement>(null);
  const bar = innerRef ?? fallbackRef;
  const stuck = useStuck(bar);
  const step = useBreakpoint();
  const wide = step === 'lg' || step === 'tv';
  const picks = { genres, genre, onGenre };

  return (
    <div
      ref={bar}
      className={classes(
        barStyle.root,
        stuck ? barStyle.stuck : null,
        barGeometry(PAGE_GUTTER[step], wide ? 0 : DOCK_TOP, scope),
      )}
    >
      <BarRows
        phone={step === 'base'}
        strip={genres.length > 0 ? <GenreStrip {...picks} /> : <Box flex />}
        genreSelect={genres.length > 0 ? <GenreSelect {...picks} /> : null}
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
