import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStore } from '../ahead/memory-store.fixture';

const network = vi.hoisted(() => ({ read: vi.fn<() => Promise<{ type?: string }>>() }));
vi.mock('expo-network', () => ({ getNetworkStateAsync: network.read }));

const { keepLineSpeed, lineSpeed } = await import('./line');

const over = (type?: string) => network.read.mockResolvedValue({ type });

beforeEach(() => {
  over('WIFI');
});

describe('the speed of the line', () => {
  it('is the last one measured on the same kind of network', async () => {
    const store = memoryStore();

    await keepLineSpeed(store, 5000);
    await keepLineSpeed(store, 8000);
    over('CELLULAR');
    const unknown = await lineSpeed(store);
    await keepLineSpeed(store, 300);
    const mobile = await lineSpeed(store);
    over('WIFI');

    expect([unknown, mobile, await lineSpeed(store)]).toEqual([null, 300, 8000]);
  });

  it('is not known where the phone does not say what it is on', async () => {
    const store = memoryStore();
    over(undefined);

    await keepLineSpeed(store, 5000);
    network.read.mockRejectedValue(new Error('no radio'));

    expect(await lineSpeed(store)).toBeNull();
    expect(store.kept.size).toBe(0);
  });

  it('is measured again when what was kept cannot be read', async () => {
    const store = memoryStore();
    await keepLineSpeed(store, 5000);
    const [key = ''] = store.kept.keys();

    store.setItem(key, '{');
    const broken = await lineSpeed(store);
    store.setItem(key, '{"WIFI":-1}');

    expect([broken, await lineSpeed(store), await lineSpeed(null)]).toEqual([null, null, null]);
  });
});
