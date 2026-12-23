// @vitest-environment jsdom

import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import { UserId } from '@kromatv/client/accounts';
import { RoomMember } from '@kromatv/client/together';
import type { FacePictureProps } from '@kromatv/core';
import { RoomCallContext } from '@kromatv/core/react';
import { FakeCall, heldRoom, startedSession } from '@kromatv/core/test';
import { onScreen, windowWidth } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AppState, type AppStateStatus, Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

const MAX = UserId.parse('u-max');

type Session = ReturnType<typeof startedSession>['session'];

const steered = vi.hoisted((): { room: Session | null } => ({ room: null }));

vi.mock('#mobile/lib/session', () => ({
  useSession: () => ({ user: { id: 'u-max', kids: false } }),
}));

vi.mock('@kromatv/app', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/app')>()),
  useRemoteRoom: () => steered.room,
}));

const { RemoteBody, RemoteCameraInSight, RemoteRoom, RemoteRoomActions } =
  await import('./remote-room.component');

const members = ['Max', 'Ana'].map((name) =>
  RoomMember.parse({ userId: `u-${name.toLowerCase()}`, name, state: 'watching' }),
);

function Face({ picture }: Readonly<FacePictureProps>) {
  return <Text>{`face ${picture.id}`}</Text>;
}

const PLATFORM = testPlatform({ FacePicture: Face });

function remote(call: FakeCall | null = null) {
  render(
    onScreen(
      <AppPlatformContext value={PLATFORM}>
        <QueryClientProvider client={new QueryClient()}>
          <RoomCallContext value={call}>
            <RemoteCameraInSight />
            <RemoteRoom>
              <RemoteRoomActions />
              <RemoteBody
                title="Dune"
                picture={<Text>artwork</Text>}
                controls={<Text>controls</Text>}
              >
                <Text>actions</Text>
              </RemoteBody>
            </RemoteRoom>
          </RoomCallContext>
        </QueryClientProvider>
      </AppPlatformContext>,
    ),
  );
}

const shown = () =>
  ['artwork', 'controls', 'actions'].filter((name) => screen.queryByText(name) !== null);

afterEach(() => {
  steered.room?.stop();
  steered.room = null;
  cleanup();
});

describe('a phone steering a television', () => {
  it('shows the title and no room while the television plays alone', () => {
    remote();

    expect(shown()).toEqual(['artwork', 'controls', 'actions']);
    expect(screen.queryByRole('button', { name: /watching/ })).toBeNull();
  });

  it('offers the reactions and the room of the title', () => {
    steered.room = startedSession(heldRoom({ members })).session;

    remote();

    expect(screen.getByRole('button', { name: '2 people watching' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'React' })).toBeTruthy();
  });

  it('offers the microphone where its top has room, and shows the person their own face once their camera is on', async () => {
    steered.room = startedSession(heldRoom({ members })).session;
    const call = new FakeCall();
    windowWidth(820);
    remote(call);

    fireEvent.click(screen.getByRole('button', { name: 'Microphone' }));
    await act(() => call.show());
    call.see(new Map([[MAX, { id: 'own' }]]));

    expect(call.talk).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Camera' })).toBeTruthy();
    expect(screen.getByText('face own')).toBeTruthy();
  });

  it('turns the camera off as the person leaves the app', async () => {
    const heeding: ((now: AppStateStatus) => void)[] = [];
    vi.spyOn(AppState, 'addEventListener').mockImplementation((_type, heed) => {
      heeding.push(heed);
      return { remove: vi.fn() };
    });
    steered.room = startedSession(heldRoom({ members })).session;
    const call = new FakeCall();
    remote(call);
    await act(() => call.show());

    act(() => heeding.forEach((heed) => heed('background')));

    expect(call.hide).toHaveBeenCalledOnce();
  });

  it('opens the conversation in place of the title, and keeps the controls', () => {
    steered.room = startedSession(heldRoom({ members })).session;
    remote();

    fireEvent.click(screen.getByRole('button', { name: '2 people watching' }));

    expect(shown()).toEqual(['controls']);
    expect(screen.getByLabelText('Write a message')).toBeTruthy();
  });
});
