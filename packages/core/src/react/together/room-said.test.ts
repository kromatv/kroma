// @vitest-environment jsdom

import { UserId } from '@kromatv/client/accounts';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomSession } from '../../together';
import { heldRoom, roomServer, startedSession } from './room.fixture';
import { type ReactionShown, useRoomMessage, useRoomReactions } from './room-said.hook';

const VIEWER = UserId.parse('u-max');
const ANA = { userId: 'u-ana', name: 'Ana' };
const MAX = { userId: 'u-max', name: 'Max' };

const t = (key: string, vars?: object) => [key, ...Object.values(vars ?? {})].join(' ');

const running: RoomSession[] = [];

function room(api = roomServer()) {
  const started = startedSession(heldRoom(), null, api);
  running.push(started.session);
  const send = (type: string, frame: object) =>
    act(() => {
      started.send({ type, roomId: 'room-1', by: ANA, ...frame });
    });
  return {
    session: started.session,
    react: (over: object = {}) => send('together.reaction', { reaction: 'heart', ...over }),
    write: (text: string, over: object = {}) =>
      send('together.message', { text, atMs: 5, ...over }),
  };
}

const reactions = (session: RoomSession | null) =>
  renderHook(() => useRoomReactions(session, { viewer: VIEWER, shownMs: 1000, t })).result;

const message = (session: RoomSession | null) =>
  renderHook(() => useRoomMessage(session, VIEWER)).result;

const after = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  for (const session of running.splice(0)) {
    session.stop();
  }
  vi.useRealTimers();
});

describe('useRoomReactions', () => {
  it('gives each reaction its face, its sender and the words for it', () => {
    const { session, react } = room();
    const shown = reactions(session);

    react();

    expect(shown.current).toEqual([
      {
        id: expect.any(Number),
        kind: 'heart',
        label: 'together.reacted Ana together.reactionName.heart',
        name: 'Ana',
      },
    ]);
  });

  it('leaves the name out of the viewer’s own', () => {
    const { session, react } = room();
    const shown = reactions(session);

    react({ by: MAX });

    expect(shown.current.map(({ name }) => name)).toEqual([undefined]);
  });

  it('drops each once it was shown for its time', () => {
    const { session, react } = room();
    const shown = reactions(session);
    react();
    after(600);
    react({ reaction: 'fire' });

    after(500);

    expect(shown.current.map(({ kind }) => kind)).toEqual(['fire']);
  });

  it('passes over the messages', () => {
    const { session, write } = room();
    const shown = reactions(session);

    write('Hi');

    expect(shown.current).toEqual([]);
  });

  it('floats nothing again when the player opens on the next title', () => {
    const api = roomServer();
    room(api).react();
    const next = room(api);
    const shown = reactions(next.session);

    next.react({ reaction: 'fire' });

    expect(shown.current.map(({ kind }) => kind)).toEqual(['fire']);
  });

  it('floats nothing said before the room opened under it', () => {
    const { session, react } = room();
    react();
    const { result, rerender } = renderHook<ReactionShown[], RoomSession | null>(
      (heard) => useRoomReactions(heard, { viewer: VIEWER, shownMs: 1000, t }),
      { initialProps: null },
    );

    rerender(session);

    expect(result.current).toEqual([]);
  });

  it('is empty without a room', () => {
    expect(reactions(null).current).toEqual([]);
  });
});

describe('useRoomMessage', () => {
  it('is the last message someone else wrote', () => {
    const { session, write, react } = room();
    const last = message(session);

    write('Hi');
    write('Look');
    react();

    expect(last.current).toMatchObject({ text: 'Look', by: { name: 'Ana' } });
  });

  it('is nothing once the viewer answered', () => {
    const { session, write } = room();
    const last = message(session);
    write('Hi');

    write('Hello', { by: MAX });

    expect(last.current).toBeNull();
  });

  it('leaves out what was written before it showed', () => {
    const { session, write } = room();
    write('Hi');

    expect(message(session).current).toBeNull();
  });

  it('says nothing again when the player opens on the next title', () => {
    const api = roomServer();
    room(api).write('Hi');
    const next = room(api);
    const last = message(next.session);
    const opened = last.current;

    next.write('Look');

    expect(opened).toBeNull();
    expect(last.current).toMatchObject({ text: 'Look' });
  });

  it('is nothing without a room', () => {
    expect(message(null).current).toBeNull();
  });
});
