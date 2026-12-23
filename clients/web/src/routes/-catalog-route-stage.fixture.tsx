import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import { Sidebar } from '@kromatv/ui/kit';
import { QueryClient } from '@tanstack/react-query';
import { type AnyRoute, RouterProvider } from '@tanstack/react-router';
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
import { routerAt } from './-route-router.fixture';

/** Opens `at` on a catalog route that answers `path`, its loader run and
 *  nothing drawn. */
export async function load(route: AnyRoute, path: string, at: string) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const runtime = createWebTestRuntime({ sessionToken: 'ana-access' }, () => cache);
  const router = await routerAt(route, { id: `/_app${path}`, path, at }, runtime);
  return { router, runtime };
}

const PLATFORM = testPlatform();

/** Opens `at` as `load` does and draws its page for a signed-in viewer. Hands
 *  back the address it ended on. */
export async function visit(route: AnyRoute, path: string, at: string) {
  const { router, runtime } = await load(route, path, at);
  await act(() => {
    pageHost.render(
      <PageProviders runtime={runtime} auth={{ user: person('ana', ['requests.create']) }}>
        <AppPlatformContext value={PLATFORM}>
          <WatchedProvider>
            <MyListProvider>
              <ReactionsProvider>
                <Sidebar.Root>
                  <RouterProvider router={router} />
                </Sidebar.Root>
              </ReactionsProvider>
            </MyListProvider>
          </WatchedProvider>
        </AppPlatformContext>
      </PageProviders>,
    );
    return settled();
  });
  return router.state.location.pathname;
}
