import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { holdKeptQueries, KeptQueries, keptQueries, restoreQueries } from './kept-queries';

const BASE = 'https://kroma.test';
const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

function answered(
  client: QueryClient,
  key: unknown[],
  answer: Readonly<{ data: unknown; at?: number }>,
): void {
  client.setQueryData(key, answer.data, { updatedAt: answer.at ?? NOW });
}

describe('the reads a phone keeps for an account', () => {
  it('keeps what a viewer browses and leaves the console and other servers out', () => {
    const client = new QueryClient();
    answered(client, ['kroma', BASE, 'media', 'movieCards'], { data: [{ id: 'm1' }] });
    answered(client, ['kroma', BASE, 'playback', 'myList'], { data: ['m1'] });
    answered(client, ['genreCatalogue'], { data: [] });
    answered(client, ['kroma', BASE, 'admin', 'logs'], { data: ['line'] });
    answered(client, ['kroma', 'https://other.test', 'media', 'movieCards'], { data: [] });

    const keys = keptQueries(client, BASE).queries.map((query) => query.key);

    expect(keys).toHaveLength(3);
    expect(keys).toContainEqual(['kroma', BASE, 'media', 'movieCards']);
    expect(keys).toContainEqual(['kroma', BASE, 'playback', 'myList']);
    expect(keys).toContainEqual(['genreCatalogue']);
  });

  it('keeps an answer with the time it came, newest first', () => {
    const client = new QueryClient();
    answered(client, ['kroma', BASE, 'media', 'item', 'a'], { data: { id: 'a' }, at: NOW - DAY });
    answered(client, ['kroma', BASE, 'media', 'item', 'b'], { data: { id: 'b' } });

    const kept = keptQueries(client, BASE);

    expect(kept.v).toBe(1);
    expect(kept.queries.map((query) => query.at)).toEqual([NOW, NOW - DAY]);
    expect(kept.queries[0]?.data).toEqual({ id: 'b' });
  });

  it('leaves out a read that never answered', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await client
      .query({
        queryKey: ['kroma', BASE, 'media', 'item', 'x'],
        queryFn: () => Promise.reject(new Error('gone')),
      })
      .catch(() => undefined);

    expect(keptQueries(client, BASE).queries).toEqual([]);
  });

  it('survives the file it is written to', () => {
    const client = new QueryClient();
    answered(client, ['kroma', BASE, 'media', 'show', 's1'], {
      data: { show: { id: 's1' }, seasons: [] },
    });

    const written = JSON.parse(JSON.stringify(keptQueries(client, BASE)));

    expect(KeptQueries.safeParse(written).success).toBe(true);
  });
});

describe('putting kept reads back', () => {
  it('gives a screen the kept answer at once, as old as it was', () => {
    const client = new QueryClient();
    const key = ['kroma', BASE, 'media', 'item', 'a'];

    restoreQueries(client, { v: 1, queries: [{ key, data: { id: 'a' }, at: NOW - DAY }] }, NOW);

    expect(client.getQueryData(key)).toEqual({ id: 'a' });
    expect(client.getQueryState(key)?.dataUpdatedAt).toBe(NOW - DAY);
  });

  it('does not put back an answer older than three months', () => {
    const client = new QueryClient();
    const key = ['kroma', BASE, 'media', 'item', 'a'];

    restoreQueries(
      client,
      { v: 1, queries: [{ key, data: { id: 'a' }, at: NOW - 91 * DAY }] },
      NOW,
    );

    expect(client.getQueryData(key)).toBeUndefined();
  });

  it('keeps an answer the cache already holds newer', () => {
    const client = new QueryClient();
    const key = ['kroma', BASE, 'media', 'item', 'a'];
    answered(client, key, { data: { id: 'a', fresh: true } });

    restoreQueries(client, { v: 1, queries: [{ key, data: { id: 'a' }, at: NOW - DAY }] }, NOW);

    expect(client.getQueryData(key)).toEqual({ id: 'a', fresh: true });
  });
});

describe('holding kept reads in memory', () => {
  it('never drops a kept read, and drops the others as before', () => {
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: 1000 } } });

    holdKeptQueries(client, BASE);

    const kept = client.defaultQueryOptions({ queryKey: ['kroma', BASE, 'media', 'item', 'a'] });
    const other = client.defaultQueryOptions({ queryKey: ['kroma', BASE, 'admin', 'logs'] });
    expect(kept.gcTime).toBe(Infinity);
    expect(other.gcTime).toBe(1000);
  });
});
