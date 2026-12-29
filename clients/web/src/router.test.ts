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
vi.mock('virtual:build-info', () => ({ version: '0.1.39', commit: 'abc1234' }));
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

  expect(H.keepAppHere).toHaveBeenCalledTimes(1);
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
