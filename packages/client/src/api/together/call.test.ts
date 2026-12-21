import { describe, expect, it } from 'vitest';
import { CallEvent, SignalSend } from './call';
import { Room, TogetherEvent } from './schemas';

const ROOM = {
  id: 'r-1',
  itemId: 'film-1',
  phase: 'playing',
  anchor: { positionMs: 1000, atServerMs: 1_766_229_000_000 },
  seq: 4,
  members: [{ userId: 'u-ana', name: 'Ana', state: 'watching' }],
};

const PATH = {
  candidate: 'candidate:1 1 udp 2122260223 192.168.1.20 54400 typ host',
  sdpMid: '0',
  sdpMLineIndex: 0,
  usernameFragment: null,
};

const SIGNAL = {
  type: 'together.signal',
  roomId: 'r-1',
  from: { userId: 'u-leo', peer: 'leo-tv' },
  to: 'ana-phone',
  signal: { type: 'candidate', candidate: PATH },
};

const offer = (length: number) => ({
  from: 'leo-tv',
  to: { userId: 'u-ana', peer: 'ana-phone' },
  signal: { type: 'offer', sdp: 'v'.repeat(length) },
});

const path = (field: string, length: number) => ({
  from: 'leo-tv',
  to: { userId: 'u-ana', peer: 'ana-phone' },
  signal: { type: 'candidate', candidate: { ...PATH, [field]: 'c'.repeat(length) } },
});

const named = (length: number) => ({ ...offer(1), from: 'p'.repeat(length) });

describe("a member's part in the call", () => {
  it('names the device they talk from, and what it sends', () => {
    const call = { peer: 'ana-phone', mic: true, camera: false };
    const members = [{ ...ROOM.members[0], call }];

    expect(Room.parse({ ...ROOM, members }).members[0]?.call).toEqual(call);
  });

  it('is absent for a member of a room from before calls', () => {
    expect(Room.parse(ROOM).members[0]?.call).toBeUndefined();
  });

  it('refuses a device name that is not letters, digits, dashes and underscores', () => {
    const call = { peer: 'ana/phone', mic: true, camera: false };
    const members = [{ ...ROOM.members[0], call }];

    expect(Room.safeParse({ ...ROOM, members }).success).toBe(false);
  });
});

describe('a setup message', () => {
  it('carries a network path as a browser writes it', () => {
    const send = {
      from: 'leo-tv',
      to: { userId: 'u-ana', peer: 'ana-phone' },
      signal: SIGNAL.signal,
    };

    expect(SignalSend.parse(send).signal).toEqual({ type: 'candidate', candidate: PATH });
  });

  it('says there are no more paths with a candidate of null', () => {
    const send = {
      from: 'leo-tv',
      to: { userId: 'u-ana', peer: 'ana-phone' },
      signal: { type: 'candidate', candidate: null },
    };

    expect(SignalSend.parse(send).signal).toEqual({ type: 'candidate', candidate: null });
  });

  it('refuses a description longer than 32 KiB', () => {
    expect(SignalSend.safeParse(offer(32 * 1024)).success).toBe(true);
    expect(SignalSend.safeParse(offer(32 * 1024 + 1)).success).toBe(false);
  });
});

describe('the bounds of a setup message', () => {
  it.each([
    ['candidate', 2048],
    ['sdpMid', 64],
    ['usernameFragment', 256],
  ])('hold a %s of up to %i characters', (field, most) => {
    expect(SignalSend.safeParse(path(field, most)).success).toBe(true);
    expect(SignalSend.safeParse(path(field, most + 1)).success).toBe(false);
  });

  it('hold a device name of up to 64 characters', () => {
    expect(SignalSend.safeParse(named(64)).success).toBe(true);
    expect(SignalSend.safeParse(named(65)).success).toBe(false);
    expect(SignalSend.safeParse(named(0)).success).toBe(false);
  });
});

describe('the call frames', () => {
  it('carry a setup message to the device it names', () => {
    expect(CallEvent.parse(SIGNAL)).toMatchObject({ to: 'ana-phone', from: { peer: 'leo-tv' } });
  });

  it('say who is heard right now', () => {
    const frame = { type: 'together.speaking', roomId: 'r-1', userId: 'u-ana', speaking: true };

    expect(CallEvent.parse(frame)).toMatchObject({ userId: 'u-ana', speaking: true });
  });

  it("are not a room's frames, so a room's session passes over them", () => {
    expect(TogetherEvent.safeParse(SIGNAL).success).toBe(false);
  });
});
