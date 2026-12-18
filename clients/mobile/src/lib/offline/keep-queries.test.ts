import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeptQueries } from './kept-queries';
import type { QueryVault } from './query-vault';

const app = vi.hoisted(() => ({ change: (_state: string): void => undefined }));

vi.mock('react-native', () => ({
  AppState: {
    addEventListener: (_type: string, listener: (state: string) => void) => {
      app.change = listener;
      return { remove: () => undefined };
    },
  },
}));

const { keepQueries } = await import('./keep-queries');

const BASE = 'https://kroma.test';

function vault(): QueryVault & { written: KeptQueries[] } {
  const written: KeptQueries[] = [];
  return {
    written,
    read: () => Promise.resolve(null),
    write: (kept) => {
      written.push(kept);
      return Promise.resolve();
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('saving what an account read', () => {
  it('saves once, a moment after answers land', async () => {
    const client = new QueryClient();
    const disk = vault();
    const stop = keepQueries(client, BASE, disk);

    client.setQueryData(['kroma', BASE, 'media', 'item', 'a'], { id: 'a' });
    client.setQueryData(['kroma', BASE, 'media', 'item', 'b'], { id: 'b' });
    await vi.advanceTimersByTimeAsync(3000);

    expect(disk.written).toHaveLength(1);
    expect(disk.written[0]?.queries).toHaveLength(2);
    stop();
  });

  it('saves at once when the app leaves the screen', async () => {
    const client = new QueryClient();
    const disk = vault();
    const stop = keepQueries(client, BASE, disk);

    client.setQueryData(['kroma', BASE, 'media', 'item', 'a'], { id: 'a' });
    app.change('background');
    await vi.advanceTimersByTimeAsync(0);

    expect(disk.written).toHaveLength(1);
    stop();
  });

  it('saves what is waiting when it stops, and nothing after', async () => {
    const client = new QueryClient();
    const disk = vault();
    const stop = keepQueries(client, BASE, disk);
    client.setQueryData(['kroma', BASE, 'media', 'item', 'a'], { id: 'a' });

    stop();
    client.setQueryData(['kroma', BASE, 'media', 'item', 'b'], { id: 'b' });
    await vi.advanceTimersByTimeAsync(10_000);

    expect(disk.written).toHaveLength(1);
    expect(disk.written[0]?.queries).toHaveLength(1);
  });

  it('writes nothing when nothing answered', async () => {
    const client = new QueryClient();
    const disk = vault();
    const stop = keepQueries(client, BASE, disk);

    app.change('background');
    stop();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(disk.written).toEqual([]);
  });
});
