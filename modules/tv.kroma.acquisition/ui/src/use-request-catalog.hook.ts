import type { LedgerEpisode, RequestId, RequestLedgerView } from '@kromatv/client/requests';
import { useState } from 'react';
import { seasonToOpen } from './request-ledger-state';
import { useRequestLedger, useSeasonLedger } from './use-request-ledger.hook';

/** A requested title and the season open in it. `ledger` and `episodes` are
 *  null while they are still being read. */
export interface RequestCatalog {
  requestId: RequestId;
  ledger: RequestLedgerView | null;
  failure: Error | null;
  season: number | null;
  episodes: LedgerEpisode[] | null;
  openSeason: (season: number) => void;
}

export function useRequestCatalog(requestId: RequestId): RequestCatalog {
  const [picked, setPicked] = useState<number | null>(null);
  const { data: ledger, error: failure } = useRequestLedger(requestId);
  const season = picked ?? seasonToOpen(ledger?.seasons ?? []);
  const { data: open } = useSeasonLedger(requestId, season);
  return {
    requestId,
    ledger: ledger ?? null,
    failure,
    season,
    episodes: open?.episodes ?? null,
    openSeason: setPicked,
  };
}
