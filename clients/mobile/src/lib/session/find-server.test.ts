import { afterEach, describe, expect, it, vi } from 'vitest';
import { findServer } from './find-server';
import { asked, holdBack, makeClient, resetServers, serve } from './home-servers.fixture';

const HEALTH = {
  status: 'ok',
  name: 'Attic',
  version: '1.0.0',
  ffprobe: true,
  libraries: 1,
  items: 2,
  shows: 3,
};

const calls = () => asked.map(({ call }) => call);

afterEach(() => {
  resetServers();
  vi.useRealTimers();
});

describe('finding the server behind a typed address', () => {
  it('tries a bare host over https first', async () => {
    serve('GET https://attic.local/health', { json: HEALTH });

    const found = await findServer('  attic.local/ ', makeClient);

    expect(found).toEqual({ url: 'https://attic.local', name: 'Attic' });
    expect(calls()).toEqual(['GET https://attic.local/health']);
  });

  it('falls back to http when nothing answers over https', async () => {
    serve('GET http://attic.local:4040/health', { json: HEALTH });

    const found = await findServer('attic.local:4040', makeClient);

    expect(found.url).toBe('http://attic.local:4040');
    expect(calls()).toHaveLength(2);
  });

  it('keeps to the scheme that was typed, whatever its case', async () => {
    await expect(findServer('HTTPS://attic.local', makeClient)).rejects.toThrow();

    expect(calls()).toEqual(['GET HTTPS://attic.local/health']);
  });

  it('says what went wrong last when no server answers', async () => {
    serve('GET https://attic.local/health', { status: 502 });
    serve('GET http://attic.local/health', { status: 404 });

    await expect(findServer('attic.local', makeClient)).rejects.toThrow('failed (404)');
  });

  it('gives up on an address that keeps silent for five seconds', async () => {
    vi.useFakeTimers();
    holdBack('GET https://attic.local/health');
    serve('GET http://attic.local/health', { json: HEALTH });
    const finding = findServer('attic.local', makeClient);

    await vi.advanceTimersByTimeAsync(4999);
    const early = calls();
    await vi.advanceTimersByTimeAsync(1);

    expect(early).toEqual(['GET https://attic.local/health']);
    expect(await finding).toEqual({ url: 'http://attic.local', name: 'Attic' });
  });
});
