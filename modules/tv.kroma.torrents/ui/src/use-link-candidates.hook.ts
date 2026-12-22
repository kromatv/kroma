import { useCallback, useEffect, useState } from 'react';
import { useTorrentsApi } from './api.hook';
import type { MatchCandidatesView } from './schemas';
import { useLatestAnswer } from './use-latest-answer.hook';

/** The titles a download could be for: the server's own guess first, then
 *  whatever `search` is asked with the `words` typed since. The last titles stay
 *  while a search runs, and one that failed leaves none. */
export function useLinkCandidates(downloadId: string) {
  const torrents = useTorrentsApi();
  const { latest } = useLatestAnswer();
  const [found, setFound] = useState<MatchCandidatesView | null>(null);
  const [words, setWords] = useState<string | null>(null);
  const [searching, setSearching] = useState(true);

  const ask = useCallback(
    (text?: string) => {
      latest(torrents.candidates(downloadId, text))
        .then((view) => {
          setFound(view);
          setWords((typed) => typed ?? view.query);
        })
        .catch(() => setFound(null))
        .finally(() => setSearching(false));
    },
    [torrents, downloadId, latest],
  );

  useEffect(() => ask(), [ask]);

  const search = () => {
    setSearching(true);
    ask(words ?? undefined);
  };

  return { found, words: words ?? '', setWords, searching, search };
}
