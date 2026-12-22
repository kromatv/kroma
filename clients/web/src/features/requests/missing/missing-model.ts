import type { CalendarEntry, EpisodeRef, RequestId } from '@kromatv/client/requests';

export type MissingOrigin = 'gap' | 'monitored' | 'request';

export interface MissingGroup {
  requestId: RequestId | null;
  origin: MissingOrigin;
  tmdbId: number;
  kind: CalendarEntry['kind'];
  title: string;
  year: number | null;
  posterUrl: string | null;
  items: CalendarEntry[];
}

/** `GET /api/requests/missing` merges three sources into one list: a library
 * gap arrives as `missing`, and a `wanted` row with no request behind it is one
 * monitoring holds. */
export function entryOrigin(entry: CalendarEntry): MissingOrigin {
  if (entry.requestId !== null) {
    return 'request';
  }
  return entry.status === 'missing' ? 'gap' : 'monitored';
}

export function isFollowed(group: MissingGroup): boolean {
  return group.origin !== 'gap';
}

/** What tells one title of the list from another: its request, or its tmdb id for a
 * library-scan gap with no request yet. */
export function titleKey({ requestId, tmdbId }: Pick<CalendarEntry, 'requestId' | 'tmdbId'>) {
  return requestId ?? `tmdb:${tmdbId}`;
}

/** A stable key for one missing row (unique across the whole list). */
export function epKey(entry: CalendarEntry): string {
  return `${titleKey(entry)}:${entry.season ?? 0}:${entry.episode ?? 0}`;
}

/** The episodes of `entries`, dropping a film (which has neither number). */
export function episodeRefs(entries: readonly CalendarEntry[]): EpisodeRef[] {
  const refs: EpisodeRef[] = [];
  for (const entry of entries) {
    if (entry.season !== null && entry.episode !== null) {
      refs.push({ season: entry.season, episode: entry.episode });
    }
  }
  return refs;
}

/** The rows of `group` that are episodes: none for a film. */
export function episodesOf(group: MissingGroup): CalendarEntry[] {
  if (group.kind === 'movie') {
    return [];
  }
  return group.items.filter(({ season, episode }) => season !== null && episode !== null);
}

function groupOf(entry: CalendarEntry): MissingGroup {
  const { requestId, tmdbId, kind, title, year, posterUrl } = entry;
  return {
    requestId,
    origin: entryOrigin(entry),
    tmdbId,
    kind,
    title,
    year,
    posterUrl,
    items: [],
  };
}

/** Groups entries by title, preserving the server's order. */
export function groupByTitle(entries: readonly CalendarEntry[]): MissingGroup[] {
  const groups = new Map<string, MissingGroup>();
  for (const entry of entries) {
    const key = titleKey(entry);
    const group = groups.get(key) ?? groupOf(entry);
    group.items.push(entry);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function splitByFollowing(groups: readonly MissingGroup[]): {
  followed: MissingGroup[];
  unfollowed: MissingGroup[];
} {
  return {
    followed: groups.filter(isFollowed),
    unfollowed: groups.filter((group) => !isFollowed(group)),
  };
}

export function unitCount(groups: readonly MissingGroup[]): number {
  return groups.reduce((total, group) => total + group.items.length, 0);
}
