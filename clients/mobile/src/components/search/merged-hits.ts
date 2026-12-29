import type { SearchCard } from '@kromatv/client/media';

function titleKey(hit: SearchCard): string {
  const { id, metadata } = hit.type === 'show' ? hit.show : hit.item;
  const tmdbId = hit.type === 'episode' ? undefined : metadata?.tmdbId;
  return tmdbId ? `${hit.type}-${tmdbId}` : id;
}

/** What the phone `kept` of the titles a search names, then what only the server
 *  `found`, so nothing already drawn moves when the server answers. A title both
 *  hold is there once, as the server lists it. */
export function mergedHits(
  kept: readonly SearchCard[],
  found: readonly SearchCard[],
): SearchCard[] {
  const merged = new Map<string, SearchCard>();
  for (const hit of kept) {
    const key = titleKey(hit);
    if (!merged.has(key)) {
      merged.set(key, hit);
    }
  }
  for (const hit of found) {
    merged.set(titleKey(hit), hit);
  }
  return [...merged.values()];
}
