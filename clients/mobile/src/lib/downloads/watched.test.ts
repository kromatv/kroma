import { describe, expect, it, vi } from 'vitest';
import { movie } from './media-item.fixture';
import type { DownloadEntry } from './store';
import { clearOnArrival, entriesBytes, removeEach, watchedEntries } from './watched';

const entry = (itemId: string, sizeBytes: number): DownloadEntry => ({
  itemId,
  item: movie([]),
  fileUri: `file:///downloads/${itemId}.mp4`,
  posterUrl: null,
  backdropUrl: null,
  sizeBytes,
  downloadedAt: '2026-12-18T10:00:00Z',
});

describe('watchedEntries', () => {
  it('keeps the downloads of the titles the account has watched', () => {
    const entries = [entry('m1', 1), entry('e2', 2), entry('m3', 3)];

    expect(watchedEntries(entries, ['m3', 'm9', 'm1']).map(({ itemId }) => itemId)).toEqual([
      'm1',
      'm3',
    ]);
    expect(watchedEntries(entries, [])).toEqual([]);
  });
});

describe('entriesBytes', () => {
  it('adds up what the downloads take', () => {
    expect(entriesBytes([entry('m1', 1_500), entry('m2', 2_500)])).toBe(4_000);
    expect(entriesBytes([])).toBe(0);
  });
});

describe('removeEach', () => {
  it('removes the downloads one after the other', async () => {
    const order: string[] = [];
    const remove = vi.fn(async (itemId: string) => {
      order.push(`start ${itemId}`);
      await Promise.resolve();
      order.push(`end ${itemId}`);
    });

    await removeEach([entry('m1', 1), entry('m2', 2)], remove);

    expect(order).toEqual(['start m1', 'end m1', 'start m2', 'end m2']);
  });
});

describe('clearOnArrival', () => {
  it('offers the watched downloads once some are known', () => {
    const found = [entry('m1', 1)];

    expect(clearOnArrival('watched', found)).toBe(found);
    expect(clearOnArrival('watched', [])).toBeNull();
    expect(clearOnArrival(undefined, found)).toBeNull();
    expect(clearOnArrival(['watched'], found)).toBeNull();
  });
});
