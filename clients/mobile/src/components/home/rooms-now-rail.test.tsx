// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const home = vi.hoisted(() => ({ reachable: true, status: 'signedIn', held: true, tiles: ['r1'] }));

vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/offline/offline', () => ({ useServerReachable: () => home.reachable }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => ({ status: home.status }) }));
vi.mock('@kromatv/app', () => ({
  useRoomsHeld: () => home.held,
  useRoomsNow: () => home.tiles,
  useRoomTiles: (rooms: string[]) => rooms,
  LandscapeRail: ({ tiles }: { tiles: string[] }) => <span>{tiles.join(',')}</span>,
}));

const { RoomsNowRail } = await import('#mobile/components/home/rooms-now-rail.component');

beforeEach(() => {
  Object.assign(home, { reachable: true, status: 'signedIn', held: true, tiles: ['r1'] });
});

afterEach(cleanup);

describe("home's rail of the rooms watching together now", () => {
  it('shows a tile for each room under its title', () => {
    render(<RoomsNowRail />);

    expect(screen.getByText('together.now')).toBeTruthy();
    expect(screen.getByText('r1')).toBeTruthy();
  });

  it.each([
    ['the server is out of reach', { reachable: false }],
    ['nobody is signed in', { status: 'signedOut' }],
    ['the server holds no rooms', { held: false }],
    ['there is no room', { tiles: [] }],
  ])('is not there while %s', (_while, state) => {
    Object.assign(home, state);

    render(<RoomsNowRail />);

    expect(screen.queryByText('together.now')).toBeNull();
  });
});
