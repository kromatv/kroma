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

const auth = vi.hoisted(() => ({
  signIn: vi.fn<(user: { id: string }) => void>(),
  switchProfile: vi.fn<() => void>(),
}));

vi.mock('#web/features/accounts/auth-gate.component', () => ({ LoginGate: () => null }));
vi.mock('#web/shared/lib/providers/auth', async () => {
  const { useState } = await import('react');
  return {
    useAuth: () => {
      const [user, setUser] = useState<{ id: string } | null>(null);
      auth.signIn.mockImplementation(setUser);
      return { user, ready: true, switchProfile: auth.switchProfile };
    },
  };
});

import { Route } from './login';

afterEach(cleanup);

async function signedInFrom(address: string) {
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
