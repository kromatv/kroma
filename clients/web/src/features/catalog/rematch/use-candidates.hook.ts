import { apiErrorText } from '@kromatv/client';
import type { MatchCandidates, RematchKind, SubjectId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';

/** The title whose match is being corrected. */
export interface RematchSubject {
  kind: RematchKind;
  subjectId: SubjectId;
}

/** A search of TMDB for the film or the show a title really is. */
export interface CandidateSearch {
  query: string;
  setQuery: (query: string) => void;
  send: () => void;
  isPending: boolean;
  found: MatchCandidates | undefined;
  failure: string | null;
}

/** Searches TMDB for the title read off the file, then for whatever is sent.
 * Typing alone asks for nothing. */
export function useCandidates({ kind, subjectId }: RematchSubject): CandidateSearch {
  const t = useT();
  const { client } = useAuth();
  const [sent, setSent] = useState<string>();
  const [typed, setTyped] = useState<string>();
  const { data, isPending, error } = useQuery({
    queryKey: ['rematch', kind, subjectId, sent ?? ''] as const,
    queryFn: () => client.media.rematch.candidates(kind, subjectId, sent),
    staleTime: 0,
  });
  const query = typed ?? data?.query ?? '';
  return {
    query,
    setQuery: setTyped,
    send: () => setSent(query.trim() || undefined),
    isPending,
    found: data,
    failure: error ? apiErrorText(error, t('rematch.loadFailed')) : null,
  };
}
