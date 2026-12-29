import { apiErrorBody, type KromaClient } from '@kromatv/client';
import type { SessionResult, StoredSession } from '@kromatv/client/accounts';
import { adoptBearer, isTokenRefused, isTokenRevoked } from '@kromatv/core';
import type { DeviceSession } from '@kromatv/ui';
import { useEffect, useState } from 'react';
import { NO_SESSION_AHEAD, type SessionAhead } from '#tv/shared/providers/session-ahead';
import { withUser } from '#tv/shared/providers/signed-in-user';

interface BearerOptions {
  client: KromaClient | null;
  session: StoredSession | null;
  device: DeviceSession;
  drop: () => void;
  sessionAhead?: SessionAhead;
}

interface Bearer {
  ready: boolean;
  heldFor: (accessToken: string | null) => void;
}

interface Renewal extends Pick<BearerOptions, 'device' | 'drop'>, Pick<Bearer, 'heldFor'> {
  client: KromaClient;
  session: StoredSession;
  opened: boolean;
  sessionAhead: SessionAhead;
}

/** Leaves `client` with no bearer, and no way to get another. */
export function signOutClient(client: KromaClient | null): void {
  client?.setAuthToken();
  client?.setRefreshHandler();
}

function adopted({ client, session, device, heldFor }: Renewal, opened: SessionResult): string {
  const { token, user } = opened;
  adoptBearer(client, opened);
  device.setSession((current) => withUser(current, user));
  device.storage.saveSession({ ...session, user });
  heldFor(session.accessToken);
  return token;
}

function refused({ session, opened, device, drop }: Renewal, error: unknown): undefined {
  if (opened && !isTokenRefused(error)) {
    return;
  }
  if (isTokenRevoked(error)) {
    device.storage.forgetAccount(session.user.id, session.serverUrl);
  } else if (apiErrorBody(error).pinRequired) {
    device.storage.saveSession({ ...session, user: { ...session.user, hasPin: true } });
  }
  drop();
}

function keepRenewed(renewal: Renewal) {
  const { client, session, sessionAhead } = renewal;
  let open = true;
  const renew = () =>
    sessionAhead.open(client, session.accessToken).then(
      (opened) => (open ? adopted(renewal, opened) : undefined),
      (error: unknown) => (open ? refused(renewal, error) : undefined),
    );
  client.setRefreshHandler(renew);
  return {
    renew,
    stop: () => {
      open = false;
      client.setRefreshHandler();
    },
  };
}

/** Gives `client` the bearer of `session`, at the start and again at each 401, and
 * drops the session when the server gives none: a signed-in television with no
 * bearer is refused everything. A server that is out of reach for a while ends no
 * session that was open: the next 401 asks it again. `ready` once the bearer is live. It is read during
 * render because a child's effects run before the provider's: a flag raised in an
 * effect would let a round of requests out without the bearer. `heldFor` names an
 * access token whose bearer the client already holds, which is not asked for again. */
export function useBearer(options: BearerOptions): Bearer {
  const { client, session, device, drop, sessionAhead = NO_SESSION_AHEAD } = options;
  const [resumed, setResumed] = useState<string | null>(null);
  if (!session && resumed !== null) {
    setResumed(null);
  }
  const ready = !client || !session || resumed === session.accessToken;

  useEffect(() => {
    if (!client || !session) {
      signOutClient(client);
      return undefined;
    }
    const { renew, stop } = keepRenewed({
      client,
      session,
      opened: ready,
      device,
      drop,
      heldFor: setResumed,
      sessionAhead,
    });
    if (!ready) {
      void renew();
    }
    return stop;
  }, [client, session, ready, device, drop, sessionAhead]);

  return { ready, heldFor: setResumed };
}
