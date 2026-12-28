import type { MediaCard, Show } from '@kromatv/client/media';
import type { HomeEntry } from '@kromatv/core';

const MAX_RESULTS = 60;

/** The films and shows a search runs over with the server out of reach. */
export interface KeptCatalogue {
  movies: readonly MediaCard[];
  shows: readonly Show[];
}

interface Ranked {
  entry: HomeEntry;
  name: string;
  rank: number;
}

type Titled = Pick<MediaCard, 'title' | 'metadata'>;

const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const FOLDED = new WeakMap<Titled, readonly string[]>();

function namesOf(title: Titled): readonly string[] {
  const names = [title.metadata?.title, title.metadata?.originalTitle, title.title];
  const folded = FOLDED.get(title) ?? names.flatMap((name) => (name ? [fold(name)] : []));
  FOLDED.set(title, folded);
  return folded;
}

function rankOf(names: readonly string[], words: readonly string[]): number | null {
  const all = names.join(' ');
  if (!words.every((word) => all.includes(word))) {
    return null;
  }
  const phrase = words.join(' ');
  if (names.some((name) => name.startsWith(phrase))) {
    return 0;
  }
  return names.some((name) => name.split(/\s+/).some((part) => part.startsWith(phrase))) ? 1 : 2;
}

function ranked(entry: HomeEntry, title: Titled, words: readonly string[]): Ranked[] {
  const names = namesOf(title);
  const rank = rankOf(names, words);
  return rank === null ? [] : names.slice(0, 1).map((name) => ({ entry, rank, name }));
}

/** The films and shows of `catalogue` whose title, in the reader's language or
 *  its own, holds every word of `query`, accents and case aside. A title that
 *  starts with the query comes first, then one with a word that does, then the
 *  rest, each group in title order. At most sixty. */
export function searchKept(catalogue: KeptCatalogue, query: string): HomeEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [];
  }
  const hits = [
    ...catalogue.movies.flatMap((item) => ranked({ type: 'movie', item }, item, words)),
    ...catalogue.shows.flatMap((show) => ranked({ type: 'show', show }, show, words)),
  ];
  const order = new Intl.Collator();
  hits.sort((a, b) => a.rank - b.rank || order.compare(a.name, b.name));
  return hits.slice(0, MAX_RESULTS).map((hit) => hit.entry);
}
