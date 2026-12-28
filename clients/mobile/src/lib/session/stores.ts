// The refs are written outside the `setState` updater: StrictMode runs an updater twice, and it
// would write the keychain twice.

import { useCallback, useRef, useState } from 'react';
import { sameProfile } from '#mobile/lib/same-profile';
import {
  type MobileAccount,
  type ProfilePointer,
  type ServerEntry,
  saveAccounts,
  saveRemoved,
  saveServers,
} from '#mobile/lib/storage';

/** Same remembered profile? Account identity is (server, user): the same
 * person on two servers is two accounts, and one server can hold several
 * profiles. */
export function sameAccount(
  a: { serverUrl: string; user: { id: string } },
  serverUrl: string,
  userId: string,
): boolean {
  return a.serverUrl === serverUrl && a.user.id === userId;
}

export interface AccountStore {
  accounts: MobileAccount[];
  ref: React.RefObject<MobileAccount[]>;
  persist: (next: MobileAccount[]) => void;
  hydrate: (stored: MobileAccount[]) => void;
  forget: (serverUrl: string, userId: string) => void;
}

export function useAccountStore(): AccountStore {
  const [accounts, setAccounts] = useState<MobileAccount[]>([]);
  const ref = useRef<MobileAccount[]>([]);

  const persist = useCallback((next: MobileAccount[]) => {
    ref.current = next;
    setAccounts(next);
    void saveAccounts(next);
  }, []);

  const hydrate = (stored: MobileAccount[]) => {
    ref.current = stored;
    setAccounts(stored);
  };

  const forget = (serverUrl: string, userId: string) => {
    persist(ref.current.filter((a) => !sameAccount(a, serverUrl, userId)));
  };

  return { accounts, ref, persist, hydrate, forget };
}

export interface ServerStore {
  servers: ServerEntry[];
  ref: React.RefObject<ServerEntry[]>;
  persist: (next: ServerEntry[]) => void;
  hydrate: (stored: ServerEntry[]) => void;
  touch: (url: string, name?: string) => void;
  rename: (url: string, name: string) => void;
  forget: (url: string) => void;
}

export function useServerStore(): ServerStore {
  const [servers, setServers] = useState<ServerEntry[]>([]);
  const ref = useRef<ServerEntry[]>([]);

  const persist = useCallback((next: ServerEntry[]) => {
    ref.current = next;
    setServers(next);
    void saveServers(next);
  }, []);

  const hydrate = (stored: ServerEntry[]) => {
    ref.current = stored;
    setServers(stored);
  };

  const touch = (url: string, name?: string) => {
    const prev = ref.current;
    const known = prev.find((s) => s.url === url);
    persist([
      { url, name: name ?? known?.name, lastUsedAt: Date.now() },
      ...prev.filter((s) => s.url !== url),
    ]);
  };

  const rename = useCallback(
    (url: string, name: string) => {
      const prev = ref.current;
      // This runs on every health probe, and a write redraws the tree.
      if (!prev.some((s) => s.url === url && s.name !== name)) {
        return;
      }
      persist(prev.map((s) => (s.url === url ? { ...s, name } : s)));
    },
    [persist],
  );

  const forget = (url: string) => {
    persist(ref.current.filter((s) => s.url !== url));
  };

  return { servers, ref, persist, hydrate, touch, rename, forget };
}

/** The profiles taken off this phone's picker. Their server may still offer
 *  them there: a Kids profile, or one of the profiles it lists. */
export interface RemovedStore {
  removed: ProfilePointer[];
  hydrate: (stored: ProfilePointer[]) => void;
  add: (profile: ProfilePointer) => void;
  /** Puts the ones of a server back. */
  restore: (serverUrl: string) => void;
}

export function useRemovedStore(): RemovedStore {
  const [removed, setRemoved] = useState<ProfilePointer[]>([]);
  const ref = useRef<ProfilePointer[]>([]);

  const hydrate = (stored: ProfilePointer[]) => {
    ref.current = stored;
    setRemoved(stored);
  };

  const persist = (next: ProfilePointer[]) => {
    hydrate(next);
    void saveRemoved(next);
  };

  const add = (profile: ProfilePointer) => {
    const others = ref.current.filter((p) => !sameProfile(p, profile));
    persist([...others, profile]);
  };

  const restore = (serverUrl: string) => {
    const others = ref.current.filter((p) => p.serverUrl !== serverUrl);
    if (others.length < ref.current.length) {
      persist(others);
    }
  };

  return { removed, hydrate, add, restore };
}
