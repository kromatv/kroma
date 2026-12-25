// Sort and genre-filter helpers for the catalogue screens, working over the wire
// types already held in memory so browsing needs no extra request.

import type { Metadata } from '@kromatv/client/media';

import { genreEntries, genreSlug, genreSlugs } from './genre';

/** The minimal shape every browse helper reads; `MediaItem`, `Show` and the web
 * view-models all satisfy it. */
export interface Sortable {
  title: string;
  year: number | null;
  addedAt: string;
  metadata?:
    | (Pick<Metadata, 'rating' | 'releaseDate' | 'genres' | 'sortTitle'> & {
        backdropUrl?: string | null;
      })
    | null;
}

/** The name a title sorts and files under: its sort title, else the one shown. */
export function sortName(item: Sortable): string {
  return item.metadata?.sortTitle || item.title;
}

export type SortMode = 'added' | 'release' | 'title' | 'rating';

/** In picker order. */
export const SORT_MODES: readonly SortMode[] = ['added', 'release', 'title', 'rating'];

export function isSortMode(v: unknown): v is SortMode {
  return typeof v === 'string' && (SORT_MODES as readonly string[]).includes(v);
}

function cmp(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function releaseValue(item: Sortable): number | null {
  const released = Date.parse(item.metadata?.releaseDate ?? '');
  if (!Number.isNaN(released)) {
    return released;
  }
  return item.year == null ? null : Date.UTC(item.year, 0, 1);
}

function highestFirst(a: number | null | undefined, b: number | null | undefined): number {
  if (a == null && b == null) {
    return 0;
  }
  if (a == null) {
    return 1;
  }
  return b == null ? -1 : b - a;
}

type Compare = (a: Sortable, b: Sortable) => number;

// Every comparator falls through to a deterministic tiebreak: legacy webOS
// (Chromium 53) predates guaranteed stable sort. Missing values sort last.
const comparators = (byTitle: Compare): Record<SortMode, Compare> => ({
  added: (a, b) => cmp(b.addedAt, a.addedAt) || byTitle(a, b),
  release: (a, b) => highestFirst(releaseValue(a), releaseValue(b)) || byTitle(a, b),
  title: (a, b) => byTitle(a, b) || cmp(b.addedAt, a.addedAt),
  rating: (a, b) =>
    highestFirst(a.metadata?.rating, b.metadata?.rating) ||
    highestFirst(a.year ?? 0, b.year ?? 0) ||
    byTitle(a, b),
});

/** Compares two titles in the order of `mode`. Made once for a sort and not for
 *  each pair: it holds the collator their names are compared with. */
export function compareTitles(mode: SortMode): Compare {
  const names = new Intl.Collator();
  return comparators((a, b) => names.compare(sortName(a), sortName(b)))[mode];
}

/** Returns a new array; never mutates the input. */
export function sortTitles<T extends Sortable>(items: readonly T[], mode: SortMode): T[] {
  return [...items].sort(compareTitles(mode));
}

export interface GenreCount {
  slug: string;
  name: string;
  count: number;
}

/** One row per genre, not per spelling: a library holding both `Family` and
 * `Familial` counts them once. `name` is the first spelling seen, which only a
 * genre with no copy of its own ever shows. Most common first, ties broken
 * alphabetically. */
export function collectGenres(items: readonly Sortable[]): GenreCount[] {
  const counts = new Map<string, GenreCount>();
  for (const it of items) {
    for (const { slug, name } of genreEntries(it.metadata)) {
      const seen = counts.get(slug);
      if (seen) {
        seen.count += 1;
      } else {
        counts.set(slug, { slug, name: name.trim() || slug, count: 1 });
      }
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug));
}

/** Matches a display name in either language or a URL slug against the item's
 * own spellings, so `/genre/family` finds a title stored as `Familial`. */
export function hasGenre(item: Sortable, genre: string): boolean {
  const want = genreSlug(genre);
  if (!want) {
    return false;
  }
  return genreSlugs(item.metadata).includes(want);
}

/** Every fast-scroll bucket, in rail order: digits and symbols first, matching
 * where `localeCompare` files them. */
export const TITLE_LETTERS: readonly string[] = ['#', ...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ')];

// The combining-marks range, not `\p{M}`: this module ships to the legacy
// webOS tier, whose engine cannot parse unicode property escapes.
const unmarked = (ch: string): string =>
  ch <= '~' ? ch : ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const foldChar = (ch: string): string => unmarked(ch).toUpperCase();

/** The fast-scroll bucket a title files under: its first letter or digit,
 * uppercased with diacritics folded ('É' → 'E'). Digit-led and symbol-only
 * titles bucket under '#', mirroring how `localeCompare` orders them. */
export function titleLetter(title: string): string {
  for (const ch of title) {
    const c = foldChar(ch).charAt(0);
    if (c >= 'A' && c <= 'Z') {
      return c;
    }
    if (c >= '0' && c <= '9') {
      return '#';
    }
  }
  return '#';
}

export interface LetterMark {
  letter: string;
  index: number;
}

/** The first index of each bucket present in a title-sorted list, in list
 * order, so a fast-scroll rail can jump straight to `items[mark.index]`. */
export function letterMarks(items: readonly Sortable[]): LetterMark[] {
  const marks: LetterMark[] = [];
  const seen = new Set<string>();
  items.forEach((item, index) => {
    const letter = titleLetter(sortName(item));
    if (seen.has(letter)) {
      return;
    }
    seen.add(letter);
    marks.push({ letter, index });
  });
  return marks;
}
