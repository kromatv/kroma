import { useAcquisitionApi } from '@kromatv/module-acquisition/api';
import type { ManualReleaseView, ManualSearchView } from '@kromatv/module-acquisition/schemas';
import { apiErrorText, useAsyncAction, useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import { type GrabTarget, numbersOf } from './grab-target';
import { useLatestAnswer } from './use-latest-answer.hook';

export interface IndexerSearch {
  query: string;
  setQuery: (next: string) => void;
  searching: boolean;
  searchErr: string | null;
  results: ManualReleaseView[] | null;
  onSearch: () => void;
}

function failuresIn(found: ManualSearchView | null): string | null {
  const failed = found?.indexers.filter((indexer) => indexer.error) ?? [];
  return failed.map((indexer) => `${indexer.name}: ${indexer.error}`).join(' · ') || null;
}

/** The indexer sweep, scoped by whatever the target step says: a season or an
 *  episode there makes it a TV search, which is the only way to find one. */
export function useIndexerSearch(
  target: Pick<GrabTarget, 'kind' | 'season' | 'episode'>,
): IndexerSearch {
  const t = useT();
  const acquisition = useAcquisitionApi();
  const { busy, error, run } = useAsyncAction();
  const { latest } = useLatestAnswer();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<ManualSearchView | null>(null);

  const onSearch = () => {
    const asked = { query: query.trim(), kind: target.kind, ...numbersOf(target) };
    if (asked.query) {
      void run(
        async () => setFound(await latest(acquisition.search(asked))),
        (e) => apiErrorText(e, t('manual.searchFailed')),
      );
    }
  };

  return {
    query,
    setQuery,
    searching: busy,
    searchErr: busy ? null : (error ?? failuresIn(found)),
    results: found?.releases ?? null,
    onSearch,
  };
}
