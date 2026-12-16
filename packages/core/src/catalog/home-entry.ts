import type { KromaClient } from '@kromatv/client';
import type { CardSection, ContinueItem } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { formatRuntime } from '../format/format';
import { genreLabels } from './genre';

/** One title of a home section, a film or a show; every `SectionItem` is one too. */
export type HomeEntry = CardSection['items'][number];

const MAX_GENRES = 2;
const SHOW_PROGRESS_SCALE = 100;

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

/** The year, a film's runtime and up to two genres, each left out where the catalogue has none. */
export function entryMetaLine(t: Translate, entry: HomeEntry): string {
  const title = titleOf(entry);
  return [
    title.year ? String(title.year) : '',
    entry.type === 'movie' ? formatRuntime(t, entry.item.durationMs) : '',
    ...genreLabels(t, title.metadata).slice(0, MAX_GENRES),
  ]
    .filter(Boolean)
    .join(' · ');
}

const ratio = (position: number, total: number): number | null =>
  position > 0 && total > 0 ? Math.min(position / total, 1) : null;

/** How far into an entry the viewer is, 0..1: a show's own, a film's off `resumable`. */
export function entryProgress(entry: HomeEntry, resumable: readonly ContinueItem[]): number | null {
  if (entry.type === 'show') {
    return ratio(entry.show.progress ?? 0, SHOW_PROGRESS_SCALE);
  }
  const at = resumable.find((item) => item.item.id === entry.item.id);
  if (!at) {
    return null;
  }
  return ratio(at.positionMs, at.durationMs ?? entry.item.durationMs ?? 0);
}
