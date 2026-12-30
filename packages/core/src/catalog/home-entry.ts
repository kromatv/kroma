import type { KromaClient } from '@kromatv/client';
import type { CardSection, ContinueItem, LogoGround } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { titleRuntime } from '../format/format';
import { titleFacts } from './title-facts';
import { titleLengthMs } from './title-length';

/** One title of a home section, a film or a show; every `SectionItem` is one too. */
export type HomeEntry = CardSection['items'][number];

const SHOW_PROGRESS_SCALE = 100;

const titleOf = (entry: HomeEntry) => (entry.type === 'show' ? entry.show : entry.item);

export const entryId = (entry: HomeEntry) => titleOf(entry).id;

export const entryMetadata = (entry: HomeEntry) => titleOf(entry).metadata ?? null;

/** The name a title is shown under: the catalogue's, in the reader's language, else its file's. */
export function entryTitle(entry: HomeEntry): string {
  const title = titleOf(entry);
  return title.metadata?.title ?? title.title;
}

/** The year a title came out, or null where the catalogue has none. */
export const entryYear = (entry: HomeEntry): number | null => titleOf(entry).year ?? null;

/** How long a film runs, in milliseconds, and 0 for a show or where nobody knows. */
export const entryLengthMs = (entry: HomeEntry): number =>
  entry.type === 'movie' ? titleLengthMs(entry.item) : 0;

/** `entries` from the oldest title to the newest, one with no year first. */
export const entriesByYear = <T extends { entry: HomeEntry }>(entries: readonly T[]): T[] =>
  [...entries].sort((one, other) => (entryYear(one.entry) ?? 0) - (entryYear(other.entry) ?? 0));

/** The line a title is sold with, or its name where the catalogue has none. */
export const entryLine = (entry: HomeEntry): string =>
  entryMetadata(entry)?.tagline || entryTitle(entry);

/** What a title was marked, as `7.9★`, or null for one nobody rated. */
export function entryScore(entry: HomeEntry): string | null {
  const rating = entryMetadata(entry)?.rating;
  return rating ? `${rating.toFixed(1)}★` : null;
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

/** How a title's logo is drawn: how wide, and on a page of which tone, dark when it is not said. */
export interface LogoLook {
  width?: number;
  ground?: LogoGround;
}

/** The title's logo, its name as artwork, or null when the provider has none. */
export function entryLogo(
  client: KromaClient,
  entry: HomeEntry,
  { width, ground }: LogoLook = {},
): string | null {
  return client.media.artwork.logoFor({ metadata: entryMetadata(entry) }, width, ground);
}

/** The year, a film's runtime and up to two genres, each left out where the catalogue has none. */
export function entryMetaLine(t: Translate, entry: HomeEntry): string {
  return titleFacts(t, titleOf(entry), entry.type === 'movie' ? titleRuntime(t, entry.item) : null);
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
