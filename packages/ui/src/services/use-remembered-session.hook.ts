import type { KromaClient } from '@kromatv/client';
import type { AccountStorage, StoredSession, UserId } from '@kromatv/client/accounts';
import { type Dispatch, type SetStateAction, useMemo, useState } from 'react';
import { useAccountStorage } from './account-storage.hook';

interface Held {
  session: StoredSession | null;
  accounts: StoredSession[];
}

/** What changes the session in use and the accounts of this device: the store
 * is written and the screen follows it. */
export interface DeviceSession {
  storage: AccountStorage;
  setSession: Dispatch<SetStateAction<StoredSession | null>>;
  readAccounts: () => void;
  remember: (session: StoredSession) => void;
  leave: () => void;
  forget: (userId: UserId, serverUrl?: string) => void;
  signOutOf: (client: KromaClient | null, gone: (session: StoredSession) => boolean) => void;
}

const nothingRead = (): Held => ({ session: null, accounts: [] });

/** What the device holds. Starts {@link useRememberedSession} from it, on an
 * app that no server prerenders. */
export function heldOnDevice(storage: AccountStorage): Held {
  return { session: storage.loadSession(), accounts: storage.loadAccounts() };
}

function signedOutOf(
  client: KromaClient | null,
  gone: (session: StoredSession) => boolean,
): (current: StoredSession | null) => StoredSession | null {
  return (current) => {
    if (!current || !gone(current)) {
      return current;
    }
    client?.setAuthToken();
    return null;
  };
}

function deviceSession(
  storage: AccountStorage,
  setSession: DeviceSession['setSession'],
  setAccounts: (accounts: StoredSession[]) => void,
): DeviceSession {
  const readAccounts = () => setAccounts(storage.loadAccounts());
  return {
    storage,
    setSession,
    readAccounts,
    remember(next) {
      storage.saveSession(next);
      setSession(next);
      readAccounts();
    },
    leave() {
      storage.clearSession();
      setSession(null);
      readAccounts();
    },
    forget(userId, serverUrl) {
      storage.forgetAccount(userId, serverUrl);
      readAccounts();
    },
    signOutOf: (client, gone) => setSession(signedOutOf(client, gone)),
  };
}

/** The session in use and the accounts remembered on this device. Empty until
 * the caller reads the device, unless `start` says what to begin with. */
export function useRememberedSession(start: (storage: AccountStorage) => Held = nothingRead) {
  const storage = useAccountStorage();
  const [held] = useState(() => start(storage));
  const [session, setSession] = useState(held.session);
  const [accounts, setAccounts] = useState(held.accounts);
  const device = useMemo(() => deviceSession(storage, setSession, setAccounts), [storage]);
  return { session, accounts, device };
}
