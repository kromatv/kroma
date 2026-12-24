// Cold start: restore the saved servers and remembered accounts, then decide
// whether this launch may silently re-enter the last active profile.

import { apiErrorBody, KromaApiError, type KromaClient } from '@kromatv/client';
import { normalizeServerUrl } from '@kromatv/client/accounts';
import { useEffect } from 'react';
import { z } from 'zod';
import { passBootBiometricGate } from '#mobile/lib/biometric-gate';
import { sweepAccountFolders } from '#mobile/lib/offline/account-folder';
import { loadAccounts, loadActive, loadServers, type MobileAccount } from '#mobile/lib/storage';
import { entryOf, type SessionEntry } from './session-entry';
import { type AccountStore, type ServerStore, sameAccount } from './stores';

interface BootDeps {
  accounts: AccountStore;
  servers: ServerStore;
  makeClient(serverUrl: string): KromaClient;
  enterSession(entry: SessionEntry): void;
  enterOffline(account: MobileAccount): Promise<void>;
  setServerUrl(url: string | null): void;
  setSignedOut(): void;
}

// True once the component unmounted; every `await` must re-check it.
type Cancelled = () => boolean;

const PinGate = z.object({ pinRequired: z.literal(true) });

// A PIN-locked profile answers 401 with `{ pinRequired: true }`, which must
// NOT be treated as a dead credential.
function isPinGated(err: unknown): boolean {
  return err instanceof KromaApiError && PinGate.safeParse(err.body).success;
}

function isRevoked(err: unknown): boolean {
  if (!(err instanceof KromaApiError) || isPinGated(err)) {
    return false;
  }
  return err.status === 401 || apiErrorBody(err).tokenInvalid === true;
}

function isUnreachable(err: unknown): boolean {
  return !(err instanceof KromaApiError) || err.status >= 500;
}

const RESUME_DEADLINE_MS = 5000;

async function withinDeadline<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TypeError('resume timed out')), RESUME_DEADLINE_MS);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

// __DEV__-gated so release builds never bake in the .env.local rig.
function devServer(): string | undefined {
  return __DEV__ ? process.env.EXPO_PUBLIC_KROMA_SERVER : undefined;
}

// Mirrors the TV preview auth: dev-only auto sign-in on a fresh app.
async function devAutoLogin(deps: BootDeps, cancelled: Cancelled): Promise<boolean> {
  const server = devServer();
  const devLogin = __DEV__ ? process.env.EXPO_PUBLIC_KROMA_DEV_LOGIN : undefined;
  if (!server || !devLogin) {
    return false;
  }
  try {
    const url = normalizeServerUrl(server);
    const [identifier, password] = devLogin.split(':');
    const result = await deps.makeClient(url).accounts.login(identifier ?? '', password ?? '');
    if (cancelled()) {
      return true;
    }
    deps.enterSession(entryOf(url, result));
    return true;
  } catch {
    return false;
  }
}

// A revoked credential is dropped; any other failure keeps the account so the
// next launch can retry. A PIN-gated 401 is not a revocation.
function onResumeFailed(deps: BootDeps, account: MobileAccount, err: unknown): void {
  if (isPinGated(err)) {
    // The gate learned this profile is PIN-locked; reflect it on the stored
    // account (its cached user may predate the PIN).
    deps.accounts.persist(
      deps.accounts.ref.current.map((a) =>
        sameAccount(a, account.serverUrl, account.user.id)
          ? { ...a, user: { ...a.user, hasPin: true } }
          : a,
      ),
    );
  } else if (isRevoked(err)) {
    deps.accounts.forget(account.serverUrl, account.user.id);
  }
}

function enterOffline(deps: BootDeps, account: MobileAccount, err: unknown): boolean {
  if (!isUnreachable(err)) {
    return false;
  }
  void deps.enterOffline(account);
  return true;
}

function staySignedOut(deps: BootDeps, serverUrl: string | null): void {
  deps.setServerUrl(serverUrl);
  deps.setSignedOut();
}

async function resumeAccount(
  deps: BootDeps,
  account: MobileAccount,
  cancelled: Cancelled,
): Promise<void> {
  const { serverUrl: url, accessToken } = account;
  try {
    const { token, user, mediaTicket } = await withinDeadline(
      deps.makeClient(url).accounts.exchangeToken(accessToken),
    );
    if (!cancelled()) {
      deps.enterSession({ url, accessToken, token, user, mediaTicket });
    }
  } catch (error) {
    if (cancelled() || enterOffline(deps, account, error)) {
      return;
    }
    staySignedOut(deps, url);
    onResumeFailed(deps, account, error);
  }
}

// Standalone Face ID / Touch ID lock (no server PIN): a cold start may not
// silently resume into the locked profile; failing the biometric check lands
// on the profile gate instead.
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
    await resumeAccount(deps, account, cancelled);
  } else {
    staySignedOut(deps, account.serverUrl);
  }
}

async function restore(deps: BootDeps, cancelled: Cancelled): Promise<void> {
  const [servers, accounts, active] = await Promise.all([
    loadServers(),
    loadAccounts(),
    loadActive(),
  ]);
  if (cancelled()) {
    return;
  }
  deps.servers.hydrate(servers);
  deps.accounts.hydrate(accounts);
  void sweepAccountFolders(accounts);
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
