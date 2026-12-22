import { UserId } from '@kromatv/client/accounts';
import { PeerId, type Room } from '@kromatv/client/together';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { joined, ME, playingAt, roomFrame, server, socket } from './room-session.fixture';
import { settle } from './together.fixture';

const TELEVISION = PeerId.parse('tv');

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

const watchedOn = (seat: PeerId | undefined, seq: number): Room => ({
  ...playingAt(seq),
  members: [{ ...ME, state: 'watching', seat }],
});

const seatOf = ({ together }: ReturnType<typeof joined>) => together.sit.mock.calls[0]?.[1];

describe('the seat of a session', () => {
  it('is taken in its room when it starts, under a name of its own', async () => {
    const setup = joined(playingAt(1));

    await settle();

    expect(setup.together.sit.mock.calls).toEqual([['room-1', expect.stringMatching(/^s/)]]);
  });

  it('is asked for again when the socket opens, until the server gave it', async () => {
    const api = server(playingAt(1));
    api.together.sit.mockRejectedValueOnce(new Error('offline'));
    const { open } = joined(playingAt(1), socket(), api);
    await settle();

    open();
    await settle();
    open();
    await settle();

    expect(api.together.sit).toHaveBeenCalledTimes(2);
  });

  it('keeps the session running on a server that has no seats', async () => {
    const api = server(playingAt(1));
    api.together.sit.mockRejectedValue(new Error('no such route'));
    const { session, reports } = joined(playingAt(1), socket(), api);

    await settle();

    expect(session.snapshot().leftOut).toBeNull();
    expect(reports).toEqual([{ state: 'loading', seq: 1 }]);
  });
});

describe('a person moving to another device', () => {
  it('stops the session here, its player paused, and says why', async () => {
    const setup = joined(playingAt(1));
    await settle();

    setup.send(roomFrame(watchedOn(TELEVISION, 2)));

    expect(setup.player.playing).toBe(false);
    expect(setup.feed.listening).toBe(0);
    expect(setup.session.snapshot()).toMatchObject({
      leftOut: 'elsewhere',
      room: { phase: 'ended' },
    });
  });

  it('is told apart from the room as it was before this session sat down', async () => {
    const setup = joined(playingAt(3));
    await settle();

    setup.send(roomFrame(watchedOn(TELEVISION, 3)));

    expect(setup.session.snapshot().leftOut).toBeNull();
  });

  it('goes unnoticed while they still watch here, or on a device that named nothing', async () => {
    const setup = joined(playingAt(1));
    await settle();

    setup.send(roomFrame(watchedOn(seatOf(setup), 2)));
    setup.send(roomFrame(watchedOn(undefined, 3)));

    expect(setup.session.snapshot().leftOut).toBeNull();
  });

  it('says nothing of someone else sitting on their own device', async () => {
    const setup = joined(playingAt(1));
    await settle();
    const ana = { ...ME, userId: UserId.parse('u-ana'), name: 'Ana', seat: TELEVISION };

    setup.send(roomFrame({ ...playingAt(2), members: [{ ...ana, state: 'watching' }] }));

    expect(setup.session.snapshot().leftOut).toBeNull();
  });
});
