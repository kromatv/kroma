import { commit, version } from 'virtual:build-info';
import { i18n } from '@kromatv/core';
import { createRouter as createTanStackRouter } from '@tanstack/react-router';
import { openAtSignIn } from '#web/app/sign-in-ahead';
import { NotFound, RouteError } from '#web/features/errors/error-page.component';
import { prefetchModules } from '#web/modules/remotes';
import { routeTree } from '#web/routeTree.gen';
import { keepAppHere } from '#web/shared/lib/device/app-worker';
import { nextTask } from '#web/shared/lib/device/next-task';
import { createWebRuntime } from '#web/shared/lib/providers/create-web-runtime';

/** The pages and what they read from. The two halves are made in tasks of their
 * own: together they hold a phone for a tenth of a second. */
export async function getRouter() {
  const runtime = createWebRuntime({
    app: { shell: 'web', version },
    build: `${version}+${commit}`,
  });
  const inBrowser = typeof window !== 'undefined';
  if (import.meta.env.PROD && inBrowser) {
    keepAppHere();
  }
  void runtime.ensureSession().then(() => prefetchModules(runtime.queryClient, runtime.client));
  await nextTask();
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: RouteError,
    context: { runtime, queryClient: runtime.queryClient },
    defaultPreloadStaleTime: 0,
    defaultPendingMs: 150,
    defaultPendingMinMs: 0,
  });
  router.subscribe('onBeforeNavigate', () => i18n.opening());
  router.subscribe('onResolved', () => i18n.drawn());
  await nextTask();
  if (inBrowser) {
    openAtSignIn(router);
  }
  return router;
}

declare module '@tanstack/react-router' {
  interface Register {
    router: Awaited<ReturnType<typeof getRouter>>;
  }
}
