import { type GenreCount, genreLabel, genreOfSegment, genreSegment } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Chip,
  classes,
  genreIcon,
  ringRoomBlock,
  ringRoomInline,
  type StyleScope,
  sharedStyle,
  styles,
  useLineGradient,
  useStyleScope,
  useStyles,
} from '@kromatv/ui/kit';
import { type RefObject, useEffect, useRef } from 'react';

import { fadeMask, useEdgeFades } from '#web/features/catalog/browse/use-edge-fades.hook';

const STRIP_MIN = 440;

// `scrollbar-width` only; the legacy `::-webkit-scrollbar` rule it used to pair
// with needs a stylesheet, which an inline style has no way to reach.
const stripStyleDefinition = styles({
  root: {
    display: 'flex',
    minW: { base: 0, lg: STRIP_MIN },
    grow: 1,
    shrink: 1,
    basis: { base: 0, md: '100%', lg: 0 },
    gap: 8,
    overflowX: 'auto',
    // A scrolling box cannot let a focus ring out: `overflow-x: auto` forces the
    // cross axis away from `visible`, and `clip` is coerced to `hidden` there.
    ...ringRoomBlock(),
    ...ringRoomInline(),
    marginEnd: 0,
    scrollbarWidth: 'none',
  },
});

// Roomier than the kit's sm chip: these are the page's primary filter, not a
// tag row.
const chipStyleDefinition = styles({ chip: { py: 8, px: 18 } });

const fadeOf = (mask: string | undefined, scope: StyleScope) =>
  mask ? sharedStyle(`strip:${mask}`, { maskImage: mask, WebkitMaskImage: mask }, scope) : null;

// Inline chips carry only the head of the genre list; the complete list with
// counts lives in the Genres select, so the strip stays scannable.
const INLINE_GENRES = 10;

export interface GenreStripProps {
  genres: GenreCount[];
  genre?: string;
  onGenre: (genre: string | undefined) => void;
}

/** The quick genre chips of a catalogue page: All, the head of the genre list
 * and the picked genre wherever it sits in it. Scrolls sideways, fades the
 * edges that hide more, and keeps the picked chip in sight. */
export function GenreStrip({ genres, genre, onGenre }: Readonly<GenreStripProps>) {
  const s = useStyles(chipStyleDefinition);
  const t = useT();
  const { strip, update, className } = useFadingStrip();
  const active = genre ? genreOfSegment(genre) : undefined;
  useKeepInSight(strip, active ? genreLabel(t, active) : undefined);

  return (
    <div ref={strip} onScroll={update} className={className}>
      <Chip
        active={!genre}
        variant="subtle"
        label={t('browse.allGenres')}
        style={s.chip}
        onPress={() => onGenre(undefined)}
      />
      {inlineGenres(genres, active).map((g) => (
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
  );
}

function useFadingStrip() {
  const scope = useStyleScope();
  const stripStyle = useStyles(stripStyleDefinition);
  const strip = useRef<HTMLDivElement>(null);
  const { fades, update } = useEdgeFades(strip);
  const mask = useLineGradient(fadeMask(fades));
  return { strip, update, className: classes(stripStyle.root, fadeOf(mask, scope)) };
}

function inlineGenres(genres: GenreCount[], active: string | undefined): GenreCount[] {
  const head = genres.slice(0, INLINE_GENRES);
  if (active === undefined || head.some((g) => g.slug === active)) {
    return head;
  }
  const picked = genres.find((g) => g.slug === active);
  return picked ? [...head, picked] : head;
}

function useKeepInSight(strip: RefObject<HTMLDivElement | null>, label: string | undefined) {
  useEffect(() => {
    const el = strip.current;
    if (!el) {
      return;
    }
    const index = label ? [...el.children].findIndex((c) => c.textContent === label) : 0;
    const chip = el.children[Math.max(index, 0)];
    if (chip instanceof HTMLElement) {
      chip.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    }
  }, [strip, label]);
}
