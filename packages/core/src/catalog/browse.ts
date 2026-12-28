import type { Metadata } from '@kromatv/client/media';

import { eachGenre, genreSlug, genreSlugs } from './genre';
import { genreRowOfSlug } from './genre-glyph';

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

/** Where a title stands in an order: the highest first. */
type Rank = (item: Sortable) => number;

const LAST = Number.NEGATIVE_INFINITY;

function timeOf(date: string | null | undefined): number | null {
  const time = Date.parse(date ?? '');
  return Number.isNaN(time) ? null : time;
}

function firstDayOf(year: number | null): number {
  return year === null ? LAST : Date.UTC(year, 0, 1);
}

const added: Rank = ({ addedAt }) => timeOf(addedAt) ?? LAST;
const released: Rank = ({ metadata, year }) => timeOf(metadata?.releaseDate) ?? firstDayOf(year);
const rated: Rank = ({ metadata }) => metadata?.rating ?? LAST;
const dated: Rank = ({ year }) => year ?? LAST;

/** What each order goes by, the next one between titles the first leaves level. */
const RANKS: Record<SortMode, readonly Rank[]> = {
  added: [added],
  release: [released],
  title: [],
  rating: [rated, dated],
};

type Compare = (a: Sortable, b: Sortable) => number;

function highest(rank: Rank): Compare {
  return (a, b) => {
    const first = rank(a);
    const second = rank(b);
    return Number(first < second) - Number(first > second);
  };
}

// The last tiebreak is fixed, as Chromium 53 has no stable sort.
function compareNames(): Compare {
  const names = new Intl.Collator();
  const latest = highest(added);
  return (a, b) => names.compare(sortName(a), sortName(b)) || latest(a, b);
}

/** Compares two titles in the order of `mode`. Made once for a sort and not for
 *  each pair: it holds the collator their names are compared with. */
export function compareTitles(mode: SortMode): Compare {
  return RANKS[mode].reduceRight<Compare>((next, rank) => {
    const first = highest(rank);
    return (a, b) => first(a, b) || next(a, b);
  }, compareNames());
}

/** Returns a new array; never mutates the input. A title's ranks are read once
 * and sorted on their own, which an engine does without calling back for each
 * pair: on a television those calls are most of the time a sort takes. */
export function sortTitles<T extends Sortable>(items: readonly T[], mode: SortMode): T[] {
  return [...inOrder(items, RANKS[mode], compareNames())];
}

function inOrder<T extends Sortable>(
  items: readonly T[],
  [rank, ...next]: readonly Rank[],
  byName: Compare,
): readonly T[] {
  if (items.length < 2) {
    return items;
  }
  if (!rank) {
    return [...items].sort(byName);
  }
  const level = groupedBy(items, rank);
  return highestFirst(level.keys()).flatMap((at) => inOrder(groupAt(level, at), next, byName));
}

function groupedBy<T extends Sortable>(items: readonly T[], rank: Rank): Map<number, T[]> {
  const groups = new Map<number, T[]>();
  for (const item of items) {
    groupAt(groups, rank(item)).push(item);
  }
  return groups;
}

function groupAt<T>(groups: Map<number, T[]>, at: number): T[] {
  const held = groups.get(at);
  if (held) {
    return held;
  }
  const group: T[] = [];
  groups.set(at, group);
  return group;
}

function highestFirst(ranks: Iterable<number>): number[] {
  return [...Float64Array.from(ranks).sort().reverse()];
}

export interface GenreCount {
  slug: string;
  name: string;
  count: number;
}

/** One row per genre, not per spelling: a library holding both `Family` and
 * `Familial` counts them once. `name` is what `genreLabel` reads: the slug of a
 * genre the app has copy for, since a spelling of a language not loaded says
 * nothing, and the first spelling seen of any other. Most common first, ties
 * broken alphabetically. */
export function collectGenres(items: readonly Sortable[]): GenreCount[] {
  const counts = new Map<string, GenreCount>();
  const count = (slug: string, spelled: string) => {
    const seen = counts.get(slug);
    if (seen) {
      seen.count += 1;
    } else {
      counts.set(slug, { slug, name: genreRowOfSlug(slug)?.slug ?? spelled.trim(), count: 1 });
    }
  };
  for (const { metadata } of items) {
    eachGenre(metadata, count);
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

// Not `\p{M}`: the legacy webOS engine cannot parse unicode property escapes.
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
