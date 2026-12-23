import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServedFeed } from '../src/feed';
import type { D1Database } from './d1-keeper';
import worker from './index';

function oneRow(): D1Database {
  let row: unknown = null;
  const statement = (bound: readonly unknown[]) => ({
    bind: (...values: unknown[]) => statement(values),
    first: () => Promise.resolve(row),
    run: () => {
      row = bound[0];
      return Promise.resolve();
    },
  });
  return { prepare: () => statement([]) };
}

const asked = () => new Request('https://status-edge.kroma.tv/feed.json');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the watcher on Cloudflare', () => {
  it('has seen nothing before its clock has run', async () => {
    const response = await worker.fetch(asked(), { STATUS_DB: oneRow() });

    expect(response.status).toBe(503);
  });

  it('serves what its last round found', async () => {
    const env = { STATUS_DB: oneRow() };
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('KROMA')));

    await worker.scheduled(undefined, env);

    const feed = ServedFeed.parse(await (await worker.fetch(asked(), env)).json());
    expect(feed.watcher).toBe('edge');
    expect(feed.doubts).toMatchObject({ licences: { why: 'wrong' } });
    expect(feed.doubts).not.toHaveProperty('site');
  }, 15_000);
});
