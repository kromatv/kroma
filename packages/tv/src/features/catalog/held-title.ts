import { episodeTag, type HomeEntry } from '@kromatv/core';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

/** Whether what is held is one episode of a series, with a picture of its own. */
export const isEpisode = (title: HeldTitle): boolean =>
  title.kind !== 'show' && title.kind !== 'movie' && title.item.kind === 'episode';

/** What is held, as the catalogue lists it. */
export const heldEntry = (title: HeldTitle): HomeEntry =>
  title.kind === 'show' ? { type: 'show', show: title.item } : { type: 'movie', item: title.item };

/** The series an episode belongs to, and its place in it. */
export function heldFacts(title: HeldTitle): string {
  if (title.kind === 'show' || title.kind === 'movie') {
    return '';
  }
  return [title.item.showTitle, episodeTag(title.item)].filter(Boolean).join(' · ');
}
