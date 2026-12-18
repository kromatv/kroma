import { afterEach, describe, expect, it, vi } from 'vitest';

const keychain = vi.hoisted(() => new Map<string, string>());

vi.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => keychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    keychain.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    keychain.delete(key);
  },
}));

const { checkOfflinePin, forgetOfflinePin, keepOfflinePin, knowsOfflinePin } =
  await import('./offline-pin');

const OWNER = { serverUrl: 'https://kroma.test', userId: 'anna' };

async function guessInTurn(pins: string[]): Promise<void> {
  await pins.reduce<Promise<unknown>>(
    (before, pin) => before.then(() => checkOfflinePin(OWNER, pin)),
    Promise.resolve(),
  );
}

afterEach(() => {
  keychain.clear();
});

describe('a PIN checked on the phone', () => {
  it('is unknown before the server ever accepted one here', async () => {
    expect(await checkOfflinePin(OWNER, '1234')).toBe('unknown');
    expect(await knowsOfflinePin(OWNER)).toBe(false);
  });

  it('matches the PIN the server last accepted', async () => {
    await keepOfflinePin(OWNER, '1234');

    expect(await checkOfflinePin(OWNER, '1234')).toBe('match');
  });

  it('turns down any other PIN', async () => {
    await keepOfflinePin(OWNER, '1234');

    expect(await checkOfflinePin(OWNER, '4321')).toBe('mismatch');
  });

  it('belongs to one account only', async () => {
    await keepOfflinePin(OWNER, '1234');

    expect(await checkOfflinePin({ ...OWNER, userId: 'ben' }, '1234')).toBe('unknown');
  });

  it('is forgotten after five wrong PINs in a row', async () => {
    await keepOfflinePin(OWNER, '1234');

    await guessInTurn(['0000', '1111', '2222', '3333', '4444']);

    expect(await checkOfflinePin(OWNER, '1234')).toBe('unknown');
  });

  it('starts counting again after a right one', async () => {
    await keepOfflinePin(OWNER, '1234');

    await guessInTurn(['0000', '1111', '2222', '3333', '1234', '4444']);

    expect(await checkOfflinePin(OWNER, '1234')).toBe('match');
  });

  it('is gone once the profile leaves the phone', async () => {
    await keepOfflinePin(OWNER, '1234');

    await forgetOfflinePin(OWNER);

    expect(await knowsOfflinePin(OWNER)).toBe(false);
  });

  it('reads as unknown when what the keychain holds is not a kept PIN', async () => {
    await keepOfflinePin(OWNER, '1234');
    const [key] = [...keychain.keys()];
    keychain.set(key ?? '', 'not json');

    expect(await checkOfflinePin(OWNER, '1234')).toBe('unknown');
  });
});
