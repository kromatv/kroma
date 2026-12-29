import { KromaApiError, KromaSchemaError } from '@kromatv/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const passProfileBiometricGate = vi.hoisted(() => vi.fn(async () => true));
vi.mock('#mobile/lib/biometric-gate', () => ({ passProfileBiometricGate }));

const isBiometricUnlockEnabled = vi.hoisted(() => vi.fn(async () => true));
const readPinBehindBiometrics = vi.hoisted(() => vi.fn(async () => null as string | null));
const savePinBehindBiometrics = vi.hoisted(() => vi.fn(async () => true));
vi.mock('#mobile/lib/storage', () => ({
  isBiometricUnlockEnabled,
  readPinBehindBiometrics,
  savePinBehindBiometrics,
}));

const offlinePin = vi.hoisted(() => ({
  checkOfflinePin: vi.fn(async (_owner: unknown, _pin: string) => 'match'),
  keepOfflinePin: vi.fn(async (_owner: unknown, _pin: string) => undefined),
  knowsOfflinePin: vi.fn(async (_owner: unknown) => true),
}));
vi.mock('#mobile/lib/offline/offline-pin', () => offlinePin);
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: 'file:///docs/' }));

import type { MobileAccount } from '#mobile/lib/storage';
import { enterSavedAccount, type Phase } from './sign-in-flow';

const account = (over: Partial<MobileAccount['user']> = {}): MobileAccount =>
  ({
    serverUrl: 'https://attic',
    accessToken: 'device-token',
    user: { id: 'u1', username: 'max', avatarUrl: null, ...over },
  }) as MobileAccount;

function deps(
  switchAccount: (a: MobileAccount, pin?: string) => Promise<void>,
  server: { online?: boolean } = { online: true },
) {
  const opened: Array<{ account: MobileAccount; pin?: string }> = [];
  const state = {
    opened,
    busy: [] as Array<string | null>,
    error: [] as Array<string | null>,
    pin: [] as string[],
    phase: [] as Phase[],
    entered: 0,
    forgot: [] as MobileAccount[],
    selected: [] as string[],
  };
  const d = {
    session: {
      switchAccount: vi.fn(switchAccount),
      openKept: vi.fn(async (a: MobileAccount, pin?: string) => {
        state.opened.push({ account: a, ...(pin === undefined ? {} : { pin }) });
      }),
      relockAccount: vi.fn(async (_a: MobileAccount) => undefined),
      forgetAccount: (a: MobileAccount) => state.forgot.push(a),
      selectServer: (url: string) => state.selected.push(url),
    },
    t: (key: string, _vars?: unknown) => key,
    online: () => server.online,
    enterApp: () => {
      state.entered += 1;
    },
    setBusy: (b: string | null) => state.busy.push(b),
    setError: (e: string | null) => state.error.push(e),
    setPin: (p: string) => state.pin.push(p),
    setPhase: (p: Phase) => state.phase.push(p),
  };
  return { d, state };
}

const ok = async () => undefined;
const never = () => new Promise<never>(() => undefined);
const unreachable = async () => {
  throw new TypeError('Network request failed');
};
const revoked = async () => {
  throw new KromaApiError(401, 'unauthorized', { error: 'revoked', tokenInvalid: true });
};
const pinProfile = (over: Partial<MobileAccount['user']> = {}) =>
  account({ hasPin: true, ...over });
const OWNER = { serverUrl: 'https://attic', userId: 'u1' };

beforeEach(() => {
  passProfileBiometricGate.mockResolvedValue(true);
  isBiometricUnlockEnabled.mockResolvedValue(true);
  readPinBehindBiometrics.mockResolvedValue(null);
  savePinBehindBiometrics.mockResolvedValue(true);
  offlinePin.checkOfflinePin.mockResolvedValue('match');
  offlinePin.knowsOfflinePin.mockResolvedValue(true);
});

describe('the device lock, before anything else', () => {
  it('stops when the prompt fails, without spending the token', async () => {
    passProfileBiometricGate.mockResolvedValue(false);
    const { d, state } = deps(ok);

    await enterSavedAccount(d, account());

    expect(state.opened).toEqual([]);
    expect(state.entered).toBe(0);
    expect(state.busy.at(-1)).toBeNull();
  });

  it('is asked with the server out of reach too', async () => {
    passProfileBiometricGate.mockResolvedValue(false);
    const { d, state } = deps(ok, { online: false });

    await enterSavedAccount(d, account());

    expect(state.opened).toEqual([]);
  });

  it('asks about the profile being opened, in its language', async () => {
    const { d } = deps(ok);

    await enterSavedAccount(d, account());

    expect(passProfileBiometricGate).toHaveBeenCalledWith(
      expect.objectContaining({ serverUrl: 'https://attic' }),
      'auth.faceUnlock',
    );
  });
});

