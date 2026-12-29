import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useConsoleAtHand, usePagesAtHand } from '#web/app/use-pages-at-hand.hook';

const prepareShaka = vi.hoisted(() => vi.fn());

vi.mock('#web/features/playback/engine/shaka-engine', () => ({ prepareShaka }));

const blank = () => null;

function ReaderPage() {
  usePagesAtHand();
  return null;
}

function ConsolePage() {
  useConsoleAtHand();
  return null;
}

async function open(component = ReaderPage) {
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const page = (path: string) => createRoute({ getParentRoute: () => app, path, component: blank });
  const start = createRoute({ getParentRoute: () => app, path: '/start', component });
  const admin = createRoute({ getParentRoute: () => root, path: '/admin', component: blank });
  const users = createRoute({ getParentRoute: () => admin, path: '/users', component: blank });
  const pages = [start, page('/movies/$id'), page('/search')];
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren(pages), admin.addChildren([users])]),
    history: createMemoryHistory({ initialEntries: ['/start'] }),
  });
  await router.load();
  const fetchCode = vi.spyOn(router, 'loadRouteChunk');
  render(<RouterProvider router={router} />);
  return fetchCode;
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  prepareShaka.mockClear();
});

it('fetches the pages of a reader and the player once the first page has settled', async () => {
  const fetchCode = await open();
  await pass(2999);
  expect(prepareShaka).not.toHaveBeenCalled();

  await pass(1);

  expect(prepareShaka).toHaveBeenCalledTimes(1);
  expect(fetchCode.mock.calls.map(([route]) => route.fullPath)).toEqual([
    '/start',
    '/movies/$id',
    '/search',
  ]);
});

it('fetches the pages of the console once it has been opened', async () => {
  const fetchCode = await open(ConsolePage);

  await pass(3000);

  expect(fetchCode.mock.calls.map(([route]) => route.fullPath)).toEqual(['/admin/users']);
  expect(prepareShaka).not.toHaveBeenCalled();
});

it('leaves them for later when that page is gone before', async () => {
  await open();
  await pass(1000);

  cleanup();
  await pass(5000);

  expect(prepareShaka).not.toHaveBeenCalled();
});

it('leaves a page that cannot be fetched to whoever opens it', async () => {
  const fetchCode = await open();
  fetchCode.mockRejectedValue(new Error('offline'));

  await pass(3000);

  expect(fetchCode).toHaveBeenCalled();
});
