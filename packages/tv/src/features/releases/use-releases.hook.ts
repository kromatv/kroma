import type { ReleasesView } from '@kromatv/client/releases';
import { useEffect, useState } from 'react';
import { useAuth } from '#tv/shared/providers/auth';
import { useClient } from '#tv/shared/navigation/router';
import { whenAnswered } from '@kromatv/core/react';

/** Null until the session is ready and the list has landed, and whenever the
 *  request fails. */
export function useReleases(): ReleasesView | null {
  const client = useClient();
  const { ready, user } = useAuth();
  const [view, setView] = useState<ReleasesView | null>(null);

  useEffect(
    () => (ready && user ? whenAnswered(client.releases.list(), setView) : undefined),
    [client, ready, user],
  );

  return view;
}