describe('a profile without a PIN', () => {
  it.each([true, false, undefined])(
    'opens on what the phone kept, server up: %s',
    async (online) => {
      const { d, state } = deps(never, { online });

      await enterSavedAccount(d, account());

      expect(state.opened).toEqual([{ account: account() }]);
      expect(state.entered).toBe(1);
      expect(state.error).toEqual([null]);
    },
  );

  it('marks its row busy while it opens', async () => {
    const { d, state } = deps(ok);

    await enterSavedAccount(d, account());

    expect(state.busy).toEqual(['https://attic::u1']);
  });

  it('is relocked first, without a wait for the server', async () => {
    const { d, state } = deps(ok);
    d.session.relockAccount.mockImplementation(never);

    await enterSavedAccount(d, account());

    const [relocked = 0] = d.session.relockAccount.mock.invocationCallOrder;
    const [spent = 0] = d.session.openKept.mock.invocationCallOrder;
    expect(relocked).toBeLessThan(spent);
    expect(state.entered).toBe(1);
  });

  it('opens when the relock call fails', async () => {
    const { d, state } = deps(ok);
    d.session.relockAccount.mockRejectedValue(new Error('boom'));

    await enterSavedAccount(d, account());

    expect(state.entered).toBe(1);
  });

  it('does not ask a silent server to relock the credential', async () => {
    const { d } = deps(ok, { online: false });

    await enterSavedAccount(d, account());

    expect(d.session.relockAccount).not.toHaveBeenCalled();
  });
});

describe('a profile with a PIN', () => {
  it('shows the pad without a wait for the server', async () => {
    const { d, state } = deps(never);
    d.session.relockAccount.mockImplementation(never);

    await enterSavedAccount(d, pinProfile());

    expect(state.phase).toEqual([{ kind: 'pin', account: pinProfile() }]);
    expect(state.pin.at(-1)).toBe('');
    expect(state.busy.at(-1)).toBeNull();
    expect(state.opened).toEqual([]);
  });

  it('opens from the Face ID vault', async () => {
    readPinBehindBiometrics.mockResolvedValue('4321');
    const { d, state } = deps(never);

    await enterSavedAccount(d, pinProfile());

    expect(offlinePin.checkOfflinePin).toHaveBeenCalledWith(OWNER, '4321');
    expect(state.opened).toEqual([{ account: pinProfile(), pin: '4321' }]);
    expect(state.phase).toEqual([]);
  });

  it('trusts the vault when the phone never kept the PIN itself', async () => {
    readPinBehindBiometrics.mockResolvedValue('4321');
    offlinePin.checkOfflinePin.mockResolvedValue('unknown');
    const { d, state } = deps(ok);

    await enterSavedAccount(d, pinProfile());

    expect(state.opened).toEqual([{ account: pinProfile(), pin: '4321' }]);
  });

  it('shows the pad when the vault holds an older PIN', async () => {
    readPinBehindBiometrics.mockResolvedValue('4321');
    offlinePin.checkOfflinePin.mockResolvedValue('mismatch');
    const { d, state } = deps(ok);

    await enterSavedAccount(d, pinProfile());

    expect(state.opened).toEqual([]);
    expect(state.phase.at(-1)).toMatchObject({ kind: 'pin' });
  });

  it('does not even read the vault when biometric unlock is off', async () => {
    isBiometricUnlockEnabled.mockResolvedValue(false);
    const { d, state } = deps(ok);

    await enterSavedAccount(d, pinProfile());

    expect(readPinBehindBiometrics).not.toHaveBeenCalled();
    expect(state.phase.at(-1)).toMatchObject({ kind: 'pin' });
  });

  it('shows the pad when the phone never kept the PIN but the server can check it', async () => {
    offlinePin.knowsOfflinePin.mockResolvedValue(false);
    const { d, state } = deps(ok);

    await enterSavedAccount(d, pinProfile());

    expect(state.phase.at(-1)).toMatchObject({ kind: 'pin' });
  });

  it('shows the pad with the server out of reach when the phone kept the PIN', async () => {
    const { d, state } = deps(ok, { online: false });

    await enterSavedAccount(d, pinProfile());

    expect(state.phase.at(-1)).toMatchObject({ kind: 'pin' });
  });

  it('says the server has to check a PIN the phone never kept', async () => {
    offlinePin.knowsOfflinePin.mockResolvedValue(false);
    const { d, state } = deps(ok, { online: false });

    await enterSavedAccount(d, pinProfile());

    expect(state.error.at(-1)).toBe('offline.pinNeedsServer');
    expect(state.phase).toEqual([]);
    expect(state.busy.at(-1)).toBeNull();
  });
});

