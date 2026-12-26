import { type DiscoverDetail, type DiscoverEntry, tmdbKindOf } from '@kromatv/client/discovery';
import type { RequestKind } from '@kromatv/client/requests';
import { useEffect, useState } from 'react';
import { useClient } from '#tv/shared/navigation/router';
import { whenAnswered } from '@kromatv/core/react';

type DiscoverFiche =
  | { state: 'reading' }
  | { state: 'read'; detail: DiscoverDetail }
  | { state: 'refused' };

const READING: DiscoverFiche = { state: 'reading' };

export function useDiscoverDetail(kind: RequestKind, tmdbId: number): DiscoverFiche {
  const client = useClient();
  const [settled, setSettled] = useState<{
    client: typeof client;
    kind: RequestKind;
    tmdbId: number;
    fiche: DiscoverFiche;
  } | null>(null);

  useEffect(() => {
    const settle = (fiche: DiscoverFiche) => setSettled({ client, kind, tmdbId, fiche });
    return whenAnswered(
      client.discovery.detail(tmdbKindOf(kind), tmdbId),
      (detail) => settle({ state: 'read', detail }),
      () => settle({ state: 'refused' }),
    );
  }, [client, kind, tmdbId]);

  return settled?.client === client && settled.kind === kind && settled.tmdbId === tmdbId
    ? settled.fiche
    : READING;
}

/** The title a discover page draws: the server's own read once it is in, with
 *  its full-size art and this account's request, else the entry it was opened
 *  with. */
export function drawnEntry(fiche: DiscoverFiche, entry: DiscoverEntry): DiscoverEntry {
  return fiche.state === 'read' ? fiche.detail : entry;
}
