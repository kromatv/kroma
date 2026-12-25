import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import { type AnyRoute, RouterProvider } from '@tanstack/react-router';
import { act } from '@testing-library/react';
import { vi } from 'vitest';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import {
  nothing,
  PageProviders,
  pageHost,
  settled,
} from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { type RouteAddress, routerAt } from './-route-router.fixture';

interface RouteVisit extends RouteAddress {
  /** The domains of the client the test answers for. */
  client?: object;
  runtime?: WebRuntime;
  auth?: Partial<AuthValue>;
}

/** Opens an address of a route, whose guards, loader and page run as they do
 * in the app. Hands back the router, for where the visit ended. */
export async function visitRoute(route: AnyRoute, visit: RouteVisit) {
  const { client = {}, runtime = createWebTestRuntime(client), auth, ...address } = visit;
  vi.spyOn(window, 'scrollTo').mockImplementation(nothing);
  const router = await routerAt(route, address, runtime);
  const platform = testPlatform({ client: runtime.client });
  await act(() => {
    pageHost.render(
      <PageProviders runtime={runtime} auth={auth}>
        <AppPlatformContext value={platform}>
          <RouterProvider router={router} />
        </AppPlatformContext>
      </PageProviders>,
    );
    return settled();
  });
  return router;
}
