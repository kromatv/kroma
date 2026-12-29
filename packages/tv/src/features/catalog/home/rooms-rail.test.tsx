import { fakeClient } from '@kromatv/client/test';
import { ServerEvent } from '@kromatv/client/events';
import type { FlagValues } from '@kromatv/client/flags';
import type { Room } from '@kromatv/client/together';
import { FlagsProvider } from '@kromatv/core/react';
import { heldRoom } from '@kromatv/core/test';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createEventTap, type EventTapFeed } from '#tv/shared/events/event-tap';
import { TvClientProvider, TvNavProvider, TvOutlet } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import { movie } from '#tv/shared/playback/engine.fixture';
import { ConnectionProvider } from '#tv/shared/providers/connection';
import { connectionWith } from '#tv/shared/providers/connection.fixture';
import { RoomsRail } from './rooms-rail.component';

vi.mock('#tv/shared/providers/auth', () => ({ useAuth: () => ({ user: { id: 'u-ana' } }) }));

const HEADING = 'Watching together now';
const HOLD_MS = 500;
const host = createInputTestHost();

function remote(type: 'keydown' | 'keyup', key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }));
  });
}

function clientWith(rooms: () => Room[]) {
  return fakeClient({
    media: {
      item: async (id) => movie(id),
      artwork: { backdropFor: () => null, posterFor: () => '', resolve: () => null },
    },
    together: { rooms: async () => rooms(), room: async () => heldRoom() },
  });
}

async function home(rooms: () => Room[], flags?: FlagValues) {
  const events: EventTapFeed = createEventTap();
  const client = clientWith(rooms);
  const onHold = vi.fn();
  host.render(
    onScreen(
      <ConnectionProvider value={connectionWith({ client, events })}>
        <FlagsProvider value={flags}>
          <TvClientProvider client={client}>
            <TvNavProvider screens={stubScreens({ profiles: () => <RoomsRail onHold={onHold} /> })}>
              <TvOutlet />
            </TvNavProvider>
          </TvClientProvider>
        </FlagsProvider>
      </ConnectionProvider>,
      { remote: true },
    ),
  );
  await act(async () => events.opened());
  return { events, onHold };
}

describe('RoomsRail', () => {
  it('shows a room with its title and who watches in it', async () => {
    await home(() => [heldRoom()]);

    expect(screen.getByText(HEADING)).toBeTruthy();
    expect(screen.getByText('Ana is watching')).toBeTruthy();
    expect(screen.getByLabelText('Ana is watching')).toBeTruthy();
  });

  it('is nothing for an account without the feature, and asks for no rooms', async () => {
    const rooms = vi.fn(() => [heldRoom()]);

    await home(rooms, { watchTogether: false });

    expect(screen.queryByText(HEADING)).toBeNull();
    expect(rooms).not.toHaveBeenCalled();
  });

  it('is nothing while there is no room', async () => {
    await home(() => []);

    expect(screen.queryByText(HEADING)).toBeNull();
  });

  it('opens the player where the others are', async () => {
    await home(() => [heldRoom()]);

    await act(async () => void fireEvent.click(screen.getByRole('button', { name: /^Clock, / })));

    expect(screen.getByText('screen:player')).toBeTruthy();
  });

  it('offers what a held title does', async () => {
    vi.useFakeTimers();
    const { onHold } = await home(() => [heldRoom()]);

    remote('keydown', 'ArrowRight');
    remote('keydown', 'Enter');
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    remote('keyup', 'Enter');

    expect(onHold).toHaveBeenCalledWith(expect.objectContaining({ kind: 'resume', progress: 0 }));
  });

  it('leaves once the room is over', async () => {
    vi.useFakeTimers();
    let rooms = [heldRoom()];
    const { events } = await home(() => rooms);
    rooms = [];

    act(() =>
      events.heard(ServerEvent.parse({ type: 'notification.created', id: 'n1', unread: 1 })),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });

    expect(screen.queryByText(HEADING)).toBeNull();
  });
});
