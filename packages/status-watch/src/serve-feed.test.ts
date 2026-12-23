import { afterEach, describe, expect, it, vi } from 'vitest';
import { firstFeed } from './advance';
import { ServedFeed } from './feed';
import { serveFeed } from './serve-feed';
import { memoryKeeper } from './test-support';

const NOW = 1_800_000_000;

const get = (path: string, init?: RequestInit) =>
  new Request(`https://status-edge.kroma.tv${path}`, init);

afterEach(() => {
  vi.useRealTimers();
});

describe('the feed as it is served', () => {
  it('goes to a page on any host, with the time of day', async () => {
    vi.useFakeTimers({ now: NOW * 1000, toFake: ['Date'] });
    const feed = firstFeed('edge', NOW - 30);

    const response = await serveFeed(get('/feed.json'), memoryKeeper(feed));

    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('cache-control')).toBe('public, max-age=15');
    expect(ServedFeed.parse(await response.json())).toEqual({ ...feed, now: NOW });
  });

  it('says that it has seen nothing before the first round', async () => {
    const response = await serveFeed(get('/feed.json'), memoryKeeper());

    expect(response.status).toBe(503);
  });

  it.each([
    ['another path', get('/')],
    ['another method', get('/feed.json', { method: 'POST' })],
  ])('has nothing for %s', async (_, request) => {
    const response = await serveFeed(request, memoryKeeper(firstFeed('edge', NOW)));

    expect(response.status).toBe(404);
  });

  it('logs what went wrong and tells the reader nothing of it', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = { ...memoryKeeper(), read: () => Promise.reject(new Error('no such table')) };

    const response = await serveFeed(get('/feed.json'), broken);

    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('table');
    expect(logged).toHaveBeenCalledOnce();
  });
});
