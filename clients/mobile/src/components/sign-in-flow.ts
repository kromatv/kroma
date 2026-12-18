// Entering a REMEMBERED profile from the gate: stored device token first, then
// (in order) the standalone Face ID lock, the biometric PIN vault, the PIN pad
// and finally that profile's password. With its server out of reach, the
// profile opens on what the phone kept, its PIN checked on the phone. Kept out
// of sign-in.component.tsx so the screen stays state + presentation wiring.

import { apiErrorText, KromaApiError } from '@kromatv/client';
import type { Translate } from '@kromatv/i18n';
import { z } from 'zod';
import { passProfileBiometricGate } from '#mobile/lib/biometric-gate';
import { ownerOf } from '#mobile/lib/offline/account-folder';
import { checkOfflinePin, keepOfflinePin, knowsOfflinePin } from '#mobile/lib/offline/offline-pin';
import { isUnreachable } from '#mobile/lib/offline/reach';
import type { AuthSession } from '#mobile/lib/session';
import {
  deletePinBehindBiometrics,
  isBiometricUnlockEnabled,
  type MobileAccount,
  readPinBehindBiometrics,
  savePinBehindBiometrics,
} from '#mobile/lib/storage';
import { keyOf } from './sign-in-hooks';

export type Phase =
  | { kind: 'gate' }
  | { kind: 'server' }
  | { kind: 'pin'; account: MobileAccount }
  | { kind: 'password'; username: string; avatarUrl: string | null }
  | { kind: 'form' };

/** Everything the flow needs from the screen: the session and its setters. */
export interface EnterSavedDeps {
  session: Pick<
    AuthSession,
    'switchAccount' | 'enterOffline' | 'relockAccount' | 'forgetAccount' | 'selectServer'
  >;
  t: Translate;
  /** Whether a server answered the gate's probe; undefined while it is asked. */
  online(serverUrl: string): boolean | undefined;
  enterApp(): void;
  setBusy(busy: string | null): void;
  setError(error: string | null): void;
  setPin(pin: string): void;
  setPhase(phase: Phase): void;
}

const PinGate = z.object({ pinRequired: z.literal(true) });

interface Attempt {
  account: MobileAccount;
  withPin?: string;
}

async function vaultedPin(deps: EnterSavedDeps, account: MobileAccount): Promise<string | null> {
  const { serverUrl, user } = account;
  if (!(await isBiometricUnlockEnabled(serverUrl, user.id))) {
    return null;
  }
  return readPinBehindBiometrics(serverUrl, user.id, deps.t('auth.faceUnlock'));
}

function showPad(deps: EnterSavedDeps, account: MobileAccount): void {
  deps.setBusy(null);
  deps.setPin('');
  deps.setPhase({ kind: 'pin', account });
}

async function askForPin(deps: EnterSavedDeps, account: MobileAccount): Promise<void> {
  const stored = await vaultedPin(deps, account);
  if (stored) {
    try {
      await deps.session.switchAccount(account, stored);
      void keepOfflinePin(ownerOf(account), stored);
      deps.enterApp();
      return;
    } catch {
      // The PIN changed since it was stored: drop it, ask on the pad.
      void deletePinBehindBiometrics(account.serverUrl, account.user.id);
    }
  }
  showPad(deps, account);
}

// A PIN typed on the pad worked: keep it for the server being out of reach, and
// behind Face ID for next time (unless biometric unlock is turned off in the
// profile-lock settings).
function keepTypedPin(account: MobileAccount, pin: string): void {
  const { serverUrl, user } = account;
  void keepOfflinePin(ownerOf(account), pin);
  void isBiometricUnlockEnabled(serverUrl, user.id).then(
    (enabled) => enabled && savePinBehindBiometrics(serverUrl, user.id, pin),
  );
}

function fallBackToPassword(deps: EnterSavedDeps, account: MobileAccount): void {
  deps.session.forgetAccount(account);
  deps.session.selectServer(account.serverUrl);
  deps.setPhase({
    kind: 'password',
    username: account.user.username,
    avatarUrl: account.user.avatarUrl ?? null,
  });
  deps.setError(deps.t('auth.sessionExpiredHint'));
}

