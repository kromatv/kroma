import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { holdKeptQueries, keptIn, keptQuery, restoreQueries } from './kept-queries';

const BASE = 'https://kroma.test';
const SCOPE = { baseUrl: BASE, also: [['myListItems']] };
const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

const kept = (client: QueryClient) =>
  client.getQueryCache().getAll().filter(keptIn(SCOPE)).map(keptQuery);

const keptKeys = (client: QueryClient) => kept(client).map((query) => query.key);

describe('the reads a device keeps for an account', () => {
  it('keeps what a viewer browses and leaves the console and other servers out', () => {
    const client = new QueryClient();
    client.setQueryData(['kroma', BASE, 'media', 'movieCards'], [{ id: 'm1' }]);
    client.setQueryData(['kroma', BASE, 'playback', 'myList'], ['m1']);
    client.setQueryData(['myListItems'], []);
    client.setQueryData(['kroma', BASE, 'admin', 'logs'], ['line']);
    client.setQueryData(['kroma', 'https://other.test', 'media', 'movieCards'], []);

    expect(keptKeys(client)).toEqual([
      ['kroma', BASE, 'media', 'movieCards'],
      ['kroma', BASE, 'playback', 'myList'],
      ['myListItems'],
    ]);
  });

  it('leaves out a read that never answered', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await client
      .query({
        queryKey: ['kroma', BASE, 'media', 'item', 'x'],
        queryFn: () => Promise.reject(new Error('gone')),
      })
      .catch(() => undefined);

    expect(keptKeys(client)).toEqual([]);
  });

  it('leaves out an answer the server has since refused', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const queryKey = ['kroma', BASE, 'media', 'item', 'x'];
    client.setQueryData(queryKey, { id: 'x' }, { updatedAt: 1 });
    await client
      .query({ queryKey, staleTime: 0, queryFn: () => Promise.reject(new Error('gone')) })
      .catch(() => undefined);

    expect(client.getQueryData(queryKey)).toEqual({ id: 'x' });
    expect(keptKeys(client)).toEqual([]);
  });

  it('keeps an answer with the time it came', () => {
    const client = new QueryClient();
    const key = ['kroma', BASE, 'media', 'item', 'a'];
    client.setQueryData(key, { id: 'a' }, { updatedAt: NOW });

    expect(kept(client)).toEqual([{ key, data: { id: 'a' }, at: NOW }]);
  });
});

describe('putting kept reads back', () => {
  const key = ['kroma', BASE, 'media', 'item', 'a'];

  it('gives a screen the kept answer at once, as old as it was', () => {
    const client = new QueryClient();

    restoreQueries(client, [{ key, data: { id: 'a' }, at: NOW - DAY }]);

    expect(client.getQueryData(key)).toEqual({ id: 'a' });
    expect(client.getQueryState(key)?.dataUpdatedAt).toBe(NOW - DAY);
  });

  it('keeps an answer the cache already holds newer', () => {
    const client = new QueryClient();
    client.setQueryData(key, { id: 'a', fresh: true }, { updatedAt: NOW });

    restoreQueries(client, [{ key, data: { id: 'a' }, at: NOW - DAY }]);

    expect(client.getQueryData(key)).toEqual({ id: 'a', fresh: true });
  });

  it('leaves alone an answer that came at the same time', () => {
    const client = new QueryClient();
    client.setQueryData(key, { id: 'a', held: true }, { updatedAt: NOW });

    restoreQueries(client, [{ key, data: { id: 'a' }, at: NOW }]);

    expect(client.getQueryData(key)).toEqual({ id: 'a', held: true });
  });

  it('replaces an answer the cache holds older', () => {
    const client = new QueryClient();
    client.setQueryData(key, { id: 'a' }, { updatedAt: NOW - DAY });

    restoreQueries(client, [{ key, data: { id: 'a', fresh: true }, at: NOW }]);

    expect(client.getQueryData(key)).toEqual({ id: 'a', fresh: true });
  });
});

describe('holding kept reads in memory', () => {
  it('never drops a kept read, and drops the others as before', () => {
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: 1000 } } });

    holdKeptQueries(client, SCOPE);

    const held = client.defaultQueryOptions({ queryKey: ['kroma', BASE, 'media', 'item', 'a'] });
    const other = client.defaultQueryOptions({ queryKey: ['kroma', BASE, 'admin', 'logs'] });
    expect(held.gcTime).toBe(Infinity);
    expect(other.gcTime).toBe(1000);
  });
});
