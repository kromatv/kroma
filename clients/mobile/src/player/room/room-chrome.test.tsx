// @vitest-environment jsdom
import { heldRoom } from '@kromatv/app/test';
import { RoomMember } from '@kromatv/client/together';
import { onScreen } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayerRoomContext } from '#mobile/player/room/player-room';
import { playerRoom } from '#mobile/player/room/room.fixture';

const account = vi.hoisted(() => ({ user: { id: 'u-max', kids: false } }));

vi.mock('#mobile/lib/session', () => ({ useSession: () => account }));

const { OutsideRoom, RoomActions, RoomOverlay, RoomSight } =
  await import('#mobile/player/room/room-chrome.component');

const ANA = { userId: 'u-ana', name: 'Ana' };
const MAX = { userId: 'u-max', name: 'Max' };

const opened: ReturnType<typeof playerRoom>[] = [];

function inRoom(ui: ReactElement) {
  const members = [ANA, MAX].map((who) => RoomMember.parse({ ...who, state: 'watching' }));
  const started = playerRoom(heldRoom({ members }));
  opened.push(started);
  render(
    onScreen(
      <QueryClientProvider client={new QueryClient()}>
        <PlayerRoomContext value={started.room}>{ui}</PlayerRoomContext>
      </QueryClientProvider>,
    ),
  );
  const paused = () =>
    act(() => {
      started.send({
        type: 'together.room',
        room: heldRoom({ seq: 5 }),
        change: { by: ANA, kind: 'pause' },
      });
    });
  return { ...started, paused };
}

beforeEach(() => {
  vi.useFakeTimers();
  account.user.kids = false;
});

afterEach(() => {
  for (const { session } of opened.splice(0)) {
    session.stop();
  }
  cleanup();
});

describe('the banners over a phone player in a room', () => {
  it('names what someone else did', () => {
    const { paused } = inRoom(<RoomOverlay top={12} controls={false} />);

    paused();

    expect(screen.getByText('Ana paused')).toBeTruthy();
  });

  it('stands where the chrome says the picture is clear', () => {
    const { paused } = inRoom(<RoomOverlay top={64} controls={false} />);

    paused();

    const lane = screen.getByText('Ana paused').closest('[aria-live]');
    expect(lane && getComputedStyle(lane).top).toBe('64px');
  });

  it('keeps out of sight while the controls show', () => {
    const { paused } = inRoom(<RoomOverlay top={12} controls />);

    paused();

    const lane = screen.getByText('Ana paused').closest('[aria-live]')?.parentElement;
    expect(lane && getComputedStyle(lane).opacity).toBe('0');
  });

  it('draws nothing outside a room', () => {
    const { container } = render(onScreen(<RoomOverlay top={12} controls={false} />));

    expect(container.textContent).toBe('');
  });
});

describe('the room buttons of a phone player', () => {
  it('offers reactions, messages and who is watching', () => {
    inRoom(<RoomActions title="Dune" />);

    expect(screen.getByRole('button', { name: 'React' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Messages' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '2 people watching' })).toBeTruthy();
  });

  it('offers no messages to a Kids profile', () => {
    account.user.kids = true;

    inRoom(<RoomActions title="Dune" />);

    expect(screen.queryByRole('button', { name: 'Messages' })).toBeNull();
  });

  it('offers nothing outside a room', () => {
    const { container } = render(onScreen(<RoomActions title="Dune" />));

    expect(container.textContent).toBe('');
  });
});

describe('what a phone player tells its room of where the picture is', () => {
  it('says the picture shows elsewhere', () => {
    const { room } = inRoom(<RoomSight elsewhere />);

    expect(room.see).toHaveBeenCalledWith(true);
  });

  it('lets the player draw outside a room', () => {
    render(
      onScreen(
        <>
          <RoomSight elsewhere />
          <span>picture</span>
        </>,
      ),
    );

    expect(screen.getByText('picture')).toBeTruthy();
  });
});

describe('a speed control of a phone player', () => {
  it('is offered outside a room', () => {
    render(onScreen(<OutsideRoom>speed</OutsideRoom>));

    expect(screen.getByText('speed')).toBeTruthy();
  });

  it('is not offered in a room, where everyone watches at one speed', () => {
    inRoom(<OutsideRoom>speed</OutsideRoom>);

    expect(screen.queryByText('speed')).toBeNull();
  });
});
