import type { TmdbKind } from '@kromatv/client/discovery';
import { playableTrailer, TRAILER_LABEL } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useKromaClient } from '#web/shared/lib/providers/web-runtime';

const LIST_FRESH_MS = 30 * 60_000;

interface Trailer {
  label: string;
  open: () => void;
}

/** The title's best trailer once the server says it can play it: its label, by
 *  how it reaches the viewer, and what opens it. Null until then. */
export function useTrailer(kind: TmdbKind, tmdbId: number | null, title: string): Trailer | null {
  const t = useT();
  const client = useKromaClient();
  const navigate = useNavigate();
  const { data } = useQuery({
    ...client.query.trailers.list(kind, tmdbId ?? 0),
    staleTime: LIST_FRESH_MS,
    retry: false,
    enabled: tmdbId !== null,
  });
  const trailer = tmdbId === null ? null : playableTrailer(data);
  if (!trailer) {
    return null;
  }
  return {
    label: t(TRAILER_LABEL[trailer.version]),
    open: () =>
      void navigate({
        to: '/trailer/$kind/$tmdbId',
        params: { kind, tmdbId: String(tmdbId) },
        search: { title },
      }),
  };
}
