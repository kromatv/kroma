import { apiErrorText, type KromaClient } from '@kromatv/client';
import type { User } from '@kromatv/client/accounts';
import type { PinCall } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import {
  followNewPin,
  type LockedProfile,
  lockWithBiometrics,
  unlockWithBiometrics,
} from '#mobile/lib/profile-lock';
import { deletePinBehindBiometrics } from '#mobile/lib/storage';
import { askAgain, type NextView, showFailure, showSaved } from './lock-view';

export interface LockDeps {
  profile: LockedProfile;
  accounts: Pick<KromaClient['accounts'], 'setPin' | 'clearPin' | 'verifyPin'>;
  t: Translate;
  biometric: boolean;
  setBiometric: (on: boolean) => void;
  setUser: (user: User) => void;
}

async function savePin(deps: LockDeps, pin: string, current?: string): Promise<NextView> {
  const { profile, accounts, biometric, t } = deps;
  try {
    const { user } = await accounts.setPin(pin, current);
    deps.setUser(user);
    await followNewPin(profile, { pin, biometric });
    return showSaved;
  } catch (error) {
    return showFailure(apiErrorText(error, t('account.saveFailed')));
  }
}

async function removePin({ profile, accounts, setUser, t }: LockDeps, pin: string) {
  try {
    const { user } = await accounts.clearPin(pin);
    setUser(user);
    await deletePinBehindBiometrics(profile.serverUrl, profile.userId);
    return showSaved;
  } catch (error) {
    return askAgain(apiErrorText(error, t('auth.pinIncorrect')));
  }
}

async function unlockByFace({ profile, accounts, setBiometric, t }: LockDeps, pin: string) {
  try {
    await accounts.verifyPin(pin);
    if (!(await unlockWithBiometrics(profile, pin))) {
      return showFailure(t('account.saveFailed'));
    }
    setBiometric(true);
    return showSaved;
  } catch (error) {
    return askAgain(apiErrorText(error, t('auth.pinIncorrect')));
  }
}

/** Does what a typed PIN was asked for, and says what the page shows next. */
export function spendPin(deps: LockDeps, call: PinCall): Promise<NextView> {
  if (call.kind === 'save') {
    return savePin(deps, call.pin, call.current);
  }
  return call.kind === 'remove' ? removePin(deps, call.pin) : unlockByFace(deps, call.pin);
}

/** Locks a profile without a PIN behind biometrics, asked for on the spot. */
export async function lockByFace({ profile, setBiometric, t }: LockDeps): Promise<NextView> {
  if (!(await lockWithBiometrics(profile, t('auth.faceUnlock')))) {
    return showFailure(t('account.saveFailed'));
  }
  setBiometric(true);
  return showSaved;
}
