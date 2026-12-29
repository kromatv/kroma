// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { myRequestsAhead, trendingAhead } from '#web/features/requests/pages-ahead';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

let user: { permissions: string[] } | undefined;

vi.mock('@kromatv/client/accounts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/client/accounts')>()),
  loadSession: () => user && { user },
}));

const fetched = vi.fn(async () => Response.json([]));

beforeEach(() => {
  user = { permissions: [] };
  fetched.mockClear();
  vi.stubGlobal('fetch', fetched);
});

const requested = () =>
  fetched.mock.calls.map(([input]: unknown[]) => new URL(String(input)).pathname);

it('asks for the requests of the reader before their page opens', async () => {
  myRequestsAhead(createWebTestRuntime({}));

  await vi.waitFor(() => expect(requested()).toEqual(['/api/requests']));
});

it('asks for what is trending before the search opens, for someone who may request', async () => {
  user = { permissions: ['requests.create'] };

  trendingAhead(createWebTestRuntime({}));

  await vi.waitFor(() => expect(requested()).toEqual(['/api/discover/trending']));
});

it('asks for nothing before the search opens, for someone who has the library alone', () => {
  trendingAhead(createWebTestRuntime({}));

  expect(requested()).toEqual([]);
});

it('asks for nothing before the search opens, for someone signed out', () => {
  user = undefined;

  trendingAhead(createWebTestRuntime({}));

  expect(requested()).toEqual([]);
});
