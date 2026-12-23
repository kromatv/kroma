import type { MediaItem } from '@kromatv/client/media';
import { episodeTag } from '@kromatv/core';

type Named = Pick<MediaItem, 'title' | 'metadata'>;

/** A title as the catalogue names it, else as its file does. */
export function ownTitle({ title, metadata }: Named): string {
  return metadata?.title ?? title;
}

/** The large line of a player: a film's title, or the series of an episode. */
export function headline(item: MediaItem): string {
  return item.showTitle ?? ownTitle(item);
}

/** The line under it, '' for a film: the place of an episode in its series,
 * then its name, "S01E02 · The Kingsroad". */
export function episodeLine(item: MediaItem): string {
  const name = item.showTitle ? ownTitle(item) : '';
  return [episodeTag(item), name].filter(Boolean).join(' · ');
}
