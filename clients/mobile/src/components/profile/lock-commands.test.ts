import { type User, UserId } from '@kromatv/client/accounts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keychain, kept, resetKeychain } from '#mobile/lib/keychain.fixture';
import { type LockDeps, lockByFace, spendPin } from './lock-commands';
import { LOCK_MENU, type LockView } from './lock-view';

vi.mock(
  'expo-secure-store',
  async () => (await import('#mobile/lib/keychain.fixture')).secureStore,
);

const VAULT = 'kroma.mobile.pin.';
const TYPING: LockView = {
  step: { kind: 'current', goal: 'remove' },
  pin: '1111',
  error: null,
  saved: false,
};

const ANA: User = {
  id: UserId.parse('u1'),
  username: 'Ana',
  email: 'ana@kroma.tv',
  permissions: [],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: true,
};

const down = () => Promise.reject(new TypeError('Network request failed'));

function page(over: Partial<LockDeps['accounts']> = {}) {
  const heard: { user: User | null; biometric: boolean } = { user: null, biometric: false };
  const deps: LockDeps = {
    profile: { serverUrl: 'https://attic', userId: 'u1', hasPin: true },
    accounts: {
      setPin: () => Promise.resolve({ user: ANA }),
      clearPin: () => Promise.resolve({ user: { ...ANA, hasPin: false } }),
      verifyPin: () => Promise.resolve(),
      ...over,
    },
    t: (key: string, _vars?: unknown) => key,
    biometric: true,
    setBiometric: (biometric) => Object.assign(heard, { biometric }),
    setUser: (next) => Object.assign(heard, { user: next }),
  };
  return { deps, heard };
}

beforeEach(resetKeychain);

describe('saving a PIN', () => {
  it('goes back to the menu and says so', async () => {
    const { deps, heard } = page();

    const next = await spendPin(deps, { kind: 'save', pin: '2222', current: '1111' });

    expect(next(TYPING)).toEqual({ ...LOCK_MENU, saved: true });
    expect(heard.user?.hasPin).toBe(true);
    expect(kept(VAULT, '2222')).toBe(true);
  });

  it('goes back to the menu with a reason when it fails', async () => {
    const { deps, heard } = page({ setPin: down });

    const next = await spendPin(deps, { kind: 'save', pin: '2222' });

    expect(next(TYPING)).toEqual({ ...LOCK_MENU, error: 'account.saveFailed' });
    expect(heard.user).toBeNull();
  });
});

describe('removing a PIN', () => {
  it('forgets the one behind biometrics', async () => {
    keychain.entries.set(`${VAULT}https___attic.u1`, '1111');
    const { deps, heard } = page();

    const next = await spendPin(deps, { kind: 'remove', pin: '1111' });

    expect(next(TYPING)).toEqual({ ...LOCK_MENU, saved: true });
    expect(heard.user?.hasPin).toBe(false);
    expect(kept(VAULT, '1111')).toBe(false);
  });

  it('asks for the code again when it is refused', async () => {
    const { deps } = page({ clearPin: down });

    const next = await spendPin(deps, { kind: 'remove', pin: '9999' });

    expect(next(TYPING)).toEqual({ ...TYPING, pin: '', error: 'auth.pinIncorrect' });
  });
});

describe('opening a profile by face in place of its PIN', () => {
  it('is on once the PIN is checked and kept', async () => {
    const { deps, heard } = page();

    const next = await spendPin(deps, { kind: 'unlock', pin: '1111' });

    expect(next(TYPING)).toEqual({ ...LOCK_MENU, saved: true });
    expect(heard.biometric).toBe(true);
  });

  it('stays off when the phone cannot keep the PIN', async () => {
    keychain.biometrics = false;
    const { deps, heard } = page();

    const next = await spendPin(deps, { kind: 'unlock', pin: '1111' });

    expect(next(TYPING)).toEqual({ ...LOCK_MENU, error: 'account.saveFailed' });
    expect(heard.biometric).toBe(false);
  });

  it('asks for the code again when it is wrong, and keeps nothing', async () => {
    const { deps } = page({ verifyPin: down });

    const next = await spendPin(deps, { kind: 'unlock', pin: '9999' });

    expect(next(TYPING)).toEqual({ ...TYPING, pin: '', error: 'auth.pinIncorrect' });
    expect(kept(VAULT, '9999')).toBe(false);
  });
});

describe('locking a profile by face', () => {
  it('is on once the prompt is passed', async () => {
    const { deps, heard } = page();

    const next = await lockByFace(deps);

    expect(next(LOCK_MENU)).toEqual({ ...LOCK_MENU, saved: true });
    expect(heard.biometric).toBe(true);
  });

  it('stays off when the prompt is refused', async () => {
    keychain.passes = false;
    const { deps, heard } = page();

    const next = await lockByFace(deps);

    expect(next(LOCK_MENU)).toEqual({ ...LOCK_MENU, error: 'account.saveFailed' });
    expect(heard.biometric).toBe(false);
  });
});
