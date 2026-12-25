// @vitest-environment jsdom

import {
  createMemoryHistory,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

vi.mock('#web/app/root-document.component', () => ({
  RootDocument: ({ children }: PropsWithChildren) => <main>{children}</main>,
}));

import { Route } from './__root';

afterEach(cleanup);

it('draws the page once the browser has taken over the document', async () => {
  const runtime = createWebTestRuntime({});
  const home = createRoute({
    getParentRoute: () => Route,
    path: '/',
    component: () => <p>the page</p>,
  });
  const router = createRouter({
    routeTree: Route.addChildren([home]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
    context: { runtime, queryClient: runtime.queryClient },
  });

  render(<RouterProvider router={router} />);

  expect(await screen.findByText('the page')).toBeTruthy();
});
