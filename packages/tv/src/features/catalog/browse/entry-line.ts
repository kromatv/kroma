import { qualityBadgeForVideo, titleFacts, titleRuntime } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { CatalogEntry } from '#tv/features/catalog/home/ambient-backdrop.component';

/** The line under a title's name: its year, a film's runtime or a series'
 * number of seasons, and its genres. */
export function entryLine(t: Translate, entry: CatalogEntry): string {
  const length =
    entry.kind === 'show'
      ? t('content.seasonCount', { count: entry.item.seasonCount })
      : titleRuntime(t, entry.item);
  return titleFacts(t, entry.item, length);
}

/** The best quality a title is held in, or null where nobody read its files. */
export const entryBadge = (entry: CatalogEntry) => qualityBadgeForVideo(entry.item.video);