async function openOffline(
  deps: EnterSavedDeps,
  account: MobileAccount,
  pin?: string,
): Promise<void> {
  await deps.session.enterOffline(account, pin);
  deps.enterApp();
}

async function checkTypedPin(
  deps: EnterSavedDeps,
  account: MobileAccount,
  pin: string,
): Promise<void> {
  const verdict = await checkOfflinePin(ownerOf(account), pin);
  if (verdict === 'match') {
    await openOffline(deps, account, pin);
    return;
  }
  deps.setBusy(null);
  deps.setPin('');
  deps.setError(deps.t(verdict === 'mismatch' ? 'auth.pinIncorrect' : 'offline.pinNeedsServer'));
}

async function unlockWithoutServer(deps: EnterSavedDeps, account: MobileAccount): Promise<void> {
  const owner = ownerOf(account);
  const vaulted = await vaultedPin(deps, account);
  if (vaulted !== null && (await checkOfflinePin(owner, vaulted)) !== 'mismatch') {
    await openOffline(deps, account, vaulted);
    return;
  }
  if (await knowsOfflinePin(owner)) {
    showPad(deps, account);
    return;
  }
  deps.setBusy(null);
  deps.setError(deps.t('offline.pinNeedsServer'));
}

async function enterWithoutServer(
  deps: EnterSavedDeps,
  { account, withPin }: Attempt,
): Promise<void> {
  if (!account.user.hasPin) {
    await openOffline(deps, account);
  } else if (withPin === undefined) {
    await unlockWithoutServer(deps, account);
  } else {
    await checkTypedPin(deps, account, withPin);
  }
}

async function afterRefusal(
  deps: EnterSavedDeps,
  { account, withPin }: Attempt,
  err: KromaApiError,
): Promise<void> {
  if (PinGate.safeParse(err.body).success) {
    await askForPin(deps, account);
    return;
  }
  deps.setBusy(null);
  if (withPin === undefined) {
    fallBackToPassword(deps, account);
    return;
  }
  // Wrong or locked PIN: the server message is localized; stay on the pad.
  deps.setPin('');
  deps.setError(apiErrorText(err, deps.t('auth.pinIncorrect')));
}

async function enterWithServer(deps: EnterSavedDeps, attempt: Attempt): Promise<void> {
  const { account, withPin } = attempt;
  try {
    await deps.session.switchAccount(account, withPin);
  } catch (err) {
    if (isUnreachable(err)) {
      await enterWithoutServer(deps, attempt);
    } else if (err instanceof KromaApiError) {
      await afterRefusal(deps, attempt, err);
    } else {
      deps.setBusy(null);
      deps.setError(deps.t('auth.loginFailed'));
    }
    return;
  }
  if (withPin !== undefined) {
    keepTypedPin(account, withPin);
  }
  deps.enterApp();
}

export async function enterSavedAccount(
  deps: EnterSavedDeps,
  account: MobileAccount,
  withPin?: string,
): Promise<void> {
  deps.setBusy(withPin === undefined ? keyOf(account) : 'pin');
  deps.setError(null);
  const offline = deps.online(account.serverUrl) === false;
  // The server keeps its PIN check on the credential, not on the session, and
  // only "switch profile" hands it back - so a gate reached any other way (a
  // cold start that could not resume, a failed device lock, a dropped
  // connection) still held a verified token and let one tap straight in. Being
  // on the gate IS the profile having been left, so the credential is relocked
  // before it is spent. Best-effort: a server that cannot be asked cannot
  // complete the exchange below either.
  if (withPin === undefined && !offline) {
    await deps.session.relockAccount(account).catch(() => undefined);
  }
  // PIN-less profiles may carry a device Face ID lock; it must pass first.
  if (!(await passProfileBiometricGate(account, deps.t('auth.faceUnlock')))) {
    deps.setBusy(null);
    return;
  }
  await (offline ? enterWithoutServer : enterWithServer)(deps, { account, withPin });
}
