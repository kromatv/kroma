// @vitest-environment jsdom
import { saveSession, UserId } from '@kromatv/client/accounts';
import { createQueryClient } from '@kromatv/client/query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askAhead } from '../connection/answers-ahead';
import { keepAsks } from '../connection/kept-asks';
import { memoryCaches } from '../device/cache-storage.fixture';
import { createWebRuntime } from './create-web-runtime';

describe('router-owned API state', () => {
  it('keeps credentials, query factories and cached data independent between routers', () => {
    const a = createWebRuntime({
      client: createQueryClient({ baseUrl: 'http://a.test', authToken: 'a' }),
    });
    const b = createWebRuntime({
      client: createQueryClient({ baseUrl: 'http://b.test', authToken: 'b' }),
    });
    a.queryClient.setQueryData(['private'], 'alice');
    expect(b.queryClient.getQueryData(['private'])).toBeUndefined();
    expect(a.queries.userQueries.sessions().queryKey).not.toEqual(
      b.queries.userQueries.sessions().queryKey,
    );
    a.client.setAuthToken(undefined);
    expect(b.client.sessionToken).toBe('b');
    a.queryClient.clear();
    b.queryClient.clear();
  });
});

it('reads the answers asked for before the app had loaded', async () => {
  const server = vi.fn(async () => Response.json([]));
  vi.stubGlobal('fetch', server);
  void askAhead('/api/splash', { search: '?draw=7' });

  const covers = await createWebRuntime().client.media.splash();

  expect(covers).toEqual([]);
  expect(server).toHaveBeenCalledOnce();
});

it('answers a page of the console with what was asked as it was about to open', async () => {
  const server = vi.fn<typeof fetch>(async () => Response.json([]));
  vi.stubGlobal('fetch', server);
  keepAsks('/admin/sessions', ['/api/sessions']);
  const { asks, client } = createWebRuntime();
  client.setAuthToken('bearer-1');
  await client.media.splash();

  asks.askFor('/admin/sessions');
  await client.fetch(`${client.baseUrl}/api/sessions`, { headers: client.authHeaders() });

  expect(server).toHaveBeenCalledTimes(2);
});

async function isSettled(promise: Promise<unknown>): Promise<boolean> {
  let settled = false;
  void promise.then(() => {
    settled = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  return settled;
}

describe('ensureDrawable', () => {
  const user = {
    id: UserId.parse('ada'),
    email: 'ada@kroma.test',
    username: 'ada',
    permissions: [],
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  };
  let answerExchange: (answer: Response) => void;

  function visit() {
    const exchange = new Promise<Response>((resolve) => {
      answerExchange = resolve;
    });
    const fetch = vi.fn(() => exchange);
    const client = createQueryClient({ baseUrl: 'http://a.test', fetch });
    return { runtime: createWebRuntime({ client, build: 'b1' }), fetch };
  }

  beforeEach(() => {
    vi.stubGlobal('caches', memoryCaches());
    saveSession({ accessToken: 'access-1', user });
  });

  it('waits for the session when this browser kept nothing of the account', async () => {
    const { runtime } = visit();

    const drawable = runtime.ensureDrawable();
    const before = await isSettled(drawable);
    answerExchange(Response.json({ token: 'session-1', user }));
    await drawable;

    expect(before).toBe(false);
    expect(runtime.client.sessionToken).toBe('session-1');
  });

  it('settles with what this browser kept, the session asked for meanwhile', async () => {
    const cache = await caches.open('kroma-kept-reads');
    await cache.put('/b1/ada', Response.json([]));
    const { runtime, fetch } = visit();

    await runtime.ensureDrawable();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(runtime.client.sessionToken).toBeUndefined();
  });
});
