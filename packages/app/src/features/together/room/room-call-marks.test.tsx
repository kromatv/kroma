// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import { RoomMember } from '@kromatv/client/together';
import type { RoomSession } from '@kromatv/core';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeCall } from '#app/features/together/room/room-call.fixture';
import { member, press, stagedRoom } from '#app/features/together/room/room-chrome.fixture';

const ANA = UserId.parse('u-ana');

const TALKING_ANA = RoomMember.parse({
  ...member('u-ana', 'Ana', 'loading'),
  call: { peer: 'tana', mic: true, camera: false },
});

const running: RoomSession[] = [];

function inCall() {
  const call = new FakeCall();
  const room = stagedRoom({ members: [member('u-max', 'Max'), TALKING_ANA], call });
  running.push(room.session);
  room.open();
  const [, faces] = screen.getAllByRole('button', { name: '2 people watching' });
  act(() => {
    if (faces) {
      press(faces);
    }
  });
  return call;
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('who is heard in a room', () => {
  it('says what their player does while nobody is heard', () => {
    inCall();

    expect(screen.getByText('Loading')).toBeTruthy();
  });

  it('says that someone is talking while they are heard', () => {
    const call = inCall();

    call.hear(ANA);

    expect(screen.getByText('Talking')).toBeTruthy();
    expect(screen.queryByText('Loading')).toBeNull();
  });

  it('says what their player does again once they stop', () => {
    const call = inCall();
    call.hear(ANA);

    call.hear();

    expect(screen.getByText('Loading')).toBeTruthy();
  });
});
