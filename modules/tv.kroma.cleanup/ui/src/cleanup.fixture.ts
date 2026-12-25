import type { Proposal, Removal, Title } from './api.gen';

/** A gigabyte, as the page counts them. */
export const GB = 1024 ** 3;

/** A film of the library `films`. */
export function film(title: string, over: Partial<Title> = {}): Title {
  return { item: `film-${title}`, kind: 'movie', title, library: 'films', year: 2010, ...over };
}

/** Episode `episode` of the show `show`, in its first season. */
export function episode(show: string, number: number, over: Partial<Title> = {}): Title {
  return {
    item: `${show}-${number}`,
    kind: 'episode',
    title: show,
    library: 'shows',
    show: `show-${show}`,
    season: 1,
    episode: number,
    ...over,
  };
}

/** `title` as the rule of its library lists it, 4 GB that all come back. */
export function proposed(title: Title, over: Partial<Proposal> = {}): Proposal {
  return { title, days: 30, lastPlayed: Date.now(), size: 4 * GB, frees: 4 * GB, ...over };
}

/** The removal `id` of `title`, waiting in the bin for ten more days. */
export function removed(id: number, title: Title, over: Partial<Removal> = {}): Removal {
  return {
    id,
    title,
    days: 30,
    size: 4 * GB,
    state: 'removed',
    confirmedBy: 'owner',
    askedAt: 1_700_000_000_000,
    leavesAt: Date.now() + 10 * 24 * 60 * 60 * 1000 - 60_000,
    ...over,
  };
}
