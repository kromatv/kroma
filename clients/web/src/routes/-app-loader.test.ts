import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const H = vi.hoisted(() => ({ authed: true }));
vi.mock('#web/shared/lib/connection/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#web/shared/lib/connection/api')>()),
  isAuthed: () => H.authed,
}));

vi.mock('#web/app/sidebar.component', () => ({
  AppSidebar: () => null,
  MobileTopbar: () => null,
}));

import { Route } from './_app';

const fetched = vi.fn(async () => Response.json({ unread: 0, items: [] }));

const handed = (context: object) => ({ context }) as never;

async function open(ensureDrawable: () => Promise<void>) {
  const { beforeLoad } = Route.options;
  if (typeof beforeLoad !== 'function') {
    throw new Error('the app layout opens with a function');
  }
  const runtime = { ...createWebTestRuntime({}), ensureDrawable };
  await beforeLoad(handed({ runtime }));
}

async function load(client = {}) {
  const runtime = createWebTestRuntime(client);
  const loader = Route.options.loader;
  if (typeof loader !== 'function') {
    throw new Error('the app layout loads with a function');
  }
  await loader(handed({ runtime, queryClient: runtime.queryClient }));
}

const requestedPaths = () =>
  fetched.mock.calls.map(([input]: unknown[]) => new URL(String(input)).pathname);

beforeEach(() => {
  H.authed = true;
  vi.stubGlobal('fetch', fetched);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('starts the notification bell beside the page rather than after it', async () => {
  await load();

  expect(requestedPaths()).toContain('/api/notifications');
});

it('measures how far the server is beside the page', async () => {
  await load({ baseUrl: 'http://far.test' });

  expect(requestedPaths()).toContain('/api/health');
});

it('asks for nothing before an account is signed in', async () => {
  H.authed = false;

  await load();

  expect(fetched).not.toHaveBeenCalled();
});

it('opens a page once there is something to draw for the account', async () => {
  const ensureDrawable = vi.fn(async () => undefined);

  await open(ensureDrawable);
  H.authed = false;
  await open(ensureDrawable);

  expect(ensureDrawable).toHaveBeenCalledTimes(1);
});
