// @vitest-environment jsdom

import { AppPlatformContext, type LandscapeTile } from '@kromatv/app';
import { listedRoom, stubServer, testPlatform, togetherListed } from '@kromatv/app/test';
import { I18nProvider } from '@kromatv/ui';
import { Sidebar } from '@kromatv/ui/kit';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { announce, openedSockets } from '#web/shared/lib/events/event-socket.fixture';
import { imageUrl } from '#web/shared/lib/connection/api';
import { makeQueryClient } from '#web/shared/lib/providers/query';
import { createWebTestClient } from '#web/shared/lib/providers/web-runtime.fixture';
import { openRoom } from '#web/shared/ui/navigation/room-navigation';

const viewer = vi.hoisted((): { user: { id: string; kids?: boolean } | null } => ({
  user: { id: 'u-max' },
}));

vi.mock('#web/shared/lib/providers/auth', () => ({ useAuth: () => viewer }));
vi.mock('@kromatv/app', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  LandscapeRail: ({ tiles }: { tiles: readonly LandscapeTile[] }) =>
    tiles.map((tile) => (
      <button key={tile.key} type="button" aria-label={tile.title} onClick={tile.onPress}>
        {tile.detail}
        {tile.over}
      </button>
    )),
}));

import { RoomsRow } from './rooms-row.component';

type Rooms = () => Response;

const HEADING = { name: 'Watching together now' };

const listing =
  (rooms: unknown[]): Rooms =>
  () =>
    Response.json(rooms);

function serving(rooms: Rooms, modules = togetherListed({ enabled: true })) {
  stubServer({
    'GET /modules': modules,
    'GET /together/rooms': rooms,
    'GET /items/m1': () => Response.json(mediaItem({ id: 'm1', title: 'Dune' })),
    'GET /items/m2': () => Response.json(mediaItem({ id: 'm2', title: 'Arrival' })),
  });
}

