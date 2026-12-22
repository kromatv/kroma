import { useCallback, useEffect, useState } from 'react';
import { useTorrentsApi } from './api.hook';
import type { MatchCandidatesView } from './schemas';

/** The titles a download could be for: the server's own guess first, then
 *  whatever `search` is asked with the `words` typed since. The last titles stay
 *  while a search runs, and one that failed leaves none. */
export function useLinkCandidates(downloadId: string) {
  const torrents = useTorrentsApi();
  const [found, setFound] = useState<MatchCandidatesView | null>(null);
  const [words, setWords] = useState('');
  const [searching, setSearching] = useState(true);

  const ask = useCallback(
    (text?: string) => {
      torrents
        .candidates(downloadId, text)
        .then((view) => {
          setFound(view);
          if (text === undefined) {
            setWords(view.query);
          }
        })
        .catch(() => setFound(null))
        .finally(() => setSearching(false));
    },
    [torrents, downloadId],
  );

  useEffect(() => ask(), [ask]);

  const search = () => {
    setSearching(true);
    ask(words);
  };

  return { found, words, setWords, searching, search };
}
