import { commit, version } from 'virtual:build-info';
import { createRouter as createTanStackRouter } from '@tanstack/react-router';
import { NotFound, RouteError } from '#web/features/errors/error-page.component';
import { prefetchModules } from '#web/modules/remotes';
import { routeTree } from '#web/routeTree.gen';
import { keepAppHere } from '#web/shared/lib/device/app-worker';
import { createWebRuntime } from '#web/shared/lib/providers/create-web-runtime';

export function getRouter() {
  const runtime = createWebRuntime({
    app: { shell: 'web', version },
    build: `${version}+${commit}`,
  });
  if (import.meta.env.PROD && typeof window !== 'undefined') {
    keepAppHere();
  }
  void runtime.ensureSession().then(() => prefetchModules(runtime.queryClient, runtime.client));
  return createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: RouteError,
    context: { runtime, queryClient: runtime.queryClient },
    defaultPreloadStaleTime: 0,
    defaultPendingMs: 150,
    defaultPendingMinMs: 400,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
