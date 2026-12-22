import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-secure-store', async () => (await import('./keychain.fixture')).secureStore);

import { keychain, resetKeychain } from './keychain.fixture';
import {
  followNewPin,
  isBiometricOn,
  lockWithBiometrics,
  stopBiometrics,
  unlockWithBiometrics,
} from './profile-lock';
import {
  isBiometricLockEnabled,
  isBiometricUnlockEnabled,
  readPinBehindBiometrics,
  setBiometricUnlockEnabled,
} from './storage';

const URL = 'https://attic';
const OPEN = { serverUrl: URL, userId: 'u1', hasPin: false };
const PINNED = { ...OPEN, hasPin: true };

const locked = () => isBiometricLockEnabled(URL, 'u1');
const unlocks = () => isBiometricUnlockEnabled(URL, 'u1');
const vaulted = () => readPinBehindBiometrics(URL, 'u1', 'Unlock');

beforeEach(resetKeychain);

describe('biometrics on a profile without a PIN', () => {
  it('lock it once they passed the prompt', async () => {
    expect(await lockWithBiometrics(OPEN, 'Unlock')).toBe(true);

    expect(await isBiometricOn(OPEN)).toBe(true);
  });

  it('leave it open when the prompt is refused', async () => {
    keychain.passes = false;

    expect(await lockWithBiometrics(OPEN, 'Unlock')).toBe(false);

    expect(await locked()).toBe(false);
  });

  it('leave it open on a phone that has none enrolled', async () => {
    keychain.biometrics = false;

    expect(await lockWithBiometrics(OPEN, 'Unlock')).toBe(false);

    expect(await isBiometricOn(OPEN)).toBe(false);
  });

  it('stop locking it when they are turned off', async () => {
    await lockWithBiometrics(OPEN, 'Unlock');

    await stopBiometrics(OPEN);

    expect(await locked()).toBe(false);
    expect(await unlocks()).toBe(true);
  });
});

describe('biometrics on a profile with a PIN', () => {
  it('hold the PIN and open the profile in its place', async () => {
    await setBiometricUnlockEnabled(URL, 'u1', false);

    expect(await unlockWithBiometrics(PINNED, '1234')).toBe(true);

    expect(await isBiometricOn(PINNED)).toBe(true);
    expect(await vaulted()).toBe('1234');
  });

  it('stay off when the phone cannot keep the PIN', async () => {
    await setBiometricUnlockEnabled(URL, 'u1', false);
    keychain.biometrics = false;

    expect(await unlockWithBiometrics(PINNED, '1234')).toBe(false);

    expect(await isBiometricOn(PINNED)).toBe(false);
  });

  it('forget the PIN when they are turned off', async () => {
    await unlockWithBiometrics(PINNED, '1234');

    await stopBiometrics(PINNED);

    expect(await vaulted()).toBeNull();
    expect(await isBiometricOn(PINNED)).toBe(false);
  });
});

describe('a PIN the server just took', () => {
  it('takes over from the biometric lock the profile had without one', async () => {
    await setBiometricUnlockEnabled(URL, 'u1', false);
    await lockWithBiometrics(OPEN, 'Unlock');

    await followNewPin(OPEN, { pin: '1234', biometric: true });

    expect(await locked()).toBe(false);
    expect(await unlocks()).toBe(true);
    expect(await vaulted()).toBe('1234');
  });

  it('replaces the one behind biometrics', async () => {
    await unlockWithBiometrics(PINNED, '1111');

    await followNewPin(PINNED, { pin: '2222', biometric: true });

    expect(await vaulted()).toBe('2222');
  });

  it('stays out of the keychain while biometrics are off', async () => {
    await setBiometricUnlockEnabled(URL, 'u1', false);

    await followNewPin(PINNED, { pin: '1234', biometric: false });

    expect(await vaulted()).toBeNull();
    expect(await unlocks()).toBe(false);
  });

  it('leaves the choice about biometrics alone on a first PIN without them', async () => {
    await setBiometricUnlockEnabled(URL, 'u1', false);

    await followNewPin(OPEN, { pin: '1234', biometric: false });

    expect(await unlocks()).toBe(false);
  });
});
