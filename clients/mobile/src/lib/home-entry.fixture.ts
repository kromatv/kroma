import { mediaCard, mediaShow, metadata } from '@kromatv/client/test';
import type { HomeEntry } from '@kromatv/core';

interface Titled {
  title?: string;
  overview?: string;
  matched?: string;
  backdrop?: string;
}

const matching = ({ matched, overview, backdrop }: Titled) =>
  matched === undefined && overview === undefined && backdrop === undefined
    ? null
    : metadata({ title: matched ?? null, overview: overview ?? null, backdropUrl: backdrop });

const titled = (id: string, over: Titled) => ({
  title: over.title ?? id,
  metadata: matching(over),
});

export function movieCard(id: string, over: Titled = {}) {
  return mediaCard(id, titled(id, over));
}

export function showCard(id: string, over: Titled = {}) {
  return mediaShow(id, titled(id, over));
}

export function movieEntry(id: string, over: Titled = {}): HomeEntry {
  return { type: 'movie', item: movieCard(id, over) };
}

export function showEntry(id: string, over: Titled = {}): HomeEntry {
  return { type: 'show', show: showCard(id, over) };
}
