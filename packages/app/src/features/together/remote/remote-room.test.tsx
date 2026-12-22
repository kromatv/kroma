// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import { createQueryClient } from '@kromatv/client/query';
import { RoomMember } from '@kromatv/client/together';
import type { CallMedia } from '@kromatv/core';
import { useCallNow, useLiveRoom } from '@kromatv/core/react';
import { heldRoom } from '@kromatv/core/test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';
import { RemoteRoomProvider, useRemoteRoom } from './remote-room';

const cast = vi.hoisted(
  (): { active: { nowPlaying?: { roomId?: string; voices?: boolean } } | null } => ({
    active: null,
  }),
);

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCast: () => cast,
}));

vi.mock('@kromatv/client/events', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/client/events')>()),
  KromaEvents: class {
    readonly connect = () => undefined;
    readonly close = () => undefined;
  },
}));

const ANA = UserId.parse('u-ana');
const STRANGER = UserId.parse('u-zoe');

const TALKING = RoomMember.parse({
  userId: 'u-max',
  name: 'Max',
  state: 'watching',
  call: { peer: 'tmax', mic: true, camera: false },
});

function Remote() {
  const room = useLiveRoom(useRemoteRoom());
  const { state } = useCallNow();
  return (
    <>
      <p>{room ? `in ${room.id}` : 'alone'}</p>
      <p>{state.open ? 'call open' : 'no call'}</p>
    </>
  );
}

function steering(active: typeof cast.active, viewer = ANA) {
  cast.active = active;
  const client = createQueryClient({ baseUrl: 'http://kroma.test' });
  const members = [...heldRoom().members.filter(({ userId }) => userId === ANA), TALKING];
  const asked = vi.spyOn(client.together, 'room').mockResolvedValue(heldRoom({ members }));
  vi.spyOn(client.together, 'iceServers').mockResolvedValue({ iceServers: [] });
  const connect = vi.fn<CallMedia['connect']>();
  const callMedia: CallMedia = { microphone: () => Promise.resolve('refused'), connect };
  const cache = new QueryClient();
  const platform = testPlatform({ client, callMedia });
  const remote = () => (
    <AppPlatformContext value={platform}>
      <QueryClientProvider client={cache}>
        <RemoteRoomProvider viewer={viewer}>
          <Remote />
        </RemoteRoomProvider>
      </QueryClientProvider>
    </AppPlatformContext>
  );
  const { rerender } = render(remote());
  const now = (next: typeof cast.active) => {
    cast.active = next;
    rerender(remote());
  };
  return { asked, connect, now };
}

afterEach(cleanup);

describe('the room of the television a device steers', () => {
  it('keeps the person in the room it plays in', async () => {
    const { asked } = steering({ nowPlaying: { roomId: 'room-1' } });

    await screen.findByText('in room-1');

    expect(asked).toHaveBeenCalledWith('room-1');
  });

  it('opens its call, and leaves the voices to the television', async () => {
    const { connect } = steering({ nowPlaying: { roomId: 'room-1', voices: true } });

    await screen.findByText('call open');

    expect(connect).not.toHaveBeenCalled();
  });

  it('plays the voices beside a television that cannot', async () => {
    const { connect } = steering({ nowPlaying: { roomId: 'room-1', voices: false } });

    await screen.findByText('call open');

    expect(connect).toHaveBeenCalledOnce();
  });

  it('is none while the television plays alone', () => {
    const { asked } = steering({ nowPlaying: {} });

    expect(screen.getByText('alone')).toBeTruthy();
    expect(asked).not.toHaveBeenCalled();
  });

  it('is none while the device steers nothing', () => {
    steering(null);

    expect(screen.getByText('alone')).toBeTruthy();
  });

  it('is none for someone who does not watch in it', async () => {
    const { asked } = steering({ nowPlaying: { roomId: 'room-1' } }, STRANGER);

    await vi.waitFor(() => expect(asked).toHaveBeenCalled());

    expect(screen.getByText('alone')).toBeTruthy();
  });

  it('ends with the title on the television', async () => {
    const { now } = steering({ nowPlaying: { roomId: 'room-1' } });
    await screen.findByText('in room-1');

    now({});

    expect(screen.getByText('alone')).toBeTruthy();
  });
});
