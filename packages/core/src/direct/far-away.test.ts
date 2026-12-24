import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { isFarAway } from './far-away';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function answeringAfter(ms: number, status = 200) {
  const health = vi.fn(async () => {
    await new Promise((arrive) => setTimeout(arrive, ms));
    return Response.json({ status: 'ok' }, { status });
  });
  vi.stubGlobal('fetch', health);
  return health;
}

async function verdict(base: string) {
  const pending = isFarAway(base);
  await vi.runAllTimersAsync();
  return pending;
}

it.each([
  ['far', 101, true],
  ['near', 100, false],
])('finds a server that answers after a while %s', async (where, ms, far) => {
  answeringAfter(ms);

  await expect(verdict(`https://${where}.test`)).resolves.toBe(far);
});

it('measures an address once', async () => {
  const health = answeringAfter(300);
  await verdict('https://once.test');
  const asked = health.mock.calls.length;

  await expect(verdict('https://once.test')).resolves.toBe(true);

  expect(health).toHaveBeenCalledTimes(asked);
});

it('takes a silent server for a near one, and measures it again', async () => {
  answeringAfter(300, 503);
  await expect(verdict('https://back.test')).resolves.toBe(false);

  answeringAfter(300);

  await expect(verdict('https://back.test')).resolves.toBe(true);
});
