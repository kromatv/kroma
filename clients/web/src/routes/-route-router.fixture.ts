import {
  type AnyRoute,
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import type { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

export interface RouteAddress {
  /** The path the route answers, with its params. */
  path: string;
  /** The address the visitor opens. */
  at: string;
  /** What the route tree calls the route, where that is not its path. */
  id?: string;
}

/** A real router that knows `route` alone, opened at an address: the guards and
 * the loader have run, and nothing is drawn. */
export async function routerAt(
  route: AnyRoute,
  { path, at, id = path }: RouteAddress,
  runtime: ReturnType<typeof createWebTestRuntime>,
) {
  const root = createRootRouteWithContext<object>()();
  Object.assign(route.options, { id, path, getParentRoute: () => root });
  const rest = createRoute({ getParentRoute: () => root, path: '$', component: () => null });
  const router = createRouter({
    routeTree: root.addChildren([route, rest]),
    history: createMemoryHistory({ initialEntries: [at] }),
    context: { runtime, queryClient: runtime.queryClient },
  });
  await router.load();
  return router;
}
