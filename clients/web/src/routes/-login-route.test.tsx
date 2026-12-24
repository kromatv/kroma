// @vitest-environment jsdom

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

interface Held {
  first: { id: string } | null;
}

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
vi.mock('#web/features/accounts/auth-gate.component', () => ({ LoginGate: () => null }));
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

import { Route } from './login';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  auth.first = null;
  kids.asked.mockReturnValue(false);
});

async function openAt(address: string) {
  const root = createRootRoute({ notFoundComponent: () => null });
  const login = createRoute({
    validateSearch: Route.options.validateSearch,
    component: Route.options.component,
    path: '/login',
    getParentRoute: () => root,
  });
  const router = createRouter({
    routeTree: root.addChildren([login]),
    history: createMemoryHistory({ initialEntries: [address] }),
  });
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

it('does not bounce somebody who arrives signed in before the session is dropped', async () => {
  auth.first = { id: 'u1' };

  const router = await openAt('/login');

  expect(router.state.location.pathname).toBe('/login');
});
