import { useAppPlatform } from '@kromatv/app';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { renderToString } from 'react-dom/server';
import { expect, it } from 'vitest';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { RootDocument } from './root-document.component';

const runtime = createWebTestRuntime({});

function Page() {
  const { client } = useAppPlatform();
  const isServed = useWebRuntime() === runtime && client === runtime.client;
  return <p>{isServed ? 'the page, served' : 'the page, alone'}</p>;
}

it('draws the page with the server and the browser within its reach, before the boot screen', async () => {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <RootDocument runtime={runtime}>
          <Page />
        </RootDocument>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();

  const html = renderToString(<RouterProvider router={router} />);

  expect(html).toContain(
    '<div class="kroma-routes"><p>the page, served</p></div><div class="kroma-boot">',
  );
});
