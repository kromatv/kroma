// @vitest-environment jsdom

import type { RoomSession } from '@kromatv/core';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HoldControlsContext } from '#app/features/together/room/controls-up.component';
import { drawn, press } from '#app/features/together/room/room-chrome.fixture';
import { RoomReactions } from '#app/features/together/room/room-reactions.component';
import { startedSession } from '#app/features/together/room/room.fixture';

const SIX = ['Love', 'Haha', 'Wow', 'Sad', 'Fire', 'Star'];

const running: RoomSession[] = [];

function reacting() {
  const started = startedSession();
  running.push(started.session);
  drawn(<RoomReactions session={started.session} />);
  return started;
}

function heldReacting() {
  const release = vi.fn();
  const hold = vi.fn(() => release);
  const { session } = startedSession();
  running.push(session);
  drawn(
    <HoldControlsContext value={hold}>
      <RoomReactions session={session} />
    </HoldControlsContext>,
  );
  return { hold, release };
}

const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('the reactions button of a player in a room', () => {
  it('draws nothing without a room', () => {
    drawn(<RoomReactions session={null} />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('goes once the person left the room', async () => {
    const { session } = reacting();

    await act(async () => {
      await session.leave();
    });

    expect(screen.queryByRole('button', { name: 'React' })).toBeNull();
  });

  it('keeps the reactions closed until pressed', () => {
    reacting();

    expect(screen.queryByRole('button', { name: 'Love' })).toBeNull();
  });

  it('opens the six reactions when pressed', () => {
    reacting();

    press(button('React'));

    expect(SIX.filter((name) => screen.queryByRole('button', { name }) === null)).toEqual([]);
  });

  it('sends the reaction pressed to the room', async () => {
    const { together } = reacting();
    press(button('React'));

    press(button('Fire'));

    await waitFor(() => {
      expect(together.react.mock.calls).toEqual([['room-1', 'fire']]);
    });
  });

  it('closes the reactions once one is pressed', () => {
    reacting();
    press(button('React'));

    press(button('Fire'));

    expect(screen.queryByRole('button', { name: 'Love' })).toBeNull();
  });

  it('keeps its own glyph once a reaction is sent', () => {
    reacting();
    press(button('React'));

    press(button('Fire'));

    expect(button('React')).toBeTruthy();
  });

  it('says when a reaction could not be sent', async () => {
    const { together } = reacting();
    together.react.mockRejectedValueOnce(new Error('refused'));
    press(button('React'));

    press(button('Love'));

    expect(await screen.findByText("Couldn't send the reaction.")).toBeTruthy();
  });

  it('says nothing of a reaction that was sent', async () => {
    const { together } = reacting();
    press(button('React'));

    press(button('Love'));
    await waitFor(() => {
      expect(together.react).toHaveBeenCalled();
    });

    expect(screen.queryByText("Couldn't send the reaction.")).toBeNull();
  });

  it('leaves the controls around it alone while closed', () => {
    const { hold } = heldReacting();

    expect(hold).not.toHaveBeenCalled();
  });

  it('keeps the controls around it up from its opening to its closing', () => {
    const { hold, release } = heldReacting();
    press(button('React'));
    const whileOpen = release.mock.calls.length;

    press(button('Fire'));

    expect([hold.mock.calls.length, whileOpen, release.mock.calls.length]).toEqual([1, 0, 1]);
  });
});
