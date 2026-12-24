import type { KromaClient } from '@kromatv/client';
import type { SessionResult, StoredSession, User } from '@kromatv/client/accounts';
import { exchangeOnce, isTokenRefused } from '@kromatv/core';
import { useEffect, useState } from 'react';
import type { DeviceSession } from './use-remembered-session.hook';

interface Resumption {
  client: KromaClient | null;
  device: DeviceSession;
  adopt: (account: StoredSession, opened: SessionResult) => void;
  early?: Promise<boolean>;
}

/** Back to the picker: nobody signed in, every account still remembered. */
export function leaveSession(client: KromaClient | null, device: DeviceSession): void {
  client?.setAuthToken();
  device.leave();
}

async function refresh(client: KromaClient, device: DeviceSession): Promise<string | undefined> {
  const active = device.storage.loadSession();
  if (!active) {
    return undefined;
  }
  const inUse = () => device.storage.loadSession()?.accessToken === active.accessToken;
  try {
    const { token, user } = await exchangeOnce(client, active.accessToken);
    if (!inUse()) {
      return undefined;
    }
    client.setAuthToken(token);
    device.setSession((current) => (current ? { ...current, user } : current));
    device.storage.saveSession({ ...active, user });
    return token;
  } catch (error) {
    if (isTokenRefused(error) && inUse()) {
      leaveSession(client, device);
    }
    return undefined;
  }
}

function bootExchange(client: KromaClient, active: StoredSession): Promise<SessionResult> {
  const settled = client.session.currentExchange<User>();
  return settled?.user.id === active.user.id
    ? Promise.resolve(settled)
    : exchangeOnce(client, active.accessToken);
}

function useSilentRefresh({ client, device }: Resumption): void {
  useEffect(() => {
    if (!client) {
      return undefined;
    }
    client.setRefreshHandler(() => refresh(client, device));
    return () => client.setRefreshHandler();
  }, [client, device]);
}

/** Signs `active` in as soon as something is known of it: that it can be drawn
 * without the server, then what the server says. Returns what ends it. */
function boot(
  active: StoredSession,
  { client, device, adopt, early }: Resumption & { client: KromaClient },
  onReady: () => void,
): () => void {
  const over = new AbortController();
  const settle = (apply: () => void) => {
    if (!over.signal.aborted) {
      over.abort();
      apply();
      onReady();
    }
  };
  void early?.then((isDrawable) => {
    if (isDrawable && !over.signal.aborted) {
      device.setSession(active);
      onReady();
    }
  });
  bootExchange(client, active).then(
    (opened) => settle(() => adopt(active, opened)),
    (error: unknown) =>
      settle(() =>
        isTokenRefused(error) ? leaveSession(client, device) : device.setSession(active),
      ),
  );
  return () => over.abort();
}

function useBoot({ client, device, adopt, early }: Resumption): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    device.readAccounts();
    const active = device.storage.loadSession();
    if (!client || !active) {
      // oxlint-disable-next-line react-compiler/set-state-in-effect -- storage is read after mount only, so the first client render matches the prerendered shell.
      setReady(true);
      return undefined;
    }
    return boot(active, { client, device, adopt, early }, () => setReady(true));
  }, [client, device, adopt, early]);

  return ready;
}

/** Keeps the account in use signed in without asking the person: its access
 * token buys a session when the app starts, and another at each 401. True once
 * the start is settled. The device is read after mount only, so the first
 * render matches a prerendered page. */
export function useResumedSession(resumption: Resumption): boolean {
  useSilentRefresh(resumption);
  return useBoot(resumption);
}
