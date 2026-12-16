import type { KromaClient } from '@kromatv/client';
import type { CardSection } from '@kromatv/client/media';
import { entryMetadata, genreLabels, type HomeEntry, titleRuntime } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';

export type HomeSection = CardSection;

const titleOf = (entry: HomeEntry) => (entry.type === 'show' ? entry.show : entry.item);

/** The title's logo, its name as artwork, or `null` when the provider has none. */
export function entryLogo(client: KromaClient, entry: HomeEntry, width?: number): string | null {
  return client.media.artwork.resolve(entryMetadata(entry)?.logoUrl, width);
}

/** Year, then runtime for a film or the season count for a show, then up to
 * two genres. */
export function entryFacts(t: Translate, entry: HomeEntry): string[] {
  const { year } = titleOf(entry);
  const span =
    entry.type === 'show'
      ? t('content.seasonCount', { count: entry.show.seasonCount })
      : titleRuntime(t, entry.item);
  const genres = genreLabels(t, entryMetadata(entry)).slice(0, 2);
  return [year ? String(year) : null, span || null, ...genres].filter(
    (fact): fact is string => fact !== null,
  );
}
