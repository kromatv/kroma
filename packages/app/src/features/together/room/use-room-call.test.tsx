// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import { createQueryClient } from '@kromatv/client/query';
import type { CallMedia, RoomCall, RoomSession } from '@kromatv/core';
import { heldRoom, startedSession } from '@kromatv/core/test';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useRoomCall } from '#app/features/together/room/use-room-call.hook';
import { AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';

const MAX = UserId.parse('u-max');

const running: RoomSession[] = [];

function server() {
  const client = createQueryClient({ baseUrl: 'http://kroma.test', fetch: vi.fn() });
  const iceServers = vi
    .spyOn(client.together, 'iceServers')
    .mockImplementation(() => Promise.resolve({ iceServers: [] }));
  return { client, iceServers };
}

function sound(): CallMedia {
  return { microphone: () => Promise.resolve('refused'), connect: vi.fn() };
}

function calling(callMedia: CallMedia | null) {
  const started = startedSession(heldRoom(), MAX);
  running.push(started.session);
  const { client, iceServers } = server();
  const platform = testPlatform({ client, callMedia: callMedia ?? undefined });
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <AppPlatformContext value={platform}>{children}</AppPlatformContext>
  );
  const hook = renderHook<RoomCall | null, { session: RoomSession | null }>(
    ({ session }) => useRoomCall(session, MAX),
    { wrapper, initialProps: { session: started.session } },
  );
  return { ...started, hook, iceServers };
}

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('useRoomCall', () => {
  it('never opens a call on a shell with no sound for one', async () => {
    const { hook, iceServers } = calling(null);

    await act(() => Promise.resolve());

    expect(hook.result.current?.snapshot().open).toBe(false);
    expect(iceServers).not.toHaveBeenCalled();
  });

  it('has no call without a room', () => {
    const { hook } = calling(sound());

    hook.rerender({ session: null });

    expect(hook.result.current).toBeNull();
  });

  it('opens the room call as soon as the person is in the room', async () => {
    const { hook, iceServers } = calling(sound());

    await act(() => Promise.resolve());

    expect(iceServers).toHaveBeenCalledWith('room-1');
    expect(hook.result.current?.snapshot().open).toBe(true);
  });

  it('closes the call when the player closes', async () => {
    const { hook } = calling(sound());
    await act(() => Promise.resolve());
    const call = hook.result.current;

    hook.unmount();

    expect(call?.snapshot().open).toBe(false);
  });

  it('closes the call once the person left the room', async () => {
    const { hook, session } = calling(sound());
    await act(() => Promise.resolve());
    const call = hook.result.current;

    await act(() => session.leave());

    expect(hook.result.current).toBeNull();
    expect(call?.snapshot().open).toBe(false);
  });
});