describe('a PIN typed on the pad', () => {
  it('opens at once when it is the one the phone kept', async () => {
    const { d, state } = deps(never);

    await enterSavedAccount(d, pinProfile(), '1234');

    expect(state.busy).toEqual(['pin']);
    expect(state.opened).toEqual([{ account: pinProfile(), pin: '1234' }]);
    expect(state.entered).toBe(1);
    expect(d.session.relockAccount).not.toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(savePinBehindBiometrics).toHaveBeenCalledWith('https://attic', 'u1', '1234'),
    );
  });

  it('stays on the pad when it is wrong and the server is out of reach', async () => {
    offlinePin.checkOfflinePin.mockResolvedValue('mismatch');
    const { d, state } = deps(ok, { online: false });

    await enterSavedAccount(d, pinProfile(), '9999');

    expect(state.opened).toEqual([]);
    expect(d.session.switchAccount).not.toHaveBeenCalled();
    expect(state.error.at(-1)).toBe('auth.pinIncorrect');
    expect(state.pin.at(-1)).toBe('');
  });

  it.each(['mismatch', 'unknown'])(
    'is checked by the server when the phone says %s',
    async (verdict) => {
      offlinePin.checkOfflinePin.mockResolvedValue(verdict);
      const { d, state } = deps(ok);

      await enterSavedAccount(d, pinProfile(), '1234');

      expect(d.session.switchAccount).toHaveBeenCalledExactlyOnceWith(pinProfile(), '1234');
      expect(state.opened).toEqual([]);
      expect(state.entered).toBe(1);
      expect(offlinePin.keepOfflinePin).toHaveBeenCalledWith(OWNER, '1234');
      await vi.waitFor(() =>
        expect(savePinBehindBiometrics).toHaveBeenCalledWith('https://attic', 'u1', '1234'),
      );
    },
  );
});

describe('a PIN only the server can check', () => {
  beforeEach(() => {
    offlinePin.checkOfflinePin.mockResolvedValue('unknown');
  });

  it('is NOT kept behind Face ID when biometric unlock is off for that profile', async () => {
    isBiometricUnlockEnabled.mockResolvedValue(false);
    const { d, state } = deps(ok);

    await enterSavedAccount(d, pinProfile(), '1234');
    await Promise.resolve();
    await Promise.resolve();

    expect(state.entered).toBe(1);
    expect(savePinBehindBiometrics).not.toHaveBeenCalled();
  });

  it('stays on the pad when it is wrong, showing the server’s own message', async () => {
    const { d, state } = deps(async () => {
      throw new KromaApiError(401, 'bad pin', { error: 'Too many attempts, try again in 30s' });
    });

    await enterSavedAccount(d, pinProfile(), '9999');

    expect(state.error.at(-1)).toBe('Too many attempts, try again in 30s');
    expect(state.pin.at(-1)).toBe('');
    expect(state.busy.at(-1)).toBeNull();
    expect(state.phase).toEqual([]);
    expect(offlinePin.keepOfflinePin).not.toHaveBeenCalled();
  });

  it('falls back to a generic message when the server sends none', async () => {
    const { d, state } = deps(async () => {
      throw new KromaApiError(401, 'bad pin');
    });

    await enterSavedAccount(d, pinProfile(), '9999');

    expect(state.error.at(-1)).toBe('auth.pinIncorrect');
  });

  it.each([
    ['unknown', 'offline.pinNeedsServer'],
    ['mismatch', 'auth.pinIncorrect'],
  ])('says what the phone knows when the server went out of reach: %s', async (verdict, said) => {
    offlinePin.checkOfflinePin.mockResolvedValue(verdict);
    const { d, state } = deps(unreachable);

    await enterSavedAccount(d, pinProfile(), '1234');

    expect(state.error.at(-1)).toBe(said);
    expect(state.entered).toBe(0);
  });

  it('reports a sign-in that failed for no reason a server gives', async () => {
    const { d, state } = deps(async () => {
      throw new KromaSchemaError('/auth/token', []);
    });

    await enterSavedAccount(d, pinProfile(), '1234');

    expect(state.error.at(-1)).toBe('auth.loginFailed');
    expect(state.forgot).toEqual([]);
  });

  it('gives way to the password of a profile whose credential was revoked', async () => {
    const { d, state } = deps(revoked);

    await enterSavedAccount(d, pinProfile({ avatarUrl: 'https://a/av.png' }), '1234');

    expect(state.phase).toEqual([
      { kind: 'password', username: 'max', avatarUrl: 'https://a/av.png' },
    ]);
    expect(state.forgot).toHaveLength(1);
    expect(state.selected).toEqual(['https://attic']);
    expect(state.error.at(-1)).toBe('auth.sessionExpiredHint');
    expect(state.busy.at(-1)).toBeNull();
  });

  it('carries a null avatar rather than undefined to the password', async () => {
    const { d, state } = deps(revoked);

    await enterSavedAccount(d, pinProfile({ avatarUrl: undefined }), '1234');

    expect(state.phase.at(-1)).toMatchObject({ avatarUrl: null });
  });
});
