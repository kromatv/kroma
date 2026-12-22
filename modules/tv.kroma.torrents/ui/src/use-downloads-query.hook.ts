import { useEffect, useState } from 'react';
import type { DownloadQuery } from './schemas';

const SEARCH_SETTLE_MS = 350;

function searchedFor(query: DownloadQuery, words: string): DownloadQuery {
  const q = words || undefined;
  return query.q === q ? query : { ...query, q, page: 1 };
}

/** What the queue is asked for. The words in `search` are kept as they are
 *  typed and reach `query` once they settle, back on its first page. */
export function useDownloadsQuery() {
  const [query, setQuery] = useState<DownloadQuery>({ page: 1 });
  const [search, setSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(
      () => setQuery((current) => searchedFor(current, search)),
      SEARCH_SETTLE_MS,
    );
    return () => clearTimeout(timer);
  }, [search]);

  return { query, setQuery, search, setSearch };
}

export type DownloadsSearch = ReturnType<typeof useDownloadsQuery>;
