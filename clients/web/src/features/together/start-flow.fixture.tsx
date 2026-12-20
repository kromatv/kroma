import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { fireEvent } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { validateRoomSearch } from '#web/features/together/room-url';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

type Answer = () => Response | Promise<Response>;

const inputHost = createInputTestHost();

/** Who may watch with the viewer, as `GET /api/together/people` lists them. */
export const PEOPLE = [
  { userId: 'u-ana', name: 'Ana', avatarUrl: null },
  { userId: 'u-ben', name: 'Ben', avatarUrl: null },
];

/** A module list in which `tv.kroma.together` answers `together`, enabled or not. */
export function togetherListed({ enabled }: Readonly<{ enabled: boolean }>): Answer {
  return () =>
    Response.json([
      { id: 'tv.kroma.trailers', name: 'Trailers', enabled: true, contributes: [] },
      {
        id: 'tv.kroma.together',
        name: 'Watch together',
        enabled,
        contributes: [{ point: 'together' }],
      },
    ]);
}

/** The room `POST /api/together/rooms` answers with, on `itemId`. */
export function startedRoom(itemId: string): Answer {
  return () =>
    Response.json({
      id: 'room-1',
      itemId,
      phase: 'playing',
      anchor: { positionMs: 0, atServerMs: 0 },
      seq: 0,
      members: [],
    });
}

const bodyOf = (init: RequestInit | undefined): unknown =>
  typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body;

/** A server answering `"<METHOD> <path under /api>"` from `answers`, and 404
 *  for anything else. Resolves the bodies it was posted. */
export function stubServer(answers: Readonly<Record<string, Answer>>) {
  const fetch = vi.fn((url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace(/^\/api/, '');
    const answer = answers[`${init?.method ?? 'GET'} ${path}`];
    return Promise.resolve(
      answer ? answer() : Response.json({ error: 'not found' }, { status: 404 }),
    );
  });
  vi.stubGlobal('fetch', fetch);
  return () =>
    fetch.mock.calls.filter(([, init]) => init?.method === 'POST').map(([, init]) => bodyOf(init));
}

function titleRouter(ui: ReactNode) {
  const root = createRootRoute();
  const title = createRoute({
    getParentRoute: () => root,
    path: '/movies/$id',
    component: () => ui,
  });
  const watch = createRoute({
    getParentRoute: () => root,
    path: '/watch/$id',
    validateSearch: validateRoomSearch,
    component: () => null,
  });
  return createRouter({
    routeTree: root.addChildren([title, watch]),
    history: createMemoryHistory({ initialEntries: ['/movies/m1'] }),
  });
}

/** Draws `ui` on a title page, and answers the router that holds it and the
 *  query cache it reads through. */
export async function onTitlePage(ui: ReactNode) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const runtime = createWebTestRuntime({}, () => cache);
  const router = titleRouter(ui);
  await router.load();
  inputHost.render(
    <WebRuntimeProvider value={runtime}>
      <QueryClientProvider client={cache}>
        <I18nProvider locale="en">
          <RouterProvider router={router} />
        </I18nProvider>
      </QueryClientProvider>
    </WebRuntimeProvider>,
  );
  return { router, cache };
}

/** Press `control` as a pointer would, past the guard a panel arms as it opens. */
export function press(control: HTMLElement) {
  inputHost.clearPressGuard();
  fireEvent.click(control);
}
