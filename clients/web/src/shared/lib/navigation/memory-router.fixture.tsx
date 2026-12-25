import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  type RouteComponent,
  RouterProvider,
} from '@tanstack/react-router';
import { render } from '@testing-library/react';

const blank = () => null;

interface Visit {
  /** The address the visitor opens, `/` when left out. */
  at?: string;
  /** What every page is drawn in. */
  frame?: RouteComponent;
}

/** A real router over `pages`, what each path draws, loaded at the address a
 * visitor opens. */
export async function memoryRouter(
  pages: Record<string, RouteComponent>,
  { at = '/', frame }: Visit = {},
) {
  const root = createRootRoute({ component: frame });
  const routes = Object.entries(pages).map(([path, component]) =>
    createRoute({ getParentRoute: () => root, path, component }),
  );
  const router = createRouter({
    routeTree: root.addChildren(routes),
    history: createMemoryHistory({ initialEntries: [at] }),
  });
  await router.load();
  return router;
}

/** Draws `pages` through `memoryRouter`, and hands back the router, for where a
 * press went. */
export async function showPages(pages: Record<string, RouteComponent>, visit?: Visit) {
  const router = await memoryRouter(pages, visit);
  render(<RouterProvider router={router} />);
  return router;
}

/** A page that draws nothing, for an address a test only leaves for. */
export const NOWHERE = { $: blank };
