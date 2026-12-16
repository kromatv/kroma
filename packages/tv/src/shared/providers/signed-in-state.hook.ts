import type { KromaClient } from '@kromatv/client';
import { type Dispatch, type SetStateAction, useCallback, useEffect, useState } from 'react';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';

interface SignedInState<T> {
  state: T;
  setState: Dispatch<SetStateAction<T>>;
  client: KromaClient | null;
  refresh: () => void;
}

/** A server-backed value for the signed-in user, back to `empty` on sign-out. */
export function useSignedInState<T>(
  load: (client: KromaClient) => Promise<T>,
  empty: T,
): SignedInState<T> {
  const { user, ready } = useAuth();
  const { client } = useConnection();
  const [state, setState] = useState<T>(empty);

  const active = ready && !!user && !!client;
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (!active) {
      setState(empty);
    }
  }

  const refresh = useCallback(() => {
    if (!ready || !user || !client) {
      return;
    }
    load(client)
      .then((next) => setState(next))
      .catch(() => undefined);
  }, [client, user, ready, load]);

  useEffect(() => refresh(), [refresh]);

  return { state, setState, client, refresh };
}
