import { expect, it, vi } from 'vitest';
import { driverAnswers, openSession } from './webdriver';

const DRIVER = 'http://localhost:8100';

function answering(...values: readonly unknown[]) {
  const left = [...values];
  const fetching = vi.fn(async (_url: string, _how: { method: string }) =>
    Response.json({ value: left.shift() }),
  );
  vi.stubGlobal('fetch', fetching);
  return fetching;
}

it('asks and tells within one session', async () => {
  const fetching = answering({ sessionId: 's1' }, 'the screen', null);

  const driver = await openSession(DRIVER, {});
  const seen = await driver.ask('/source');
  await driver.tell('/tap', { x: 1 });

  expect(seen).toBe('the screen');
  expect(fetching.mock.calls.map(([url, { method }]) => `${method} ${url}`)).toEqual([
    'POST http://localhost:8100/session',
    'GET http://localhost:8100/session/s1/source',
    'POST http://localhost:8100/session/s1/tap',
  ]);
});

it('repeats what a driver refused', async () => {
  vi.stubGlobal('fetch', async () => new Response('no such app', { status: 500 }));

  await expect(openSession(DRIVER, {})).rejects.toThrow('/session answered 500: no such app');
});

it('knows whether a driver is up', async () => {
  answering({ ready: true });
  await expect(driverAnswers(DRIVER)).resolves.toBe(true);

  vi.stubGlobal('fetch', () => Promise.reject(new Error('refused')));
  await expect(driverAnswers(DRIVER)).resolves.toBe(false);
});
