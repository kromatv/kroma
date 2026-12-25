import { heldRoom } from '@kromatv/core/test';
import { onScreen } from '@kromatv/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';

import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

interface Entered {
  data: unknown;
  isError: boolean;
  fetchStatus: 'idle' | 'fetching';
  refetch: () => void;
}

function pending(): Entered {
  return { data: undefined, isError: false, fetchStatus: 'fetching', refetch: vi.fn() };
}

interface Route {
  replace: Mock;
  asked: Mock;
  entered: Entered;
}

const route = vi.hoisted((): Route => ({
  replace: vi.fn(),
  asked: vi.fn(),
  entered: { data: undefined, isError: false, fetchStatus: 'fetching', refetch: () => undefined },
}));

vi.mock('expo-router', () => ({
  useRouter: () => ({ replace: route.replace }),
  useLocalSearchParams: () => ({ roomId: 'room-1' }),
  Redirect: ({ href }: { href: unknown }) => <span>{JSON.stringify(href)}</span>,
}));
vi.mock('#mobile/components/ui', async () => ({
  ...(await import('#mobile/components/ui/states.component')),
  Screen: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/offline/offline', () => ({
  useServerReachable: () => true,
  useRecheckServer: () => () => undefined,
}));
vi.mock('#mobile/lib/use-entered-room.hook', () => ({
  useEnteredRoom: (roomId: string | null): Entered => {
    route.asked(roomId);
    return route.entered;
  },
}));

const { default: TogetherRoute } = await import('#mobile/app/(app)/together/[roomId]');

function opened() {
  render(onScreen(<TogetherRoute />));
}

beforeEach(() => {
  route.entered = pending();
});

describe("an invitation's link", () => {
  it('enters the room its link names', () => {
    opened();

    expect(route.asked).toHaveBeenCalledWith('room-1');
  });

  it('replaces itself with the player in the room', () => {
    route.entered.data = heldRoom();

    opened();

    expect(screen.getByText(/player\/\[id\]/).textContent).toContain('"room":"room-1"');
  });

  it('says the room is gone once it cannot be joined', () => {
    route.entered.data = null;

    opened();

    expect(screen.getByText('together.roomGone')).toBeTruthy();
  });

  it('goes home from a room that is gone', () => {
    route.entered.data = null;
    opened();

    fireEvent.click(screen.getByRole('button', { name: 'error.home' }));

    expect(route.replace).toHaveBeenCalledWith('/');
  });

  it('offers to ask again when the server did not answer', () => {
    Object.assign(route.entered, { isError: true, fetchStatus: 'idle' });

    opened();

    expect(screen.getByRole('button', { name: 'error.retry' })).toBeTruthy();
  });
});
