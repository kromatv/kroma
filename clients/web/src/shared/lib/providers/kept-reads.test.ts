// @vitest-environment jsdom
import { forgetAccount, saveSession, UserId } from '@kromatv/client/accounts';
import { QueryClient } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';
import { memoryCaches } from '../device/cache-storage.fixture';
import { noteStart } from '../device/start-again';
import { keepReads } from './kept-reads';

const SCOPE = { baseUrl: 'https://kroma.test' };
const itemOf = (id: number | string) => ['kroma', SCOPE.baseUrl, 'media', 'item', `${id}`];
const ITEM = itemOf('a');

let browser: ReturnType<typeof memoryCaches>;
const records = () => browser.paths('kroma-kept-reads');

function signIn(id: string) {
  saveSession({
    accessToken: `access-${id}`,
    user: {
      id: UserId.parse(id),
      email: `${id}@kroma.test`,
      username: id,
      permissions: [],
      createdAt: '2026-01-01T00:00:00Z',
      hasPin: false,
    },
  });
}

async function visit(build = 'b1') {
  const queryClient = new QueryClient();
  const kept = keepReads(queryClient, SCOPE, build);
  const isRestored = await kept.restored;
  await Promise.resolve();
  return { queryClient, kept, isRestored };
}

async function visitAndRead(title: string) {
  const { queryClient, kept } = await visit();
  queryClient.setQueryData(ITEM, { title });
  globalThis.dispatchEvent(new Event('pagehide'));
  await vi.waitFor(async () => expect(await records()).not.toEqual([]));
  return kept;
}

beforeEach(() => {
  localStorage.clear();
  browser = memoryCaches();
  vi.stubGlobal('caches', browser);
});

it('has nothing to draw on the first visit', async () => {
  signIn('ada');

  expect((await visit()).isRestored).toBe(false);
});

it('draws what the last visit of the account read', async () => {
  signIn('ada');
  await visitAndRead('Dune');

  const { queryClient, isRestored } = await visit();

  expect(isRestored).toBe(true);
  expect(queryClient.getQueryData(ITEM)).toEqual({ title: 'Dune' });
});

it('draws nothing kept when the app started again for something out of date', async () => {
  signIn('ada');
  await visitAndRead('Dune');
  noteStart();

  const { queryClient, isRestored } = await visit();

  expect(isRestored).toBe(false);
  expect(queryClient.getQueryData(ITEM)).toBeUndefined();
});

it('shows one account nothing of another', async () => {
  signIn('ada');
  await visitAndRead('Dune');
  signIn('grace');

  const { queryClient, isRestored } = await visit();

  expect(isRestored).toBe(false);
  expect(queryClient.getQueryData(ITEM)).toBeUndefined();
});

it('leaves the reads of another build alone and forgets them', async () => {
  signIn('ada');
  await visitAndRead('Dune');

  const { isRestored } = await visit('b2');

  expect(isRestored).toBe(false);
  await vi.waitFor(async () => expect(await records()).toEqual([]));
});

it('keeps nothing while nobody is signed in', async () => {
  const { queryClient } = await visit();

  queryClient.setQueryData(ITEM, { title: 'Dune' });
  globalThis.dispatchEvent(new Event('pagehide'));
  await new Promise((resolve) => setTimeout(resolve, 0));

  expect(await records()).toEqual([]);
});

it('forgets what it kept for an account that is no longer remembered', async () => {
  signIn('ada');
  const kept = await visitAndRead('Dune');
  forgetAccount(UserId.parse('ada'));

  await kept.sweep();

  expect(await records()).toEqual([]);
});

it('keeps the next reads after the browser had no room for the last', async () => {
  signIn('ada');
  const { queryClient } = await visit();
  queryClient.setQueryData(ITEM, { title: 'Dune' });
  const store = await browser.open('kroma-kept-reads');
  const put = vi.spyOn(store, 'put').mockRejectedValueOnce(new Error('full'));

  globalThis.dispatchEvent(new Event('pagehide'));
  await vi.waitFor(() => expect(put).toHaveBeenCalledOnce());
  queryClient.setQueryData(ITEM, { title: 'Alien' });
  globalThis.dispatchEvent(new Event('pagehide'));

  await vi.waitFor(async () => expect(await records()).toEqual(['/b1/ada']));
});

it('does without a record that cannot be read', async () => {
  signIn('ada');
  await (await browser.open('kroma-kept-reads')).put('/b1/ada', new Response('not json'));

  expect((await visit()).isRestored).toBe(false);
});

it('does not wait for a browser that takes its time', async () => {
  signIn('ada');
  vi.useFakeTimers();
  vi.stubGlobal('caches', { open: () => new Promise(() => undefined) });

  const kept = keepReads(new QueryClient(), SCOPE, 'b1');
  await vi.advanceTimersByTimeAsync(400);

  expect(await kept.restored).toBe(false);
});

it('keeps nothing in a browser without a store, as over plain http', async () => {
  signIn('ada');
  vi.stubGlobal('caches', undefined);

  const { kept, isRestored } = await visit();

  expect(isRestored).toBe(false);
  await expect(kept.sweep()).resolves.toBeUndefined();
});

it('keeps the newest two hundred reads', async () => {
  signIn('ada');
  const { queryClient } = await visit();
  for (let at = 1; at <= 201; at += 1) {
    queryClient.setQueryData(itemOf(at), { at }, { updatedAt: at });
  }
  globalThis.dispatchEvent(new Event('pagehide'));
  await vi.waitFor(async () => expect(await records()).not.toEqual([]));

  const next = await visit();

  expect(next.queryClient.getQueryData(itemOf(1))).toBeUndefined();
  expect(next.queryClient.getQueryData(itemOf(2))).toEqual({ at: 2 });
  expect(next.queryClient.getQueryData(itemOf(201))).toEqual({ at: 201 });
});

it('gives the reads to whoever was signed in as they were taken', async () => {
  signIn('ada');
  const { queryClient } = await visit();
  queryClient.setQueryData(ITEM, { title: 'Dune' });

  globalThis.dispatchEvent(new Event('pagehide'));
  signIn('grace');

  await vi.waitFor(async () => expect(await records()).toEqual(['/b1/ada']));
});

it('keeps nothing where there is no page, as on a server', async () => {
  signIn('ada');
  await visitAndRead('Dune');
  vi.stubGlobal('window', undefined);

  const kept = keepReads(new QueryClient(), SCOPE, 'b1');

  expect(await kept.restored).toBe(false);
});
