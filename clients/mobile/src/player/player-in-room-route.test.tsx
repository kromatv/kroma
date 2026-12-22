// @vitest-environment jsdom
import { heldRoom } from '@kromatv/core/test';
import type { Room } from '@kromatv/client/together';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

interface Lookup {
  data: unknown;
  isPending: boolean;
  isError: boolean;
  isSuccess: boolean;
  refetch: () => void;
}

interface State {
  params: { id: string; room?: string };
  room: Lookup;
  item: Lookup;
  watched: Mock;
}

const unread = vi.hoisted(() => (): Lookup => ({
  data: undefined,
  isPending: true,
  isError: false,
  isSuccess: false,
  refetch: vi.fn(),
}));

const state = vi.hoisted((): State => ({
  params: { id: 'm1', room: 'room-1' },
  room: unread(),
  item: unread(),
  watched: vi.fn(),
}));

vi.mock('expo-router', () => ({
  useRouter: () => ({ canGoBack: () => true, back: vi.fn(), replace: vi.fn() }),
  useIsFocused: () => true,
  useLocalSearchParams: () => state.params,
  Redirect: ({ href }: { href: unknown }) => <span>{JSON.stringify(href)}</span>,
}));
vi.mock('expo-keep-awake', () => ({ useKeepAwake: () => undefined }));
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/offline/offline', () => ({ useServerReachable: () => true }));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({ stateFor: () => ({ status: 'none' }) }),
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    query: {
      media: { item: () => ({ kind: 'item' }) },
      playback: { itemProgress: () => ({ kind: 'progress' }) },
    },
  }),
}));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => state.item }));
vi.mock('#mobile/player/room/use-room-watched.hook', () => ({
  useRoomWatched: (...asked: unknown[]) => {
    state.watched(...asked);
    return state.room;
  },
}));
vi.mock('#mobile/player/room/player-in-room.component', () => ({
  PlayerInRoom: ({ room, children }: { room: Room; children: ReactNode }) => (
    <section aria-label={`in ${room.id}`}>{children}</section>
  ),
}));
vi.mock('#mobile/player/player-body.component', () => ({
  PlayerBody: ({
    startSec,
    onRetry,
  }: {
    startSec: number;
    onRetry: (positionSec: number) => void;
  }) => {
    const [openedAt] = useState(startSec);
    return <button type="button" onClick={() => onRetry(42)}>{`playing from ${openedAt}`}</button>;
  },
}));

const { default: PlayerRoute } = await import('#mobile/app/(app)/player/[id]');

function answered(lookup: Lookup, data: unknown) {
  Object.assign(lookup, { data, isPending: false, isSuccess: true });
}

beforeEach(() => {
  state.params = { id: 'm1', room: 'room-1' };
  state.room = unread();
  state.item = unread();
  state.watched.mockClear();
});

afterEach(cleanup);

describe('the player of a room', () => {
  it('opens in the room, where the room is now', () => {
    answered(state.room, heldRoom());
    answered(state.item, { id: 'm1' });

    render(<PlayerRoute />);

    expect(screen.getByRole('region', { name: 'in room-1' }).textContent).toBe('playing from 30');
  });

  it('opens a fresh player where the last one stopped when the person retries', () => {
    answered(state.room, heldRoom());
    answered(state.item, { id: 'm1' });
    render(<PlayerRoute />);

    fireEvent.click(screen.getByRole('button', { name: 'playing from 30' }));

    expect(screen.getByRole('region', { name: 'in room-1' }).textContent).toBe('playing from 42');
  });

  it('sends a viewer who does not watch this title in the room to the invitation', () => {
    answered(state.room, null);

    render(<PlayerRoute />);

    expect(screen.getByText(/together\/\[roomId\]/).textContent).toContain('"roomId":"room-1"');
  });

  it('waits while the room is read', () => {
    answered(state.item, { id: 'm1' });

    render(<PlayerRoute />);

    expect(screen.getByText('common.loading')).toBeTruthy();
  });

  it('says the room could not be read, with a retry', () => {
    Object.assign(state.room, { isPending: false, isError: true, error: new Error('offline') });
    answered(state.item, { id: 'm1' });

    render(<PlayerRoute />);

    expect(screen.getByRole('button', { name: 'error.retry' })).toBeTruthy();
  });

  it('says the title could not be read, with a retry', () => {
    answered(state.room, heldRoom());
    Object.assign(state.item, { isPending: false, isError: true, error: new Error('offline') });

    render(<PlayerRoute />);

    expect(screen.getByRole('button', { name: 'error.retry' })).toBeTruthy();
  });

  it('reads no room for a player alone', () => {
    state.params = { id: 'm1' };

    render(<PlayerRoute />);

    expect(state.watched).not.toHaveBeenCalled();
  });
});
