import type { KromaClient } from '@kromatv/client';
import { type Dispatch, type SetStateAction, useCallback, useState } from 'react';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';
import { useRevisit } from '#tv/shared/revisit.hook';
import { useResetWhenOff } from '#tv/shared/switched-off.hook';

interface SignedInState<T> {
  state: T;
  setState: Dispatch<SetStateAction<T>>;
  client: KromaClient | null;
  refresh: () => void;
  revisit: () => void;
}

/** A server-backed value for the signed-in user, back to `empty` on sign-out. */
export function useSignedInState<T>(
  load: (client: KromaClient) => Promise<T>,
  empty: T,
): SignedInState<T> {
  const { user, ready } = useAuth();
  const { client } = useConnection();
  const [state, setState] = useState<T>(empty);

  useResetWhenOff({ on: ready && !!user && !!client, reset: () => setState(empty) });

  const ask = useCallback(() => {
    if (!ready || !user || !client) {
      return;
    }
    load(client)
      .then((next) => setState(next))
      .catch(() => undefined);
  }, [client, user, ready, load]);

  const again = useRevisit(ask);

  return { state, setState, client, ...again };
}
