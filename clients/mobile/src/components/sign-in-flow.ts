import { apiErrorBody, apiErrorText, KromaApiError } from '@kromatv/client';
import type { User } from '@kromatv/client/accounts';
import type { Translate } from '@kromatv/i18n';
import { passProfileBiometricGate } from '#mobile/lib/biometric-gate';
import { ownerOf } from '#mobile/lib/offline/account-folder';
import {
  checkOfflinePin,
  keepOfflinePin,
  knowsOfflinePin,
  type PinVerdict,
} from '#mobile/lib/offline/offline-pin';
import { isUnreachable } from '#mobile/lib/offline/reach';
import type { AuthSession } from '#mobile/lib/session';
import {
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
  | { kind: 'password'; username: string; avatarUrl: User['avatarUrl'] }
  | { kind: 'form' };

/** Everything the flow needs from the screen: the session and its setters. */
export interface EnterSavedDeps {
  session: Pick<
    AuthSession,
    'switchAccount' | 'openKept' | 'relockAccount' | 'forgetAccount' | 'selectServer'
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

interface Typed {
  account: MobileAccount;
  pin: string;
}

const isOffline = (deps: EnterSavedDeps, { serverUrl }: MobileAccount) =>
  deps.online(serverUrl) === false;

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

function refuse(deps: EnterSavedDeps, why: string): void {
  deps.setBusy(null);
  deps.setPin('');
  deps.setError(why);
}

function keepTypedPin({ account, pin }: Typed): void {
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
    avatarUrl: account.user.avatarUrl,
  });
  refuse(deps, deps.t('auth.sessionExpiredHint'));
}

async function openNow(deps: EnterSavedDeps, account: MobileAccount, pin?: string): Promise<void> {
  await deps.session.openKept(account, pin);
  deps.enterApp();
}

async function unlock(deps: EnterSavedDeps, account: MobileAccount): Promise<void> {
  const owner = ownerOf(account);
  const vaulted = await vaultedPin(deps, account);
  if (vaulted !== null && (await checkOfflinePin(owner, vaulted)) !== 'mismatch') {
    await openNow(deps, account, vaulted);
  } else if (isOffline(deps, account) && !(await knowsOfflinePin(owner))) {
    refuse(deps, deps.t('offline.pinNeedsServer'));
  } else {
    showPad(deps, account);
  }
}

const withoutServer = ({ t }: EnterSavedDeps, verdict: PinVerdict) =>
  t(verdict === 'mismatch' ? 'auth.pinIncorrect' : 'offline.pinNeedsServer');

function whyNot(deps: EnterSavedDeps, error: unknown, verdict: PinVerdict): string {
  if (isUnreachable(error)) {
    return withoutServer(deps, verdict);
  }
  return error instanceof KromaApiError
    ? apiErrorText(error, deps.t('auth.pinIncorrect'))
    : deps.t('auth.loginFailed');
}

async function askServer(deps: EnterSavedDeps, typed: Typed, verdict: PinVerdict): Promise<void> {
  try {
    await deps.session.switchAccount(typed.account, typed.pin);
  } catch (error) {
    if (apiErrorBody(error).tokenInvalid) {
      fallBackToPassword(deps, typed.account);
    } else {
      refuse(deps, whyNot(deps, error, verdict));
    }
    return;
  }
  keepTypedPin(typed);
  deps.enterApp();
}

async function checkTypedPin(deps: EnterSavedDeps, typed: Typed): Promise<void> {
  const { account, pin } = typed;
  const verdict = await checkOfflinePin(ownerOf(account), pin);
  if (verdict === 'match') {
    keepTypedPin(typed);
    await openNow(deps, account, pin);
  } else if (isOffline(deps, account)) {
    refuse(deps, withoutServer(deps, verdict));
  } else {
    await askServer(deps, typed, verdict);
  }
}

/** Opens a remembered profile on what the phone kept of it, behind its device
 *  lock and its PIN. The server signs it in meanwhile, and is waited for only
 *  to check a PIN that the phone does not know. */
export async function enterSavedAccount(
  deps: EnterSavedDeps,
  account: MobileAccount,
  withPin?: string,
): Promise<void> {
  deps.setBusy(withPin === undefined ? keyOf(account) : 'pin');
  deps.setError(null);
  if (withPin !== undefined) {
    await checkTypedPin(deps, { account, pin: withPin });
    return;
  }
  // The server keeps its PIN check on the credential, so a gate reached by a cold start still
  // holds a verified token: it is relocked before it is spent.
  if (!isOffline(deps, account)) {
    void deps.session.relockAccount(account).catch(() => undefined);
  }
  if (!(await passProfileBiometricGate(account, deps.t('auth.faceUnlock')))) {
    deps.setBusy(null);
  } else if (account.user.hasPin) {
    await unlock(deps, account);
  } else {
    await openNow(deps, account);
  }
}
