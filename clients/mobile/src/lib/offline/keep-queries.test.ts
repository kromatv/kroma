import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeptQuery } from './query-lines';

const app = vi.hoisted(() => ({ change: (_state: string): void => undefined }));

vi.mock('react-native', () => ({
  AppState: {
    addEventListener: (_type: string, listener: (state: string) => void) => {
      app.change = listener;
      return { remove: () => undefined };
    },
  },
}));
vi.mock(
  'expo-file-system/legacy',
  async () => (await import('./fake-disk.fixture')).fakeFileSystem,
);

const { keepQueries } = await import('./keep-queries');
const { QueryVault } = await import('./query-vault');

const BASE = 'https://kroma.test';
const FILM_A = ['kroma', BASE, 'media', 'item', 'a'];
const FILM_B = ['kroma', BASE, 'media', 'item', 'b'];

function spyVault() {
  const vault = new QueryVault({ serverUrl: BASE, userId: 'anna' });
  const kept: KeptQuery[] = [];
  vi.spyOn(vault, 'keep').mockImplementation((query) => {
    kept.push(query);
    return Promise.resolve();
  });
  const trim = vi.spyOn(vault, 'trim').mockResolvedValue(undefined);
  return { vault, kept, trim, keys: () => kept.map((query) => query.key) };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('saving what an account read', () => {
  it('saves each read that answered, once, a moment after', async () => {
    const client = new QueryClient();
    const { vault, kept, keys } = spyVault();
    const stop = keepQueries(client, BASE, vault);

    client.setQueryData(FILM_A, { id: 'a' }, { updatedAt: 1 });
    client.setQueryData(FILM_A, { id: 'a', seen: true }, { updatedAt: 2 });
    client.setQueryData(FILM_B, { id: 'b' });
    await vi.advanceTimersByTimeAsync(2999);
    const early = kept.length;
    await vi.advanceTimersByTimeAsync(1);

    expect(early).toBe(0);
    expect(keys()).toEqual([FILM_A, FILM_B]);
    expect(kept[0]).toEqual({ key: FILM_A, data: { id: 'a', seen: true }, at: 2 });
    stop();
  });

  it('saves only what answered since the last time', async () => {
    const client = new QueryClient();
    const { vault, keys } = spyVault();
    const stop = keepQueries(client, BASE, vault);
    client.setQueryData(FILM_A, { id: 'a' });
    await vi.advanceTimersByTimeAsync(3000);

    client.setQueryData(FILM_B, { id: 'b' });
    await vi.advanceTimersByTimeAsync(3000);

    expect(keys()).toEqual([FILM_A, FILM_B]);
    stop();
  });

  it('saves what the cache held before it started', async () => {
    const client = new QueryClient();
    client.setQueryData(FILM_A, { id: 'a' });
    const { vault, keys } = spyVault();

    const stop = keepQueries(client, BASE, vault);
    await vi.advanceTimersByTimeAsync(3000);

    expect(keys()).toEqual([FILM_A]);
    stop();
  });

  it('leaves out what is not kept on the phone', async () => {
    const client = new QueryClient();
    const { vault, kept } = spyVault();
    const stop = keepQueries(client, BASE, vault);

    client.setQueryData(['kroma', BASE, 'admin', 'logs'], ['line']);
    await vi.advanceTimersByTimeAsync(3000);

    expect(kept).toEqual([]);
    stop();
  });

  it('saves at once when the app leaves the screen, then trims', () => {
    const client = new QueryClient();
    const { vault, kept, trim } = spyVault();
    const stop = keepQueries(client, BASE, vault);
    client.setQueryData(FILM_A, { id: 'a' });

    app.change('active');
    const still = kept.length;
    app.change('background');

    expect(still).toBe(0);
    expect(kept).toHaveLength(1);
    expect(trim).toHaveBeenCalledTimes(1);
    stop();
  });

  it('saves what is waiting when it stops, and nothing after', async () => {
    const client = new QueryClient();
    const { vault, keys } = spyVault();
    const stop = keepQueries(client, BASE, vault);
    client.setQueryData(FILM_A, { id: 'a' });

    stop();
    client.setQueryData(FILM_B, { id: 'b' });
    await vi.advanceTimersByTimeAsync(10_000);

    expect(keys()).toEqual([FILM_A]);
  });
});
