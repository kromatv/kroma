import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getReady, takeReady } from './got-ready';

const HEAT = 'https://kroma.test/api/items/i1/hls/copy/900/0/index.m3u8?copy=aac&t=morning';
const MINUTE_MS = 60_000;

const answers = (status: number) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status })));

beforeEach(() => {
  vi.useFakeTimers();
  answers(202);
});

afterEach(() => {
  takeReady(HEAT);
});

describe('a film the server was asked to get ready', () => {
  it('is ready for the first player that opens it', async () => {
    await getReady(HEAT);

    expect([takeReady(HEAT), takeReady(HEAT)]).toEqual([true, false]);
  });

  it('is the same one with a newer ticket and a subtitle', async () => {
    await getReady(HEAT);

    expect(takeReady(HEAT.replace('t=morning', 't=noon&subtitle=3'))).toBe(true);
  });

  it('is another one from another second', async () => {
    await getReady(HEAT);

    expect(takeReady(HEAT.replace('/900/', '/901/'))).toBe(false);
  });

  it('is not counted on once the server may have let it go', async () => {
    await getReady(HEAT);

    vi.advanceTimersByTime(2 * MINUTE_MS);

    expect(takeReady(HEAT)).toBe(false);
  });

  it('is not ready when the server refused', async () => {
    answers(503);

    await getReady(HEAT);

    expect(takeReady(HEAT)).toBe(false);
  });

  it('is not ready when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Network request failed')));

    await getReady(HEAT);

    expect(takeReady(HEAT)).toBe(false);
  });
});
