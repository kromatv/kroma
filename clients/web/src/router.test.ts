import { afterEach, expect, it, vi } from 'vitest';
import { getRouter } from './router';

const H = vi.hoisted(() => ({
  keepAppHere: vi.fn(),
  ensureSession: vi.fn(async () => {}),
  prefetchModules: vi.fn(async () => {}),
  runtime: { client: { hasAuth: true }, queryClient: {} },
}));

vi.mock('#web/shared/lib/providers/create-web-runtime', () => ({
  createWebRuntime: () => ({ ...H.runtime, ensureSession: H.ensureSession }),
}));
vi.mock('#web/shared/lib/device/app-worker', () => ({ keepAppHere: H.keepAppHere }));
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
});

it('starts the stored session exchange as it builds the router, before any route loads', () => {
  getRouter();

  expect(H.ensureSession).toHaveBeenCalledTimes(1);
});

it('reads the module list as soon as the session exchange settles', async () => {
  getRouter();

  await vi.waitFor(() =>
    expect(H.prefetchModules).toHaveBeenCalledWith(H.runtime.queryClient, H.runtime.client),
  );
});

it('keeps a built app in the browser', () => {
  vi.stubEnv('PROD', true);
  vi.stubGlobal('window', {});

  getRouter();

  expect(H.keepAppHere).toHaveBeenCalledTimes(1);
});

it('keeps nothing of a development server, nor while the pages are prerendered', () => {
  vi.stubGlobal('window', {});
  getRouter();
  vi.stubEnv('PROD', true);
  vi.stubGlobal('window', undefined);
  getRouter();

  expect(H.keepAppHere).not.toHaveBeenCalled();
});
