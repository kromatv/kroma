import {
  type AnyRoute,
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act } from '@testing-library/react';
import { vi } from 'vitest';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import {
  nothing,
  PageProviders,
  pageHost,
  settled,
} from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

interface RouteVisit {
  /** The path the route answers, with its params. */
  path: string;
  /** The address the visitor opens. */
  at: string;
  /** The domains of the client the test answers for. */
  client?: object;
  auth?: Partial<AuthValue>;
}

/** Opens an address of a real router that knows `route` alone, whose guards,
 * loader and page run as they do in the app. Hands back the router, for where
 * the visit ended. */
export async function visitRoute(route: AnyRoute, { path, at, client = {}, auth }: RouteVisit) {
  vi.spyOn(window, 'scrollTo').mockImplementation(nothing);
  const runtime = createWebTestRuntime(client);
  const root = createRootRouteWithContext<object>()();
  const page = createRoute({ ...route.options, getParentRoute: () => root, path });
  const rest = createRoute({ getParentRoute: () => root, path: '$', component: () => null });
  const router = createRouter({
    routeTree: root.addChildren([page, rest]),
    history: createMemoryHistory({ initialEntries: [at] }),
    context: { runtime, queryClient: runtime.queryClient },
  });
  await router.load();
  await act(() => {
    pageHost.render(
      <PageProviders runtime={runtime} auth={auth}>
        <RouterProvider router={router} />
      </PageProviders>,
    );
    return settled();
  });
  return router;
}
