import type { DiscoverDetail, DiscoverEntry } from '@kromatv/client/discovery';
import { formatRuntime } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';

function lengthOf(t: Translate, { seasons, runtimeMin }: DiscoverDetail): string {
  return seasons.length > 0
    ? t('content.seasonCount', { count: seasons.length })
    : formatRuntime(t, (runtimeMin ?? 0) * 60_000);
}

/** What a title the server has not got is, said above its name. */
export function discoverKind(t: Translate, { kind }: DiscoverEntry): string {
  const name = t(kind === 'show' ? 'discover.kindShow' : 'discover.kindMovie');
  return `${name} · ${t('discover.notInLibrary')}`;
}

/** Its year, its length or its seasons, and its first genre, each only when it
 * is known: without `detail`, that is the year. */
export function discoverMeta(
  t: Translate,
  { year }: DiscoverEntry,
  detail: DiscoverDetail | null,
): string {
  const read = detail ? [lengthOf(t, detail), detail.genres[0]] : [];
  return [year, ...read].filter(Boolean).join(' · ');
}