function homeRouter() {
  const root = createRootRoute();
  const home = createRoute({ getParentRoute: () => root, path: '/', component: RoomsRow });
  const room = createRoute({
    getParentRoute: () => root,
    path: '/together/$roomId',
    component: () => null,
  });
  return createRouter({
    routeTree: root.addChildren([home, room]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
}

async function onHome() {
  const cache = makeQueryClient();
  cache.setDefaultOptions({ queries: { ...cache.getDefaultOptions().queries, retry: false } });
  const client = createWebTestClient({ sessionToken: 'bearer' });
  const router = homeRouter();
  const platform = testPlatform({ client, imageUrl, openRoom: (room) => openRoom(router, room) });
  await router.load();
  await act(async () => {
    render(
      <AppPlatformContext value={platform}>
        <QueryClientProvider client={cache}>
          <I18nProvider locale="en">
            <Sidebar.Root>
              <RouterProvider router={router} />
            </Sidebar.Root>
          </I18nProvider>
        </QueryClientProvider>
      </AppPlatformContext>,
    );
  });
  return { router, cache };
}

const asked = () => JSON.stringify(vi.mocked(fetch).mock.calls.map(([url]) => url));

async function settled(cache: ReturnType<typeof makeQueryClient>) {
  await waitFor(() => expect(cache.isFetching()).toBe(0));
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  focusManager.setFocused(undefined);
  viewer.user = { id: 'u-max' };
});

describe('the rooms row of the home', () => {
  it('draws a card for each room, with its title and who watches it', async () => {
    serving(
      listing([listedRoom('room-1', 'm1', ['Ana', 'Léo']), listedRoom('room-2', 'm2', ['Ben'])]),
    );

    await onHome();

    expect(await screen.findByRole('heading', HEADING)).toBeTruthy();
    expect(
      within(await screen.findByRole('button', { name: 'Dune' })).getByText(
        'Ana and Léo are watching',
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByRole('button', { name: 'Arrival' })).getByText('Ben is watching'),
    ).toBeTruthy();
  });

  it('shows the faces of who watches on the card', async () => {
    serving(listing([listedRoom('room-1', 'm1', ['Ana', 'Léo'])]));

    await onHome();

    const card = await screen.findByRole('button', { name: 'Dune' });
    expect(within(card).getByRole('group', { name: 'Ana, Léo' })).toBeTruthy();
  });

  it('opens the room a card is pressed for', async () => {
    serving(listing([listedRoom('room-1', 'm1', ['Ana'])]));
    const { router } = await onHome();

    fireEvent.click(await screen.findByRole('button', { name: 'Dune' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/together/room-1'));
  });

  it('shows a Kids profile the rooms it is invited to', async () => {
    viewer.user = { id: 'u-kid', kids: true };
    serving(listing([listedRoom('room-1', 'm1', ['Ana'])]));

    await onHome();

    expect(await screen.findByRole('button', { name: 'Dune' })).toBeTruthy();
  });

  it('draws no card for a room whose title cannot be read', async () => {
    serving(listing([listedRoom('room-1', 'm1', ['Ana']), listedRoom('room-9', 'm9', ['Ben'])]));

    const { cache } = await onHome();
    await screen.findByRole('button', { name: 'Dune' });
    await settled(cache);

    expect(screen.getAllByRole('button').map((card) => card.getAttribute('aria-label'))).toEqual([
      'Dune',
    ]);
  });

  it('draws nothing when the server holds no rooms', async () => {
    serving(listing([]));

    const { cache } = await onHome();
    await settled(cache);

    expect(screen.queryByRole('heading', HEADING)).toBeNull();
  });

  it('draws nothing when the rooms cannot be read', async () => {
    serving(() => Response.json({ error: 'down' }, { status: 500 }));

    const { cache } = await onHome();
    await settled(cache);

    expect(screen.queryByRole('heading', HEADING)).toBeNull();
  });

  it('draws nothing and asks for no rooms when no module answers together', async () => {
    serving(listing([listedRoom('room-1', 'm1', ['Ana'])]), togetherListed({ enabled: false }));

    const { cache } = await onHome();
    await settled(cache);

    expect(screen.queryByRole('heading', HEADING)).toBeNull();
    expect(asked()).not.toContain('/together/rooms');
  });

  it('draws nothing and asks for nothing for somebody signed out', async () => {
    viewer.user = null;
    serving(listing([listedRoom('room-1', 'm1', ['Ana'])]));

    await onHome();

    expect(screen.queryByRole('heading', HEADING)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('the rooms row, while the home stays open', () => {
  it('shows a room as soon as an invitation to it arrives', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const sockets = openedSockets();
    const rooms: unknown[] = [];
    serving(listing(rooms));
    const { cache } = await onHome();
    await settled(cache);

    rooms.push(listedRoom('room-1', 'm1', ['Ana']));
    announce(sockets[0], { type: 'notification.created', id: 'n1', unread: 1 });
    await act(() => vi.advanceTimersByTimeAsync(600));

    expect(await screen.findByRole('button', { name: 'Dune' })).toBeTruthy();
  });

  it('takes the row away once the room has ended', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const sockets = openedSockets();
    const rooms: unknown[] = [listedRoom('room-1', 'm1', ['Ana'])];
    serving(listing(rooms));
    await onHome();
    await screen.findByRole('button', { name: 'Dune' });

    rooms.length = 0;
    announce(sockets[0], { type: 'together.room', room: { id: 'room-1', phase: 'ended' } });
    await act(() => vi.advanceTimersByTimeAsync(600));

    await waitFor(() => expect(screen.queryByRole('heading', HEADING)).toBeNull());
  });

  it('reads the rooms again every 30 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const rooms: unknown[] = [];
    serving(listing(rooms));
    const { cache } = await onHome();
    await settled(cache);

    rooms.push(listedRoom('room-1', 'm1', ['Ana']));
    await act(() => vi.advanceTimersByTimeAsync(30_000));

    expect(await screen.findByRole('button', { name: 'Dune' })).toBeTruthy();
  });

  it('reads the rooms again when the home is opened again', async () => {
    const rooms: unknown[] = [];
    serving(listing(rooms));
    const { router, cache } = await onHome();
    await settled(cache);
    await act(() => router.navigate({ to: '/together/$roomId', params: { roomId: 'room-0' } }));

    rooms.push(listedRoom('room-1', 'm1', ['Ana']));
    await act(() => router.navigate({ to: '/' }));

    expect(await screen.findByRole('button', { name: 'Dune' })).toBeTruthy();
  });

  it('reads the rooms again when the page comes back into view', async () => {
    const rooms: unknown[] = [];
    serving(listing(rooms));
    const { cache } = await onHome();
    await settled(cache);

    rooms.push(listedRoom('room-1', 'm1', ['Ana']));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    expect(await screen.findByRole('button', { name: 'Dune' })).toBeTruthy();
  });
});
