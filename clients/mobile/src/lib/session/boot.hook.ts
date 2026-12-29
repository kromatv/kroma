import type { KromaClient } from '@kromatv/client';
import { normalizeServerUrl } from '@kromatv/client/accounts';
import { useEffect } from 'react';
import { passBootBiometricGate } from '#mobile/lib/biometric-gate';
import { sweepAccountFolders } from '#mobile/lib/offline/account-folder';
import { onceReadable } from '#mobile/lib/once-readable';
import {
  loadAccounts,
  loadActive,
  loadRemoved,
  loadServers,
  type MobileAccount,
  type ProfilePointer,
  type ServerEntry,
} from '#mobile/lib/storage';
import { entryOf, type SessionEntry } from './session-entry';
import { type AccountStore, type RemovedStore, type ServerStore, sameAccount } from './stores';

interface BootDeps {
  accounts: AccountStore;
  servers: ServerStore;
  removed: RemovedStore;
  makeClient(serverUrl: string): KromaClient;
  enterSession(entry: SessionEntry): void;
  openKept(account: MobileAccount): Promise<void>;
  setServerUrl(url: string | null): void;
  setSignedOut(): void;
}

type Cancelled = () => boolean;

// Gated on __DEV__, so a release never carries the values of .env.local.
function devServer(): string | undefined {
  return __DEV__ ? process.env.EXPO_PUBLIC_KROMA_SERVER : undefined;
}

async function devAutoLogin(deps: BootDeps, cancelled: Cancelled): Promise<boolean> {
  const server = devServer();
  const devLogin = __DEV__ ? process.env.EXPO_PUBLIC_KROMA_DEV_LOGIN : undefined;
  if (!server || !devLogin) {
    return false;
  }
  try {
    const url = normalizeServerUrl(server);
    const identifier = devLogin.replace(/:.*/s, '');
    const [password = ''] = devLogin.split(':').slice(1);
    const result = await deps.makeClient(url).accounts.login(identifier, password);
    if (cancelled()) {
      return true;
    }
    deps.enterSession(entryOf(url, result));
    return true;
  } catch {
    return false;
  }
}

function staySignedOut(deps: BootDeps, serverUrl: string | null): void {
  deps.setServerUrl(serverUrl);
  deps.setSignedOut();
}

// A cold start must not resume into a locked profile.
async function reopenAccount(
  deps: BootDeps,
  account: MobileAccount,
  cancelled: Cancelled,
): Promise<void> {
  const unlocked = await passBootBiometricGate(account);
  if (cancelled()) {
    return;
  }
  if (unlocked) {
    await deps.openKept(account);
  } else {
    staySignedOut(deps, account.serverUrl);
  }
}

interface Remembered {
  servers: ServerEntry[];
  accounts: MobileAccount[];
  removed: ProfilePointer[];
  active: ProfilePointer | null;
}

async function remembered(): Promise<Remembered> {
  const accounts = await loadAccounts();
  const [servers, removed, active] = await Promise.all([
    loadServers(),
    loadRemoved(),
    loadActive(),
  ]);
  return { servers, accounts, removed, active };
}

const NOTHING: Remembered = { servers: [], accounts: [], removed: [], active: null };

function hydrate(deps: BootDeps, kept: Remembered | null): Remembered {
  const held = kept ?? NOTHING;
  deps.servers.hydrate(held.servers);
  deps.accounts.hydrate(held.accounts);
  deps.removed.hydrate(held.removed);
  if (kept) {
    void sweepAccountFolders(kept.accounts);
  }
  return held;
}

async function restore(deps: BootDeps, cancelled: Cancelled): Promise<void> {
  const kept = await onceReadable(remembered);
  if (cancelled()) {
    return;
  }
  const { servers, accounts, active } = hydrate(deps, kept);
  const last = active && accounts.find((a) => sameAccount(a, active.serverUrl, active.userId));
  if (last) {
    await reopenAccount(deps, last, cancelled);
    return;
  }
  if (accounts.length === 0 && (await devAutoLogin(deps, cancelled))) {
    return;
  }
  const dev = devServer();
  staySignedOut(deps, dev ? normalizeServerUrl(dev) : (servers[0]?.url ?? null));
}

export function useBootRestore(deps: BootDeps): void {
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- cold start runs ONCE per mount; re-running it would re-enter a session the user just left
  useEffect(() => {
    let stopped = false;
    void restore(deps, () => stopped);
    return () => {
      stopped = true;
    };
  }, []);
}
