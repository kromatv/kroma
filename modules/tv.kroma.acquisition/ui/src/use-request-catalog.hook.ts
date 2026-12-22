import type { LedgerEpisode, RequestId, RequestLedgerView } from '@kromatv/client/requests';
import { useState } from 'react';
import { seasonToOpen } from './request-ledger-state';
import { useRequestLedger, useSeasonLedger } from './use-request-ledger.hook';

/** A requested title and the season open in it. `ledger` and `episodes` are
 *  null until they are read, `failure` and `episodesFailure` why they could not
 *  be. */
export interface RequestCatalog {
  requestId: RequestId;
  ledger: RequestLedgerView | null;
  failure: Error | null;
  season: number | null;
  episodes: LedgerEpisode[] | null;
  episodesFailure: Error | null;
  openSeason: (season: number) => void;
}

export function useRequestCatalog(requestId: RequestId): RequestCatalog {
  const [picked, setPicked] = useState<number | null>(null);
  const { data: ledger, error: failure } = useRequestLedger(requestId);
  const season = picked ?? seasonToOpen(ledger?.seasons ?? []);
  const { data: open, error: episodesFailure } = useSeasonLedger(requestId, season);
  return {
    requestId,
    ledger: ledger ?? null,
    failure,
    season,
    episodes: open?.episodes ?? null,
    episodesFailure,
    openSeason: setPicked,
  };
}
