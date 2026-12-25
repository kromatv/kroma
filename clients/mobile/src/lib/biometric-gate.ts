// SessionProvider mounts above I18nProvider, so the prompt's language is the device's.

import { createTranslator, DEFAULT_LOCALE, normalizeLocale } from '@kromatv/core';
import { getLocales } from 'expo-localization';
import { isBiometricLockEnabled, type MobileAccount, passBiometricLock } from './storage';

/** True when the profile may open: PIN-locked profiles pass (the server gates
 * them), unlocked ones pass, and biometric-locked ones only after the system
 * prompt (labelled `prompt`) succeeds. */
export async function passProfileBiometricGate(
  account: MobileAccount,
  prompt: string,
): Promise<boolean> {
  if (account.user.hasPin) {
    return true;
  }
  if (!(await isBiometricLockEnabled(account.serverUrl, account.user.id))) {
    return true;
  }
  return passBiometricLock(account.serverUrl, account.user.id, prompt);
}

/** The same gate for the cold-start resume, with the prompt translated from
 * the device locale. */
export function passBootBiometricGate(account: MobileAccount): Promise<boolean> {
  const locale =
    getLocales()
      .map((l) => normalizeLocale(l.languageTag))
      .find((l) => l !== null) ?? DEFAULT_LOCALE;
  return passProfileBiometricGate(account, createTranslator(locale)('auth.faceUnlock'));
}
