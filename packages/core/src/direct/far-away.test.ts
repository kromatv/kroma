import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { isFarAway, isKnownFarAway } from './far-away';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function answeringAfter(ms: number, status = 200) {
  const health = vi.fn(async (_url: string, { signal }: RequestInit) => {
    await new Promise((arrive, giveUp) => {
      setTimeout(arrive, ms);
      signal?.addEventListener('abort', giveUp);
    });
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

it('knows of a far server once it was measured', async () => {
  answeringAfter(300);
  expect(isKnownFarAway('https://known.test')).toBe(false);

  await verdict('https://known.test');

  expect(isKnownFarAway('https://known.test')).toBe(true);
  expect(isKnownFarAway('https://unknown.test')).toBe(false);
});

it('measures an address once', async () => {
  const health = answeringAfter(300);
  await verdict('https://once.test');
  const asked = health.mock.calls.length;

  await expect(verdict('https://once.test')).resolves.toBe(true);

  expect(health).toHaveBeenCalledTimes(asked);
});

it('takes a server that refuses for a near one, and measures it again', async () => {
  answeringAfter(300, 503);
  await expect(verdict('https://back.test')).resolves.toBe(false);

  answeringAfter(300);

  await expect(verdict('https://back.test')).resolves.toBe(true);
});

it('finds a server far while a busy line keeps its answer, and near once it is in', async () => {
  answeringAfter(4000);
  await expect(verdict('https://busy.test')).resolves.toBe(true);
  expect(isKnownFarAway('https://busy.test')).toBe(true);

  answeringAfter(20);

  await expect(verdict('https://busy.test')).resolves.toBe(false);
  expect(isKnownFarAway('https://busy.test')).toBe(false);
});
