// @vitest-environment jsdom

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

interface Held {
  first: { id: string } | null;
}

const stored = vi.hoisted(() => ({ authed: true }));
const config = vi.fn<() => Response>();
const splash = vi.fn(() => Response.json([]));
const gate = vi.hoisted(() => vi.fn<(props: object) => null>(() => null));

const auth = vi.hoisted(() => {
  const held: Held = { first: null };
  return Object.assign(held, {
    signIn: vi.fn<(user: { id: string }) => void>(),
    switchProfile: vi.fn<() => void>(),
  });
});

const kids = vi.hoisted(() => ({ asked: vi.fn<(userId: string) => boolean>(() => false) }));

vi.mock('@kromatv/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/core')>()),
  kidsProfileAsked: kids.asked,
}));
vi.mock('#web/features/accounts/auth-gate.component', () => ({ LoginGate: gate }));
vi.mock('#web/shared/lib/connection/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#web/shared/lib/connection/api')>()),
  isAuthed: () => stored.authed,
}));
vi.mock('#web/shared/lib/providers/auth', async () => {
  const { useState } = await import('react');
  return {
    useAuth: () => {
      const [user, setUser] = useState(auth.first);
      auth.signIn.mockImplementation(setUser);
      return { user, ready: true, switchProfile: auth.switchProfile };
    },
  };
});

import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { Route } from './login';

beforeEach(() => {
  config.mockImplementation(() => Response.json({ publicUserList: false, hasAccounts: true }));
  vi.stubGlobal('fetch', async (asked: unknown) =>
    new URL(String(asked)).pathname === '/api/splash' ? splash() : config(),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  stored.authed = true;
  vi.clearAllMocks();
  auth.first = null;
  kids.asked.mockReturnValue(false);
});

const load = (context: object) =>
  Reflect.apply(Object(Route.options.loader), undefined, [{ context }]);

function routerAt(address: string) {
  const root = createRootRoute({ notFoundComponent: () => null });
  const login = createRoute({
    validateSearch: Route.options.validateSearch,
    loader: ({ context }) => load(context),
    component: Route.options.component,
    path: '/login',
    getParentRoute: () => root,
  });
  const runtime = createWebTestRuntime({});
  return createRouter({
    routeTree: root.addChildren([login]),
    context: { runtime, queryClient: runtime.queryClient },
    history: createMemoryHistory({ initialEntries: [address] }),
  });
}

async function openAt(address: string) {
  const router = routerAt(address);
  render(<RouterProvider router={router} />);
  await waitFor(() => expect(router.state.status).toBe('idle'));
  return router;
}

async function signedInFrom(address: string) {
  const router = await openAt(address);

  act(() => auth.signIn({ id: 'u1' }));

  await waitFor(() => expect(router.state.location.pathname).not.toBe('/login'));
  return router.state.location;
}

it('sends a person who signed in back to where they were, down to the part after the #', async () => {
  const asked = '/admin/remote?tab=plus#plus=KROMA-1';

  const { pathname, search, hash } = await signedInFrom(
    `/login?redirect=${encodeURIComponent(asked)}`,
  );

  expect({ pathname, search, hash }).toEqual({
    pathname: '/admin/remote',
    search: { tab: 'plus' },
    hash: 'plus=KROMA-1',
  });
});

it('sends them home when they came from nowhere', async () => {
  const { pathname } = await signedInFrom('/login');

  expect(pathname).toBe('/');
});

it('sends whoever asked for a Kids profile to make one, wherever they came from', async () => {
  kids.asked.mockImplementation((userId) => userId === 'u1');

  const { pathname } = await signedInFrom('/login?redirect=%2Fmovies');

  expect(pathname).toBe('/admin/users');
});

it('drops the session once on arrival, so the profiles show', async () => {
  await openAt('/login');

  expect(auth.switchProfile).toHaveBeenCalledOnce();
});

it('drops nothing when no session is stored on this device', async () => {
  stored.authed = false;

  await openAt('/login');

  expect(auth.switchProfile).not.toHaveBeenCalled();
});

it('opens on what the server allows, its pictures already asked for', async () => {
  await openAt('/login');

  await waitFor(() =>
    expect(gate.mock.lastCall?.[0]).toEqual({
      config: { publicUserList: false, hasAccounts: true },
    }),
  );
  expect(splash).toHaveBeenCalledOnce();
});

it('opens before its form is drawn, so the page answers in between', async () => {
  const router = routerAt('/login');
  await router.load();

  renderToString(<RouterProvider router={router} />);

  expect(router.state.location.pathname).toBe('/login');
  expect(gate).not.toHaveBeenCalled();
});

it('opens on the profiles when the server does not say, without asking twice', async () => {
  config.mockImplementation(() => new Response(null, { status: 404 }));

  await openAt('/login');

  await waitFor(() =>
    expect(gate.mock.lastCall?.[0]).toEqual({
      config: { publicUserList: true, hasAccounts: true },
    }),
  );
  expect(config).toHaveBeenCalledOnce();
});

it('does not bounce somebody who arrives signed in before the session is dropped', async () => {
  auth.first = { id: 'u1' };

  const router = await openAt('/login');

  expect(router.state.location.pathname).toBe('/login');
});
