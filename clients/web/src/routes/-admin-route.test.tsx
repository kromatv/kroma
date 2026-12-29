import { screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { person } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { visitRoute } from './-route-stage.fixture';
import { Route } from './admin';

vi.mock('#web/features/admin/shell.component', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => (
    <section aria-label="console">{children}</section>
  ),
}));

const REFUSED = "You don't have access to server administration.";

const openAs = (permissions: string[]) =>
  visitRoute(Route, {
    path: '/admin',
    at: '/admin',
    auth: { user: person('ana', permissions) },
  });

it.each(['users.manage', 'library.manage', 'settings.manage', 'requests.manage'])(
  'opens the console to an account that holds %s',
  async (permission) => {
    await openAs(['playback', permission]);

    expect(screen.getByRole('region', { name: 'console' })).toBeTruthy();
    expect(screen.queryByText(REFUSED)).toBeNull();
  },
);

it('tells an account that manages nothing that it has no access', async () => {
  await openAs(['playback', 'requests.create']);

  expect(screen.getByText(REFUSED)).toBeTruthy();
  expect(screen.queryByRole('region', { name: 'console' })).toBeNull();
});

it('sends a visitor who is not signed in to the sign-in screen', async () => {
  const router = await visitRoute(Route, { path: '/admin', at: '/admin' });

  expect(router.state.location.pathname).toBe('/login');
});

it('shows nothing before the session is ready', async () => {
  const router = await visitRoute(Route, { path: '/admin', at: '/admin', auth: { ready: false } });

  expect(router.state.location.pathname).toBe('/admin');
  expect(document.body.textContent).toBe('');
});

it('asks at once for what the page asked when it last opened', async () => {
  const runtime = createWebTestRuntime({});
  const askFor = vi.spyOn(runtime.asks, 'askFor');

  await visitRoute(Route, { path: '/admin', at: '/admin', runtime });

  expect(askFor).toHaveBeenCalledWith('/admin');
});
