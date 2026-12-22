import { Sidebar } from '@kromatv/ui/kit';
import { QueryClient } from '@tanstack/react-query';
import {
  type AnyRoute,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act } from '@testing-library/react';
import { MyListProvider } from '#web/shared/lib/providers/mylist';
import {
  pageHost,
  PageProviders,
  person,
  settled,
} from '#web/shared/lib/providers/page-stage.fixture';
import { ReactionsProvider } from '#web/shared/lib/providers/reactions';
import { WatchedProvider } from '#web/shared/lib/providers/watched';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

/** Opens `address` on a router that knows `route` at `path`, its loader run and
 *  nothing drawn. */
export async function load(route: AnyRoute, path: string, address: string) {
  const root = createRootRoute();
  Object.assign(route.options, { id: `/_app${path}`, path, getParentRoute: () => root });
  const elsewhere = createRoute({ getParentRoute: () => root, path: '$', component: () => null });
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const runtime = createWebTestRuntime({ sessionToken: 'ana-access' }, () => cache);
  const router = createRouter({
    routeTree: root.addChildren([route, elsewhere]),
    history: createMemoryHistory({ initialEntries: [address] }),
    context: { runtime, queryClient: cache },
  });
  await router.load();
  return { router, runtime };
}

/** Opens `address` as `load` does and draws its page for a signed-in viewer.
 *  Hands back the address it ended on. */
export async function visit(route: AnyRoute, path: string, address: string) {
  const { router, runtime } = await load(route, path, address);
  await act(() => {
    pageHost.render(
      <PageProviders runtime={runtime} auth={{ user: person('ana', ['requests.create']) }}>
        <WatchedProvider>
          <MyListProvider>
            <ReactionsProvider>
              <Sidebar.Root>
                <RouterProvider router={router} />
              </Sidebar.Root>
            </ReactionsProvider>
          </MyListProvider>
        </WatchedProvider>
      </PageProviders>,
    );
    return settled();
  });
  return router.state.location.pathname;
}
