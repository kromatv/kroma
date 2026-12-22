import type { LedgerSeason, RequestId } from '@kromatv/client/requests';
import { useAdminHost, useAsyncAction, useT } from '@kromatv/module-sdk';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { type CoverageDraft, coveredCount, draftOf, toBody } from './coverage-draft';
import type { RequestCatalog } from './use-request-catalog.hook';

/** The pick in progress over what a request covers. `draft` is null while the
 *  catalogue is only being read, and `start` is null when there is nothing to
 *  start: no ledger yet, or a pick already open. */
export interface CoverageEdit {
  draft: CoverageDraft | null;
  episodeCount: number;
  change: (next: CoverageDraft | null) => void;
  start: (() => void) | null;
  save: () => void;
  saving: boolean;
  failure: string | null;
}

interface OpenPick {
  opened: CoverageDraft;
  draft: CoverageDraft;
}

function useOpenPick() {
  const [pick, setPick] = useState<OpenPick | null>(null);
  return {
    pick,
    open: (opened: CoverageDraft) => setPick({ opened, draft: opened }),
    change: (next: CoverageDraft | null) =>
      setPick((now) => now && next && { ...now, draft: next }),
    close: ({ opened }: OpenPick) => setPick((now) => (now?.opened === opened ? null : now)),
  };
}

function useSaveCoverage(requestId: RequestId, onSaved: (pick: OpenPick) => void) {
  const t = useT();
  const { client } = useAdminHost();
  const queries = useQueryClient();
  const { busy, error, run } = useAsyncAction();
  const [sent, setSent] = useState<CoverageDraft | null>(null);

  const save = (pick: OpenPick, seasons: readonly LedgerSeason[]) => {
    setSent(pick.opened);
    return run(
      async () => {
        await client.requests.setCoverage(requestId, toBody(pick.draft, seasons));
        onSaved(pick);
        void queries.invalidateQueries({ queryKey: ['admin', 'requests'] });
      },
      () => t('requests.actionFailed'),
    );
  };
  const failureOf = (pick: OpenPick | null) => (pick?.opened === sent ? error : null);

  return { save, saving: busy, failureOf };
}

export function useCoverageEdit({ requestId, ledger }: RequestCatalog): CoverageEdit {
  const { pick, open, change, close } = useOpenPick();
  const { save, saving, failureOf } = useSaveCoverage(requestId, close);
  const seasons = ledger?.seasons ?? [];
  const startable = pick ? null : ledger;
  return {
    draft: pick?.draft ?? null,
    episodeCount: pick ? coveredCount(pick.draft, seasons) : 0,
    change,
    start: startable && (() => open(draftOf(startable.coverage, startable.seasons))),
    save: () => {
      if (pick) {
        void save(pick, seasons);
      }
    },
    saving,
    failure: failureOf(pick),
  };
}
