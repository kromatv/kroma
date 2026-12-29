import { i18n } from '@kromatv/core';
import { afterEach, expect, it, vi } from 'vitest';
import { getRouter } from './router';

const H = vi.hoisted(() => ({
  keepAppHere: vi.fn(),
  openAtSignIn: vi.fn(),
  ensureSession: vi.fn(async () => {}),
  prefetchModules: vi.fn(async () => {}),
  runtime: { client: { hasAuth: true }, queryClient: {} },
}));

vi.mock('#web/shared/lib/providers/create-web-runtime', () => ({
  createWebRuntime: () => ({ ...H.runtime, ensureSession: H.ensureSession }),
}));
vi.mock('#web/shared/lib/device/app-worker', () => ({ keepAppHere: H.keepAppHere }));
vi.mock('#web/app/sign-in-ahead', () => ({ openAtSignIn: H.openAtSignIn }));
vi.mock('#web/modules/remotes', () => ({ prefetchModules: H.prefetchModules }));
vi.mock('virtual:build-info', () => ({
  default: { version: '0.1.39', build: 7, commit: 'abc1234', dirty: false },
}));
vi.mock('#web/routeTree.gen', async () => {
  const { createRootRoute } = await import('@tanstack/react-router');
  return { routeTree: createRootRoute() };
});
vi.mock('#web/features/errors/error-page.component', () => ({
  NotFound: () => null,
  RouteError: () => null,
}));

afterEach(() => {
  vi.unstubAllEnvs();
  H.keepAppHere.mockClear();
  H.openAtSignIn.mockClear();
});

it('starts the stored session exchange as it builds the router, before any route loads', () => {
  void getRouter();

  expect(H.ensureSession).toHaveBeenCalledTimes(1);
});

it('reads the module list as soon as the session exchange settles', async () => {
  await getRouter();

  await vi.waitFor(() =>
    expect(H.prefetchModules).toHaveBeenCalledWith(H.runtime.queryClient, H.runtime.client),
  );
});

it('keeps a built app in the browser', async () => {
  vi.stubEnv('PROD', true);
  vi.stubGlobal('window', {});

  await getRouter();

  expect(H.keepAppHere).toHaveBeenCalledExactlyOnceWith({
    runs: { version: '0.1.39', build: 7, commit: 'abc1234', dirty: false },
    readHealth: expect.any(Function),
  });
});

it('keeps nothing of a development server, nor while the pages are prerendered', async () => {
  vi.stubGlobal('window', {});
  await getRouter();
  vi.stubEnv('PROD', true);
  vi.stubGlobal('window', undefined);
  await getRouter();

  expect(H.keepAppHere).not.toHaveBeenCalled();
});

it('decides where a visitor opens in their browser, and never for the page everyone is handed', async () => {
  await getRouter();
  expect(H.openAtSignIn).not.toHaveBeenCalled();
  vi.stubGlobal('window', {});

  const router = await getRouter();

  expect(H.openAtSignIn).toHaveBeenCalledExactlyOnceWith(router);
});

it('holds no outline of a page once the page is there', async () => {
  const router = await getRouter();

  expect(router.options.defaultPendingMinMs).toBe(0);
});

it('holds a view back for its words while a page opens, and no more once it is drawn', async () => {
  const opening = vi.spyOn(i18n, 'opening');
  const drawn = vi.spyOn(i18n, 'drawn');
  const router = await getRouter();
  const location = router.latestLocation;
  const change = { toLocation: location, pathChanged: true, hrefChanged: true, hashChanged: false };

  router.emit({ type: 'onBeforeNavigate', ...change });
  const calls = [opening.mock.calls.length, drawn.mock.calls.length];
  router.emit({ type: 'onResolved', ...change });

  expect(calls).toEqual([1, 0]);
  expect(drawn).toHaveBeenCalledTimes(1);
});
