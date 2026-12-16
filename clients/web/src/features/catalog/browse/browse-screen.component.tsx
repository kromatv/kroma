import {
  collectGenres,
  collectLanguages,
  genreLabel,
  genreOfSegment,
  type LetterMark,
  letterMarks,
  type Sortable,
  type Spoken,
  sortTitles,
  titleLetter,
} from '@kromatv/core';
import type { BandPage } from '@kromatv/client/media';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, type IconName } from '@kromatv/ui/kit';
import {
  type ReactElement,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlphabetRail,
  type LetterRange,
} from '#web/features/catalog/browse/alphabet-rail.component';
import { BrowseBar } from '#web/features/catalog/browse/browse-bar.component';
import { filterTitles } from '#web/features/catalog/browse/browse-filter';
import { BrowseHero } from '#web/features/catalog/browse/browse-hero.component';
import { type BrowseSearch, browseSort } from '#web/features/catalog/browse/browse-search';
import { LanguageSelect } from '#web/features/catalog/browse/language-select.component';
import { useBrowseBands } from '#web/features/catalog/browse/use-browse-bands.hook';
import type { GridInsert } from '#web/features/catalog/use-grid-inserts.hook';
import { gridGeometry } from '#web/features/catalog/virtual-tile-grid.component';
import { rowBounds } from '#web/shared/lib/layout/tile-layout';
import { PageFrame } from '#web/shared/ui';

// Below this the whole grid fits a couple of screens and the rail is noise.
const RAIL_MIN_ITEMS = 24;

// The rail's footprint plus breathing room on the right, whatever the fluid
// gutter currently is. Nothing to reserve where the rail does not render.
const RAIL_RESERVE = { base: 0, md: 48, lg: 32, tv: 24 } as const;

// Docked bar bottom edge + breathing room = where a jumped-to row should land.
const jumpOffset = (bar: RefObject<HTMLDivElement | null>): number => {
  const el = bar.current;
  if (!el) {
    return 72;
  }
  const top = Number.parseFloat(getComputedStyle(el).top) || 0;
  return top + el.getBoundingClientRect().height + 8;
};

/** The stretch of buckets whose grid sections intersect the viewport (a tall
 * screen shows several letters at once), so the rail's capsule can cover
 * exactly what is on screen. */
