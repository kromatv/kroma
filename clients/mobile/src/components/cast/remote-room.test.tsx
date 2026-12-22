// @vitest-environment jsdom

import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import { RoomMember } from '@kromatv/client/together';
import { heldRoom, startedSession } from '@kromatv/core/test';
import { onScreen } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

type Session = ReturnType<typeof startedSession>['session'];

const steered = vi.hoisted((): { room: Session | null } => ({ room: null }));

vi.mock('#mobile/lib/session', () => ({
  useSession: () => ({ user: { id: 'u-max', kids: false } }),
}));

vi.mock('@kromatv/app', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/app')>()),
  useRemoteRoom: () => steered.room,
}));

const { RemoteBody, RemoteRoom, RemoteRoomActions } = await import('./remote-room.component');

const members = ['Max', 'Ana'].map((name) =>
  RoomMember.parse({ userId: `u-${name.toLowerCase()}`, name, state: 'watching' }),
);

const PLATFORM = testPlatform();

function remote() {
  render(
    onScreen(
      <AppPlatformContext value={PLATFORM}>
        <QueryClientProvider client={new QueryClient()}>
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

  it('opens the conversation in place of the title, and keeps the controls', () => {
    steered.room = startedSession(heldRoom({ members })).session;
    remote();

    fireEvent.click(screen.getByRole('button', { name: '2 people watching' }));

    expect(shown()).toEqual(['controls']);
    expect(screen.getByLabelText('Write a message')).toBeTruthy();
  });
});
