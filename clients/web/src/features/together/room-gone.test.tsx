// @vitest-environment jsdom
import { I18nProvider } from '@kromatv/ui';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RoomGone } from '#web/features/together/room-gone.component';

afterEach(cleanup);

async function open() {
  const root = createRootRoute();
  const home = createRoute({ getParentRoute: () => root, path: '/', component: () => null });
  const link = createRoute({
    getParentRoute: () => root,
    path: '/together/$roomId',
    component: RoomGone,
  });
  const router = createRouter({
    routeTree: root.addChildren([home, link]),
    history: createMemoryHistory({ initialEntries: ['/together/room-1'] }),
  });
  await router.load();
  render(
    <I18nProvider locale="en">
      <RouterProvider router={router} />
    </I18nProvider>,
  );
}

describe('RoomGone', () => {
  it('says the room is over', async () => {
    await open();

    expect(await screen.findByText('Watching together has ended.')).toBeTruthy();
  });

  it('offers one way home', async () => {
    await open();

    const home = await screen.findByLabelText('Back to home');

    expect(home.getAttribute('href')).toBe('/');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});