function useVisibleLetters(
  enabled: boolean,
  marks: readonly LetterMark[],
  gridWrap: RefObject<HTMLDivElement | null>,
  bar: RefObject<HTMLDivElement | null>,
): LetterRange | undefined {
  const [range, setRange] = useState<LetterRange | undefined>();
  useEffect(() => {
    if (!enabled || marks.length === 0) {
      return undefined;
    }
    let raf = 0;
    const measure = () => {
      raf = 0;
      const geometry = gridGeometry(gridWrap.current);
      if (!geometry) {
        return;
      }
      const line = jumpOffset(bar) + 4;
      const viewBottom = window.innerHeight;
      const visible: string[] = [];
      marks.forEach((mark, i) => {
        const next = marks[i + 1];
        // The section ends at the BOTTOM of its last row: a bucket sharing its
        // final row with the next one still owns that row.
        const sectionBottom =
          next === undefined ? geometry.bottom : rowBounds(geometry, next.index - 1).bottom;
        const sectionTop = rowBounds(geometry, mark.index).top;
        if (sectionTop < viewBottom && sectionBottom > line) {
          visible.push(mark.letter);
        }
      });
      const first = visible[0];
      const last = visible.at(-1);
      setRange((prev) => {
        if (first === undefined || last === undefined) {
          return undefined;
        }
        return prev?.first === first && prev?.last === last ? prev : { first, last };
      });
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
  }, [enabled, marks, gridWrap, bar]);
  return enabled && marks.length > 0 ? range : undefined;
}

type Browsable = Sortable & Spoken & { id: string; backdrop: string | null };

export interface BrowseScreenProps<T extends Browsable> {
  /** Whose sections the grid lays across it. */
  page: BandPage;
  heading: string;
  items: readonly T[];
  /** Plural count line under the heading ('browse.count.movies' or '.series'). */
  countKey: MessageKey;
  emptyIcon: IconName;
  emptyTitle: string;
  search: BrowseSearch;
  /** Moves the url's search to `next` over what it holds. `resetScroll: false`
   *  marks a rail jump: the screen lands on the letter itself, so the router
   *  must not scroll back to the top. */
  onSearch: (next: BrowseSearch, opts?: { resetScroll?: boolean }) => void;
  renderGrid: (view: T[], inserts: (columns: number) => GridInsert[]) => ReactElement;
}

/** A whole catalogue browse page: the artwork hero, the pinned filter bar,
 * the grid, and the A-Z fast-scroll rail. Films and Series render the same
 * screen over a different view model; sort/genre live in the caller's URL
 * search. */
export function BrowseScreen<T extends Browsable>({
  page,
  heading,
  items,
  countKey,
  emptyIcon,
  emptyTitle,
  search,
  onSearch,
  renderGrid,
}: Readonly<BrowseScreenProps<T>>) {
  const t = useT();
  const sort = browseSort(search);
  const { genre, audio, subtitles } = search;
  const gridWrap = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const pending = useRef<string | null>(null);

  const genres = useMemo(() => collectGenres(items), [items]);
  const heard = useMemo(() => collectLanguages(items, 'audio'), [items]);
  const read = useMemo(() => collectLanguages(items, 'subtitles'), [items]);
  const filtered = useMemo(
    () => filterTitles(items, { genre, audio, subtitles }),
    [items, genre, audio, subtitles],
  );
  const view = useMemo(() => sortTitles(filtered, sort), [filtered, sort]);
  const marks = useMemo(() => (sort === 'title' ? letterMarks(view) : []), [view, sort]);
  const letters = useMemo(() => new Set(filtered.map((f) => titleLetter(f.title))), [filtered]);
  const bands = useBrowseBands(page, view, sort);

  // The hero's artwork rotates through the current view's best-rated titles,
  // so picking a genre visibly repaints the page and a long stay keeps it alive.
  const featuredPool = useMemo(
    () =>
      filtered
        .filter((item) => item.backdrop)
        .sort((a, b) => (b.metadata?.rating ?? -1) - (a.metadata?.rating ?? -1))
        .slice(0, 6),
    [filtered],
  );
  const [slide, setSlide] = useState(0);
  const [slidePool, setSlidePool] = useState(featuredPool);
  if (slidePool !== featuredPool) {
    setSlidePool(featuredPool);
    setSlide(0);
  }
  useEffect(() => {
    if (featuredPool.length < 2) {
      return undefined;
    }
    const timer = setInterval(() => setSlide((s) => s + 1), 8000);
    return () => clearInterval(timer);
  }, [featuredPool]);
  const featured = featuredPool[slide % Math.max(featuredPool.length, 1)];

  const scrollToLetter = useCallback(
    (letter: string) => {
      const mark = marks.find((m) => m.letter === letter);
      const geometry = gridGeometry(gridWrap.current);
      if (mark === undefined || !geometry) {
        return;
      }
      const top = rowBounds(geometry, mark.index).top + window.scrollY - jumpOffset(bar);
      window.scrollTo({ top: Math.max(top, 0) });
    },
    [marks],
  );

  // A jump from another sort first flips to title order, then lands once the
  // re-sorted grid is in the DOM.
  const jump = useCallback(
    (letter: string) => {
      if (sort === 'title') {
        scrollToLetter(letter);
      } else {
        pending.current = letter;
        onSearch({ sort: 'title' }, { resetScroll: false });
      }
    },
    [sort, scrollToLetter, onSearch],
  );

  useLayoutEffect(() => {
    if (pending.current === null || sort !== 'title') {
      return;
    }
    scrollToLetter(pending.current);
    pending.current = null;
  }, [sort, scrollToLetter]);

  const visibleLetters = useVisibleLetters(sort === 'title', marks, gridWrap, bar);
  const showRail = filtered.length >= RAIL_MIN_ITEMS && letters.size > 1;

  return (
    <PageFrame>
      <BrowseHero
        heading={heading}
        eyebrow={genre ? genreLabel(t, genreOfSegment(genre)) : t('browse.library')}
        countText={items.length > 0 ? t(countKey, { count: view.length }) : undefined}
        backdrop={featured?.backdrop}
        creditTitle={featured?.title}
      />
      {items.length === 0 ? (
        <EmptyState.Root icon={emptyIcon}>
          <EmptyState.Title>{emptyTitle}</EmptyState.Title>
        </EmptyState.Root>
      ) : (
        <>
          <BrowseBar
            innerRef={bar}
            sort={sort}
            onSort={(mode) => onSearch({ sort: mode })}
            genres={genres}
            genre={genre}
            onGenre={(segment) => onSearch({ genre: segment })}
            filters={
              heard.length + read.length > 0 ? (
                <>
                  <LanguageSelect
                    stream="audio"
                    languages={heard}
                    value={audio}
                    onValueChange={(code) => onSearch({ audio: code })}
                  />
                  <LanguageSelect
                    stream="subtitles"
                    languages={read}
                    value={subtitles}
                    onValueChange={(code) => onSearch({ subtitles: code })}
                  />
                </>
              ) : undefined
            }
          />
          {view.length === 0 ? (
            <EmptyState.Root icon={emptyIcon}>
              <EmptyState.Title>{t('search.noResults')}</EmptyState.Title>
            </EmptyState.Root>
          ) : (
            <Box pe={showRail ? RAIL_RESERVE : undefined}>
              <div ref={gridWrap}>{renderGrid(view, bands)}</div>
            </Box>
          )}
          {showRail ? (
            <AlphabetRail available={letters} range={visibleLetters} onJump={jump} />
          ) : null}
        </>
      )}
    </PageFrame>
  );
}
