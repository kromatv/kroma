// @vitest-environment jsdom
import { ItemId, ShowId } from '@kromatv/client/media';
import { Room } from '@kromatv/client/together';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { press, showOnStage } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { useBrowserPlatform } from './use-browser-platform.hook';

const runtime = createWebTestRuntime({});

const room = Room.parse({
  id: 'room-1',
  itemId: 'm1',
  phase: 'paused',
  anchor: { positionMs: 0, atServerMs: 0 },
  seq: 1,
  members: [],
});

function Doors() {
  const { openTitle, openRoom, watchInRoom, PageGutters, client } = useBrowserPlatform(
    runtime.client,
  );
  const doors = {
    show: () => openTitle({ type: 'show', id: ShowId.parse('s1') }),
    film: () => openTitle({ type: 'movie', id: ItemId.parse('m1') }),
    invitation: () => openRoom(room),
    'room player': () => watchInRoom(room),
  };
  return (
    <>
      {Object.entries(doors).map(([name, open]) => (
        <button key={name} type="button" onClick={open}>
          {name}
        </button>
      ))}
      <PageGutters>{(padding) => <p>{JSON.stringify(padding)}</p>}</PageGutters>
      <output>{client === runtime.client ? 'this server' : 'another server'}</output>
    </>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it.each([
  { door: 'show', address: '/shows/s1' },
  { door: 'film', address: '/movies/m1' },
  { door: 'invitation', address: '/together/room-1' },
  { door: 'room player', address: '/watch/m1?room=room-1' },
])('opens $address from the $door the shared app names', async ({ door, address }) => {
  const router = await showOnStage(<Doors />, { runtime });

  await press(door);

  expect(router.state.location.href).toBe(address);
});

it('speaks to the server of the app, and leaves the padding of a page to the page', async () => {
  await showOnStage(<Doors />, { runtime });

  expect(screen.getByText('this server')).toBeTruthy();
  expect(screen.getByText('{}')).toBeTruthy();
});
