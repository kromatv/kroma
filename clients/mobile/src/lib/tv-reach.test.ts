import { describe, expect, it, vi } from 'vitest';
import { kept } from './keychain.fixture';

vi.mock('expo-secure-store', async () => (await import('./keychain.fixture')).secureStore);
vi.mock('@kromatv/lan-reach', () => ({ lanReach: () => ({}) }));

const { tvReach } = await import('./tv-reach');

const TV = '192.168.1.20';

describe('what a television gave this phone', () => {
  it.each([
    ['its key', tvReach.keys, 'kroma.tv-key.'],
    ['the pin of its certificate', tvReach.pins, 'kroma.tv-pin.'],
  ])('is kept in the keychain under its address: %s', async (_what, store, prefix) => {
    await store?.set(TV, 'secret');
    const held = kept(`${prefix}${TV}`, 'secret');
    const read = await store?.get(TV);
    await store?.forget(TV);

    expect([held, read]).toEqual([true, 'secret']);
    expect(kept(prefix, 'secret')).toBe(false);
  });
});
