import { KromaApiError } from '@kromatv/client';
import { fakeClient, type PartialClient } from '@kromatv/client/test';
import { RoomId } from '@kromatv/client/together';
import { heldRoom } from '@kromatv/core/test';
import { Toaster } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#tv/shared/playback/engine.fixture';
import { type TvNav, TvNavProvider, TvOutlet, useNav } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import { ConnectionProvider } from '#tv/shared/providers/connection';
import { connectionWith } from '#tv/shared/providers/connection.fixture';
import { useOpenRoom } from '#tv/shared/together/use-open-room.hook';

const auth = vi.hoisted((): { user?: { id: string } } => ({}));
vi.mock('#tv/shared/providers/auth', () => ({ useAuth: () => auth }));

beforeEach(() => {
  auth.user = { id: 'u-ana' };
});

const ROOM = RoomId.parse('room-1');

let nav: TvNav;
let openRoom: (roomId: RoomId) => void;
function Capture() {
  const currentNav = useNav();
  const currentOpen = useOpenRoom();
  useEffect(() => {
    nav = currentNav;
    openRoom = currentOpen;
  });
  return null;
}

function television(room: NonNullable<PartialClient['together']>['room']) {
  const client = fakeClient({ media: { item: async (id) => movie(id) }, together: { room } });
  render(
    onScreen(
      <ConnectionProvider value={connectionWith({ client })}>
        <TvNavProvider screens={stubScreens()}>
          <Capture />
          <TvOutlet />
          <Toaster />
        </TvNavProvider>
      </ConnectionProvider>,
    ),
  );
  act(() => nav.reset('home'));
}

const enter = () => act(async () => openRoom(ROOM));

describe('useOpenRoom', () => {
  it('opens the player of the room’s title over the screen on show', async () => {
    const room = heldRoom();
    television(async () => room);

    await enter();

    expect(nav.route).toMatchObject({ name: 'player', params: { item: { id: 'm1' }, room } });
    act(() => nav.back());
    expect(nav.route.name).toBe('home');
  });

  it('takes the place of the player already open', async () => {
    television(async () => heldRoom());
    await act(async () => nav.go('player', { item: movie('other') }));

    await enter();

    expect(nav.route).toMatchObject({ name: 'player', params: { item: { id: 'm1' } } });
    act(() => nav.back());
    expect(nav.route.name).toBe('home');
  });

  it('says so when the room is over', async () => {
    television(async () => heldRoom({ phase: 'ended' }));

    await enter();

    expect(nav.route.name).toBe('home');
    expect(screen.getByText('Watching together has ended.')).toBeTruthy();
  });

  it('says why a room could not be read', async () => {
    television(async () => {
      throw new KromaApiError(500, 'the disk is full');
    });

    await enter();

    expect(nav.route.name).toBe('home');
    expect(screen.queryByText('Watching together has ended.')).toBeNull();
    expect(screen.getByText(/unexpected error/)).toBeTruthy();
  });

  it('does nothing before the television has a server and a profile', () => {
    auth.user = undefined;
    render(
      onScreen(
        <ConnectionProvider value={connectionWith()}>
          <TvNavProvider screens={stubScreens()}>
            <Capture />
          </TvNavProvider>
        </ConnectionProvider>,
      ),
    );

    expect(() => openRoom(ROOM)).not.toThrow();
  });
});
