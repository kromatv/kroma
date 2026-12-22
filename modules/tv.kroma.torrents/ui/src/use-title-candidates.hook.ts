import { useEffect, useMemo, useState } from 'react';
import { useTorrentsApi } from './api.hook';
import type { MatchCandidateView } from './schemas';

interface Question {
  request: { words: string };
  kind: string;
  year: number | null;
}

interface TitleCandidates {
  searching: boolean;
  candidates: readonly MatchCandidateView[] | null;
  search: (text: string) => void;
}

function useAnswerTo(question: Question): MatchCandidateView[] | null {
  const torrents = useTorrentsApi();
  const [answer, setAnswer] = useState<{ to: Question; found: MatchCandidateView[] } | null>(null);

  useEffect(() => {
    const { request, kind, year } = question;
    if (!request.words) {
      return undefined;
    }
    let stale = false;
    void torrents
      .searchTitles(request.words, kind, year ?? undefined)
      .then((view) => view.results)
      .catch(() => [])
      .then((found) => {
        if (!stale) {
          setAnswer({ to: question, found });
        }
      });
    return () => {
      stale = true;
    };
  }, [torrents, question]);

  return answer?.to === question ? answer.found : null;
}

/** The titles the provider knows for some words, starting with `initial`, asked
 *  again when `kind` or `year` changes. `candidates` is null until an answer to
 *  the current question lands; a search that failed found none. */
export function useTitleCandidates(
  initial: string,
  kind: string,
  year: number | null,
): TitleCandidates {
  const [request, setRequest] = useState({ words: initial.trim() });
  const question = useMemo(() => ({ request, kind, year }), [request, kind, year]);
  const candidates = useAnswerTo(question);

  const search = (text: string) => {
    const words = text.trim();
    if (words) {
      setRequest({ words });
    }
  };

  return { searching: request.words !== '' && candidates === null, candidates, search };
}
