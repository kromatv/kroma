import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchMaster, resolveMaster, resolveMasterStart } from './master-fetch';

function answers(...statuses: number[]) {
  const fetch = vi.fn();
  for (const status of statuses) {
    fetch.mockResolvedValueOnce({ status });
  }
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

beforeEach(() => vi.useFakeTimers());

async function settled<T>(pending: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return pending;
}

describe('fetchMaster', () => {
  it('hands back the first answer that is not a playlist still being written', async () => {
    const fetch = answers(200);

    const answer = await settled(fetchMaster('/index.m3u8'));

    expect(answer.status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('asks again while the playlist is not written yet', async () => {
    const fetch = answers(503, 200);

    const answer = await settled(fetchMaster('/index.m3u8'));

    expect(answer.status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('gives up asking after four answers, and hands back the last', async () => {
    const fetch = answers(503, 503, 503, 503);

    const answer = await settled(fetchMaster('/index.m3u8'));

    expect(answer.status).toBe(503);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('waits longer between each ask rather than spending the module on retries', async () => {
    const start = Date.now();
    const asked: number[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        asked.push(Date.now() - start);
        return { status: 503 };
      }),
    );

    await settled(fetchMaster('/index.m3u8'));

    expect(asked).toEqual([0, 500, 1500, 3500]);
  });

  it('never asks again after a refusal', async () => {
    const fetch = answers(401);

    const answer = await settled(fetchMaster('/index.m3u8'));

    expect(answer.status).toBe(401);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('hands the request the caller signal, so an abandoned anchor drops it', async () => {
    const fetch = answers(200);
    const abort = new AbortController();

    await settled(fetchMaster('/index.m3u8', abort.signal));

    expect(fetch).toHaveBeenCalledWith('/index.m3u8', { signal: abort.signal });
  });

  it('asks nothing more once the anchor it was asked for is abandoned', async () => {
    const fetch = answers(503, 200);
    const abort = new AbortController();

    const answer = fetchMaster('/index.m3u8', abort.signal);
    abort.abort();
    await settled(answer);

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('lets a master that cannot be fetched fail to its caller', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    await expect(fetchMaster('/index.m3u8')).rejects.toThrow('offline');
  });
});

const answering = (headers: Record<string, string>) =>
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { headers })));

describe('resolveMaster', () => {
  it('believes the server that says so', async () => {
    answering({ 'X-Hls-Start': '0', 'X-Hls-Whole': '1' });

    expect(await resolveMaster('http://x/master.m3u8', 0)).toEqual({ startSec: 0, isWhole: true });
  });

  it('takes a server that says nothing for one still writing', async () => {
    answering({ 'X-Hls-Start': '1' });

    expect(await resolveMaster('http://x/master.m3u8', 3)).toEqual({ startSec: 1, isWhole: false });
  });

  it('takes a master that never answers for one still written', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));

    expect(await resolveMaster('http://x/master.m3u8', 3)).toEqual({ startSec: 3, isWhole: false });
  });
});

describe('resolveMasterStart', () => {
  it('short-circuits to 0 for a start at/near zero (no fetch)', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    expect(await resolveMasterStart('http://x/master.m3u8', 0)).toBe(0);
    expect(await resolveMasterStart('http://x/master.m3u8', 0.5)).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns the server-reported keyframe start from the X-Hls-Start header', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({ headers: { get: (k: string) => (k === 'X-Hls-Start' ? '12.5' : null) } }),
      ),
    );
    expect(await resolveMasterStart('http://x/master.m3u8', 30)).toBe(12.5);
  });

  it('keeps the requested start when the header is present but non-numeric', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ headers: { get: () => 'not-a-number' } })),
    );
    expect(await resolveMasterStart('http://x/master.m3u8', 30)).toBe(30);
  });

  it('keeps the requested start when the master names no start of its own', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ headers: { get: () => null } })),
    );
    expect(await resolveMasterStart('http://x/master.m3u8', 30)).toBe(30);
  });

  it('asks again while a file still arriving has not written the playlist', async () => {
    vi.useFakeTimers();
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({ status: 503, headers: { get: () => null } })
      .mockResolvedValue({ status: 200, headers: { get: () => '2395.5' } });
    vi.stubGlobal('fetch', fetchSpy);

    const start = resolveMasterStart('http://x/master.m3u8', 2400);
    await vi.runAllTimersAsync();

    expect(await start).toBe(2395.5);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('keeps the requested start where the playlist is never written', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ status: 503, headers: { get: () => null } })),
    );

    const start = resolveMasterStart('http://x/master.m3u8', 2400);
    await vi.runAllTimersAsync();

    expect(await start).toBe(2400);
  });

  it('keeps the requested start where the master is refused', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ status: 401, headers: { get: () => null } })),
    );

    expect(await resolveMasterStart('http://x/master.m3u8', 2400)).toBe(2400);
  });

  it('falls back to the requested start when the fetch rejects', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline'))),
    );
    expect(await resolveMasterStart('http://x/master.m3u8', 42)).toBe(42);
  });
});
