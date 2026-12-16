import type { KromaClient } from '@kromatv/client';
import type { CardSection } from '@kromatv/client/media';

/** One title of a home section, a film or a show; every `SectionItem` is one too. */
export type HomeEntry = CardSection['items'][number];

const titleOf = (entry: HomeEntry) => (entry.type === 'show' ? entry.show : entry.item);

export const entryId = (entry: HomeEntry) => titleOf(entry).id;

export const entryMetadata = (entry: HomeEntry) => titleOf(entry).metadata ?? null;

/** The name a title is shown under: the catalogue's, in the reader's language, else its file's. */
export function entryTitle(entry: HomeEntry): string {
  const title = titleOf(entry);
  return title.metadata?.title ?? title.title;
}

/** The portrait art of an entry, at the `width` it is drawn. */
export function entryPoster(client: KromaClient, entry: HomeEntry, width?: number): string {
  return entry.type === 'show'
    ? client.media.artwork.showPosterFor(entry.show, width)
    : client.media.artwork.posterFor(entry.item, width);
}

/** The landscape art of an entry, else its poster, so a title still fills a wide frame. */
export function entryBackdrop(client: KromaClient, entry: HomeEntry, width?: number): string {
  return (
    client.media.artwork.backdropFor(titleOf(entry), width) ?? entryPoster(client, entry, width)
  );
}
