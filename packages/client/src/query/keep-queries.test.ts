import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepQueries, type KeptStore } from './keep-queries';
import type { KeptQuery } from './kept-queries';

const BASE = 'https://kroma.test';
const SCOPE = { baseUrl: BASE };
const FILM_A = ['kroma', BASE, 'media', 'item', 'a'];
const FILM_B = ['kroma', BASE, 'media', 'item', 'b'];

function spyStore() {
  const saves: (readonly KeptQuery[])[] = [];
  const listeners = new Set<() => void>();
  const store: KeptStore = {
    save: (answered) => {
      saves.push(answered);
    },
    onLeaving(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    store,
    saves,
    keys: () => saves.map((answered) => answered.map(({ key }) => key)),
    leave: () => listeners.forEach((listener) => listener()),
  };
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
    const { store, saves } = spyStore();
    const stop = keepQueries(client, SCOPE, store);

    client.setQueryData(FILM_A, { id: 'a' }, { updatedAt: 1 });
    client.setQueryData(FILM_A, { id: 'a', seen: true }, { updatedAt: 2 });
    client.setQueryData(FILM_B, { id: 'b' }, { updatedAt: 3 });
    await vi.advanceTimersByTimeAsync(2999);
    const early = saves.length;
    await vi.advanceTimersByTimeAsync(1);

    expect(early).toBe(0);
    expect(saves).toEqual([
      [
        { key: FILM_A, data: { id: 'a', seen: true }, at: 2 },
        { key: FILM_B, data: { id: 'b' }, at: 3 },
      ],
    ]);
    stop();
  });

  it('saves only what answered since the last time', async () => {
    const client = new QueryClient();
    const { store, keys } = spyStore();
    const stop = keepQueries(client, SCOPE, store);
    client.setQueryData(FILM_A, { id: 'a' });
    await vi.advanceTimersByTimeAsync(3000);

    client.setQueryData(FILM_B, { id: 'b' });
    await vi.advanceTimersByTimeAsync(3000);

    expect(keys()).toEqual([[FILM_A], [FILM_B]]);
    stop();
  });

  it('saves what the cache held before it started', async () => {
    const client = new QueryClient();
    client.setQueryData(FILM_A, { id: 'a' });
    const { store, keys } = spyStore();

    const stop = keepQueries(client, SCOPE, store);
    await vi.advanceTimersByTimeAsync(3000);

    expect(keys()).toEqual([[FILM_A]]);
    stop();
  });

  it('leaves out what is not kept on the device', async () => {
    const client = new QueryClient();
    const { store, saves } = spyStore();
    const stop = keepQueries(client, SCOPE, store);

    client.setQueryData(['kroma', BASE, 'admin', 'logs'], ['line']);
    await vi.advanceTimersByTimeAsync(3000);

    expect(saves).toEqual([]);
    stop();
  });

  it('saves at once when the app leaves the screen', async () => {
    const client = new QueryClient();
    const { store, keys, leave } = spyStore();
    const stop = keepQueries(client, SCOPE, store);
    client.setQueryData(FILM_A, { id: 'a' });

    leave();
    const atOnce = keys();
    await vi.advanceTimersByTimeAsync(3000);

    expect(atOnce).toEqual([[FILM_A]]);
    expect(keys()).toEqual(atOnce);
    stop();
  });

  it('saves nothing when nothing answered', () => {
    const { store, saves, leave } = spyStore();
    const stop = keepQueries(new QueryClient(), SCOPE, store);

    leave();
    stop();

    expect(saves).toEqual([]);
  });

  it('saves what is waiting when it stops, and nothing after', async () => {
    const client = new QueryClient();
    const { store, keys, leave } = spyStore();
    const stop = keepQueries(client, SCOPE, store);
    client.setQueryData(FILM_A, { id: 'a' });

    stop();
    client.setQueryData(FILM_B, { id: 'b' });
    await vi.advanceTimersByTimeAsync(10_000);
    leave();

    expect(keys()).toEqual([[FILM_A]]);
  });
});
