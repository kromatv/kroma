// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';

const H = vi.hoisted(() => {
  const order: string[] = [];
  const router = { name: 'the router' };
  return {
    order,
    router,
    hydrateStart: vi.fn(async () => {
      order.push('router');
      return router;
    }),
    prepareSignIn: vi.fn(async () => {
      order.push('sign-in');
    }),
    hydrateRoot: vi.fn((_at: unknown, _page: unknown) => {
      order.push('page');
    }),
    RouterProvider: () => null,
  };
});

vi.mock('@tanstack/react-start/client', () => ({ hydrateStart: H.hydrateStart }));
vi.mock('@tanstack/react-router', () => ({ RouterProvider: H.RouterProvider }));
vi.mock('react-dom/client', () => ({ hydrateRoot: H.hydrateRoot }));
vi.mock('#web/app/sign-in-ahead', () => ({ prepareSignIn: H.prepareSignIn }));

it('makes the router, asks for the sign-in page, then takes over the page', async () => {
  await import('./client');
  await vi.waitFor(() => expect(H.hydrateRoot).toHaveBeenCalledOnce());

  expect(H.order).toEqual(['router', 'sign-in', 'page']);
  expect(H.prepareSignIn).toHaveBeenCalledExactlyOnceWith(H.router);
  expect(H.hydrateRoot.mock.lastCall).toMatchObject([
    document,
    { props: { children: { type: H.RouterProvider, props: { router: H.router } } } },
  ]);
});
