import { afterEach, describe, expect, it, vi } from 'vitest';
import { answersOver } from './answers';

const BASE = 'https://81.2.69.160';

type Fetch = typeof globalThis.fetch;

const failing: Fetch = async () => new Response('', { status: 502 });
const refused: Fetch = async () => {
  throw new TypeError('Failed to fetch');
};
const silent: Fetch = (_input, init) =>
  new Promise((_, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')));
  });

afterEach(() => vi.useRealTimers());

describe('answersOver', () => {
  it('asks the health of the server at that base, past every cache', async () => {
    const fetchFn = vi.fn<Fetch>(async () => new Response('{}'));

    await expect(answersOver(fetchFn)(BASE)).resolves.toBe(true);

    expect(fetchFn).toHaveBeenCalledWith(`${BASE}/api/health`, {
      cache: 'no-store',
      signal: expect.any(AbortSignal),
    });
  });

  it('takes an error status and a refused connection for nobody', async () => {
    await expect(answersOver(failing)(BASE)).resolves.toBe(false);
    await expect(answersOver(refused)(BASE)).resolves.toBe(false);
  });

  it('gives up on a silent base after five seconds', async () => {
    vi.useFakeTimers();
    const settled = vi.fn();
    void answersOver(silent)(BASE).then(settled);

    await vi.advanceTimersByTimeAsync(4999);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(settled).toHaveBeenCalledWith(false);
  });
});
