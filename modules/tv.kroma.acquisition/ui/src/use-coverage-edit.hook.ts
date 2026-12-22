import type { RequestCoverage, RequestId } from '@kromatv/client/requests';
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

function useSaveCoverage(requestId: RequestId, onSaved: () => void) {
  const t = useT();
  const { client } = useAdminHost();
  const queries = useQueryClient();
  const { busy, error, run } = useAsyncAction();
  const save = (body: RequestCoverage) =>
    run(
      async () => {
        await client.requests.setCoverage(requestId, body);
        onSaved();
        void queries.invalidateQueries({ queryKey: ['admin', 'requests'] });
      },
      () => t('requests.actionFailed'),
    );
  return { save, saving: busy, failure: error };
}

export function useCoverageEdit({ requestId, ledger }: RequestCatalog): CoverageEdit {
  const [draft, setDraft] = useState<CoverageDraft | null>(null);
  const { save, saving, failure } = useSaveCoverage(requestId, () => setDraft(null));
  const seasons = ledger?.seasons ?? [];
  const startable = draft ? null : ledger;
  return {
    draft,
    episodeCount: draft ? coveredCount(draft, seasons) : 0,
    change: setDraft,
    start: startable && (() => setDraft(draftOf(startable.coverage, startable.seasons))),
    save: () => {
      if (draft) {
        void save(toBody(draft, seasons));
      }
    },
    saving,
    failure,
  };
}
