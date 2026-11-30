import {
  type GenreCount,
  genreLabel,
  genreOfSegment,
  genreSegment,
  SORT_MODES,
  type SortMode,
} from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Box,
  Chip,
  classes,
  genreIcon,
  If,
  Row,
  ringRoomBlock,
  ringRoomInline,
  Select,
  SORT_ICON,
  type StyleScope,
  sharedStyle,
  styles,
  useBreakpoint,
  useLineGradient,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';

import { PAGE_GUTTER } from '#web/shared/ui/page';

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

// `scrollbar-width` only; the legacy `::-webkit-scrollbar` rule it used to pair
// with needs a stylesheet, which an inline style has no way to reach.
const stripStyleDefinition = styles({
  root: {
    display: 'flex',
    minWidth: 0,
    grow: 1,
    shrink: 1,
    basis: { base: '100%', lg: 0 },
    gap: 8,
    overflowX: 'auto',
    // A scrolling box cannot let a focus ring out: `overflow-x: auto` forces the
    // cross axis away from `visible`, and `clip` is coerced to `hidden` there.
    ...ringRoomBlock(),
    ...ringRoomInline(),
    scrollbarWidth: 'none',
  },
});

const fadeOf = (mask: string | undefined, scope: StyleScope) =>
  mask ? sharedStyle(`strip:${mask}`, { maskImage: mask, WebkitMaskImage: mask }, scope) : null;

// The "no genre picked" sentinel: Select treats '' as nothing-picked.
const ALL_GENRES = '*';

// Roomier than the kit's sm chip: these are the page's primary filter, not a
// tag row.
const sDefinition = styles({
  chip: { py: 8, px: 18 },
  genre: { shrink: 0, minW: 150 },
  sort: { shrink: 0, minW: 196 },
});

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

interface EdgeFades {
  start: boolean;
  end: boolean;
}

/** Which edges of a horizontal scroller are clipping content, so the strip can
 * fade exactly the sides that hide more chips. */
function useEdgeFades(strip: RefObject<HTMLDivElement | null>, deps: readonly unknown[]) {
  const [fades, setFades] = useState<EdgeFades>({ start: false, end: false });
  const update = () => {
    const el = strip.current;
    if (!el) {
      return;
    }
    const travelled = Math.abs(el.scrollLeft);
    const start = travelled > 2;
    const end = travelled < el.scrollWidth - el.clientWidth - 2;
    setFades((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  };
  useEffect(() => {
    const frame = requestAnimationFrame(update);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', update);
    };
  }, [update, ...deps]);
  return { fades, update };
}

function fadeMask({ start, end }: EdgeFades): string | undefined {
  if (!(start || end)) {
    return undefined;
  }
  const from = start ? 'transparent, #000 32px' : '#000';
  const to = end ? '#000 calc(100% - 32px), transparent' : '#000';
  return `linear-gradient(90deg, ${from}, ${to})`;
}

export interface BrowseBarProps {
  sort: SortMode;
  onSort: (mode: SortMode) => void;
  genres: GenreCount[];
  genre?: string;
  onGenre: (genre: string | undefined) => void;
  /** More filter selects: beside the sort on a wide screen, on a line of their
   *  own below it otherwise. */
  filters?: ReactNode;
  /** The bar's root element, for callers that need its docked height (the
   *  letter-jump scroll offset). A wrapper div would break `position: sticky`. */
  innerRef?: RefObject<HTMLDivElement | null>;
}

// Inline chips carry only the head of the genre list; the complete list with
// counts lives in the Genres select, so the strip stays scannable.
const INLINE_GENRES = 10;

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
  const stripStyle = useStyles(stripStyleDefinition);
  const s = useStyles(sDefinition);

  const t = useT();
  const fallbackRef = useRef<HTMLDivElement>(null);
  const bar = innerRef ?? fallbackRef;
  const strip = useRef<HTMLDivElement>(null);
  const stuck = useStuck(bar);
  const step = useBreakpoint();
  const wide = step === 'lg' || step === 'tv';
  const gutter = PAGE_GUTTER[step];
  const active = genre ? genreOfSegment(genre) : undefined;
  const inline = genres.slice(0, INLINE_GENRES);
  if (active && !inline.some((g) => g.slug === active)) {
    const extra = genres.find((g) => g.slug === active);
    if (extra) {
      inline.push(extra);
    }
  }
  const activeLabel = active ? genreLabel(t, active) : undefined;
  const { fades, update } = useEdgeFades(strip, [inline.length]);
  const mask = useLineGradient(fadeMask(fades));

  // Keep the picked chip in sight: a deep pick from a long strip would
  // otherwise sit scrolled out of view after a reload or a back-navigation.
  useEffect(() => {
    const el = strip.current;
    if (!el) {
      return;
    }
    const index = activeLabel
      ? [...el.children].findIndex((c) => c.textContent === activeLabel)
      : 0;
    const chip = el.children[Math.max(index, 0)];
    if (chip instanceof HTMLElement) {
      chip.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    }
  }, [activeLabel]);

  return (
    <div
      ref={bar}
      className={classes(
        barStyle.root,
        stuck ? barStyle.stuck : null,
        barGeometry(gutter, wide ? 0 : DOCK_TOP, scope),
      )}
    >
      <Row gap={12} wrap>
        {genres.length > 0 ? (
          <div
            ref={strip}
            onScroll={update}
            className={classes(stripStyle.root, fadeOf(mask, scope))}
          >
            <Chip
              active={!genre}
              variant="subtle"
              label={t('browse.allGenres')}
              style={s.chip}
              onPress={() => onGenre(undefined)}
            />
            {inline.map((g) => (
              <Chip
                key={g.slug}
                active={g.slug === active}
                variant="subtle"
                icon={genreIcon(g.slug)}
                label={genreLabel(t, g.name)}
                style={s.chip}
                onPress={() => onGenre(g.slug === active ? undefined : genreSegment(g.slug))}
              />
            ))}
          </div>
        ) : (
          <Box flex />
        )}
        {genres.length > 0 ? (
          <Select.Root
            label={t('browse.genres')}
            placeholder={t('browse.genres')}
            value={active ? genreSegment(active) : ALL_GENRES}
            onValueChange={(v) => onGenre(v === ALL_GENRES ? undefined : v)}
          >
            <Select.Trigger size="sm" style={s.genre} />
            <Select.Item value={ALL_GENRES} label={t('browse.allGenres')} />
            {genres.map((g) => (
              <Select.Item
                key={g.slug}
                value={genreSegment(g.slug)}
                label={genreLabel(t, g.name)}
                icon={genreIcon(g.slug)}
                note={String(g.count)}
              />
            ))}
          </Select.Root>
        ) : null}
        <If condition={wide}>{filters}</If>
        <Select.Root
          label={t('browse.sortBy')}
          value={sort}
          onValueChange={(v) => onSort(v as SortMode)}
        >
          <Select.Trigger size="sm" style={s.sort} />
          {SORT_MODES.map((mode) => (
            <Select.Item
              key={mode}
              value={mode}
              label={t(SORT_LABEL_KEY[mode])}
              icon={SORT_ICON[mode]}
            />
          ))}
        </Select.Root>
      </Row>
      <If condition={!wide}>
        <FilterRow filters={filters} />
      </If>
    </div>
  );
}

function FilterRow({ filters }: Readonly<{ filters: ReactNode }>) {
  return filters ? (
    <Row gap={12} mt={10}>
      {filters}
    </Row>
  ) : null;
}
