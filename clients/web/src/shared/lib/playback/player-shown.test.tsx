// @vitest-environment jsdom
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { usePlayerShown } from '#web/shared/lib/playback/player-shown.hook';

afterEach(cleanup);

function Probe() {
  return (
    <>
      <span>{usePlayerShown() ? 'player' : 'page'}</span>
      <Outlet />
    </>
  );
}

async function showAt(path: string) {
  const root = createRootRoute({ component: Probe });
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const player = createRoute({ getParentRoute: () => app, id: '_player' });
  const watch = createRoute({ getParentRoute: () => player, path: 'watch/$id' });
  const movies = createRoute({ getParentRoute: () => app, path: 'movies' });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([player.addChildren([watch]), movies])]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
}

describe('usePlayerShown', () => {
  it('is true on a page under the player layout', async () => {
    await showAt('/watch/1');

    expect(await screen.findByText('player')).toBeDefined();
  });

  it('is false on any other page', async () => {
    await showAt('/movies');

    expect(await screen.findByText('page')).toBeDefined();
  });
});
