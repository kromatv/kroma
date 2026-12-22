import type { KromaClient } from '@kromatv/client';
import type { TitleRef } from '@kromatv/client/monitoring';
import type { SearchScope } from '@kromatv/client/requests';
import type { useT } from '@kromatv/module-sdk';
import type { SearchUnit } from './judgement-schemas';
import { unitTag } from './unit-tag';

/** The row of the library a search stands on: a film, a show, one of its
 *  seasons or one of its episodes. */
export interface Monitored extends TitleRef {
  title: string;
  season: number | null;
  episode: number | null;
}

export function monitoredScope({ kind, season, episode }: Monitored): SearchScope {
  if (kind === 'movie') {
    return { scope: 'movie' };
  }
  if (season === null) {
    return { scope: 'all' };
  }
  return episode === null ? { scope: 'season', season } : { scope: 'episode', season, episode };
}

/** The server matches a unit on its season AND its episode, so a season is
 *  sent as the episodes its ledger holds rather than as a season on its own,
 *  which would match nothing. */
export async function monitoredUnits(
  { kind, tmdbId, season, episode }: Monitored,
  seasonLedger: KromaClient['monitoring']['seasonLedger'],
): Promise<SearchUnit[]> {
  if (kind === 'movie' || season === null) {
    return [];
  }
  if (episode !== null) {
    return [{ season, episode }];
  }
  const ledger = await seasonLedger(tmdbId, season);
  return ledger.episodes.map((one) => ({ season, episode: one.episode }));
}

export function monitoredName(
  t: ReturnType<typeof useT>,
  { title, season, episode }: Monitored,
): string {
  if (season === null) {
    return title;
  }
  const unit = episode === null ? t('acq.seasonNumber', { season }) : unitTag(season, episode);
  return `${title} ${unit}`;
}
