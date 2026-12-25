// @vitest-environment jsdom
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { openAtSignIn, prepareSignIn } from './sign-in-ahead';

const H = vi.hoisted(() => ({ authed: false }));

vi.mock('#web/shared/lib/connection/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#web/shared/lib/connection/api')>()),
  isAuthed: () => H.authed,
}));

const FILM = {
  kind: 'movie',
  title: 'Alien',
  year: 1979,
  backdropUrl: '/api/images/alien.webp',
  trending: false,
};

const config = vi.fn(async () => Response.json({ publicUserList: false, hasAccounts: true }));
const splash = vi.fn(async () => Response.json([FILM]));

const isFor = (path: string, asked: unknown) => new URL(String(asked)).pathname === path;

function openedAt(address: string) {
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const pageOf = (path: string) => createRoute({ getParentRoute: () => root, path });
  const runtime = createWebTestRuntime({});
  return createRouter({
    routeTree: root.addChildren([
      app.addChildren([createRoute({ getParentRoute: () => app, path: '$' })]),
      pageOf('admin'),
      pageOf('login'),
      pageOf('join'),
    ]),
    history: createMemoryHistory({ initialEntries: [address] }),
    context: { runtime, queryClient: runtime.queryClient },
  });
}

const preloaded = () => document.head.querySelector('link[rel="preload"][as="image"]');

beforeEach(() => {
  vi.stubGlobal('fetch', (asked: unknown) => (isFor('/api/splash', asked) ? splash() : config()));
});

afterEach(() => {
  H.authed = false;
  preloaded()?.remove();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('openAtSignIn', () => {
  it.each(['/', '/movies?sort=added#top', '/admin', '/no-such-page'])(
    'opens %s at the sign-in page for a visitor with no account, and remembers it',
    (address) => {
      const router = openedAt(address);

      openAtSignIn(router);

      expect(router.history.location.href).toBe(`/login?redirect=${encodeURIComponent(address)}`);
      expect(router.history).toHaveLength(1);
    },
  );

  it('leaves whoever has an account where they asked to go', () => {
    H.authed = true;
    const router = openedAt('/movies?sort=added');

    openAtSignIn(router);

    expect(router.history.location.href).toBe('/movies?sort=added');
  });

  it.each(['/join?token=abc', '/login?redirect=%2Fmovies'])(
    'leaves %s open, which needs no account',
    (address) => {
      const router = openedAt(address);

      openAtSignIn(router);

      expect(router.history.location.href).toBe(address);
    },
  );
});

describe('prepareSignIn', () => {
  it('asks for the page, how the server signs people in, and its first picture', async () => {
    const router = openedAt('/login');
    const chunk = vi.spyOn(router, 'loadRouteChunk');

    await prepareSignIn(router);

    expect(chunk).toHaveBeenCalledExactlyOnceWith(router.routesByPath['/login']);
    await vi.waitFor(() =>
      expect(preloaded()?.getAttribute('href')).toBe(
        'http://kroma.test/api/images/alien.webp?w=960',
      ),
    );
    expect(config).toHaveBeenCalledOnce();
  });

  it('asks for no picture of a server that has none to show, or does not answer', async () => {
    splash
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));

    await prepareSignIn(openedAt('/login'));
    await prepareSignIn(openedAt('/login'));
    await vi.waitFor(() => expect(splash).toHaveBeenCalledTimes(2));

    expect(preloaded()).toBeNull();
  });

  it('asks for nothing on another page', async () => {
    await prepareSignIn(openedAt('/join'));

    expect(config).not.toHaveBeenCalled();
    expect(splash).not.toHaveBeenCalled();
  });
});
