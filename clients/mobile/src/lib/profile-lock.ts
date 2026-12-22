import {
  canStoreBiometricPin,
  deletePinBehindBiometrics,
  isBiometricLockEnabled,
  isBiometricUnlockEnabled,
  passBiometricLock,
  savePinBehindBiometrics,
  setBiometricLockEnabled,
  setBiometricUnlockEnabled,
} from './storage';

/** How many digits a profile's PIN has. */
export const PIN_LENGTH = 4;

/** A signed-in profile, as this phone locks it. */
export interface LockedProfile {
  serverUrl: string;
  userId: string;
  hasPin: boolean;
}

/** Whether biometrics open the profile here: in place of the pad with a PIN,
 *  and as its only lock without one. */
export function isBiometricOn({ serverUrl, userId, hasPin }: LockedProfile): Promise<boolean> {
  return hasPin
    ? isBiometricUnlockEnabled(serverUrl, userId)
    : isBiometricLockEnabled(serverUrl, userId);
}

/** Requires biometrics to open a profile without a PIN, once they pass
 *  `prompt`. False leaves it unlocked, so a phone that cannot pass never locks
 *  its owner out. */
export async function lockWithBiometrics(
  { serverUrl, userId }: LockedProfile,
  prompt: string,
): Promise<boolean> {
  const locked =
    (await setBiometricLockEnabled(serverUrl, userId, true)) &&
    (await passBiometricLock(serverUrl, userId, prompt));
  if (!locked) {
    await setBiometricLockEnabled(serverUrl, userId, false);
  }
  return locked;
}

/** Puts `pin` behind biometrics so they open the profile in place of the pad.
 *  False when the phone cannot keep it. */
export async function unlockWithBiometrics(
  { serverUrl, userId }: LockedProfile,
  pin: string,
): Promise<boolean> {
  const kept = await savePinBehindBiometrics(serverUrl, userId, pin);
  if (kept) {
    await setBiometricUnlockEnabled(serverUrl, userId, true);
  }
  return kept;
}

/** Follows a PIN the server just took: a profile that had none trades its own
 *  biometric lock for it, and with `biometric` on the PIN goes behind them. */
export async function followNewPin(
  { serverUrl, userId, hasPin }: LockedProfile,
  { pin, biometric }: { pin: string; biometric: boolean },
): Promise<void> {
  if (!hasPin && biometric) {
    await setBiometricUnlockEnabled(serverUrl, userId, true);
  }
  if (!hasPin) {
    await setBiometricLockEnabled(serverUrl, userId, false);
  }
  if (biometric && canStoreBiometricPin()) {
    await savePinBehindBiometrics(serverUrl, userId, pin);
  }
}

export async function stopBiometrics({ serverUrl, userId, hasPin }: LockedProfile): Promise<void> {
  if (hasPin) {
    await setBiometricUnlockEnabled(serverUrl, userId, false);
    await deletePinBehindBiometrics(serverUrl, userId);
  } else {
    await setBiometricLockEnabled(serverUrl, userId, false);
  }
}
