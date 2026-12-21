import { CallEvent, RoomId, type SignalSend } from '@kromatv/client/together';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scheduleTimeout } from '../timing';
import { settle } from '../together.fixture';
import { ANA, FakeVoice, fakeMedia, peer, STUN } from './call.fixture';
import { CallLinks } from './call-links';

const SignalFrame = CallEvent.options[0];

const ANA_TALKS = peer(ANA, 'tana');

const PATH = { candidate: 'candidate:1 1 udp 1 192.168.1.20 5000 typ host' };
const LEO_LISTENS = peer(ANA, 'lleo');

const frame = (from: typeof ANA_TALKS, to: string, signal: object) =>
  SignalFrame.parse({ type: 'together.signal', roomId: 'room-1', from, to, signal });

function links() {
  const { media, connections } = fakeMedia();
  const sent: SignalSend[] = [];
  const pending: (() => void)[] = [];
  const signal = vi.fn((_roomId: RoomId, send: SignalSend) => {
    sent.push(send);
    return new Promise<void>((resolve) => pending.push(resolve));
  });
  const all = new CallLinks({
    roomId: RoomId.parse('room-1'),
    names: { talker: peer(ANA, 'tme').peer, listener: peer(ANA, 'lme').peer },
    client: { together: { signal } },
    media,
    iceServers: STUN,
    schedule: scheduleTimeout,
  });
  return { all, connections, sent, pending };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('CallLinks', () => {
  it('sends a connection s setup messages one after the other', async () => {
    const { all, connections, sent, pending } = links();
    all.hear([ANA_TALKS]);
    await settle();
    connections[0]?.events?.path(null);
    await settle();
    const before = sent.length;

    pending.shift()?.();
    await settle();

    expect(before).toBe(1);
    expect(sent.map(({ signal }) => signal.type)).toEqual(['offer', 'candidate']);
  });

  it('offers again a moment after a connection failed, while the talker still talks', async () => {
    const { all, connections } = links();
    all.hear([ANA_TALKS]);
    await settle();

    connections[0]?.events?.failed();
    await vi.advanceTimersByTimeAsync(2_000);

    expect(connections[0]?.closed).toBe(true);
    expect(connections[1]?.offers).toBe(1);
  });

  it('offers no more once the talker stopped before the moment came', async () => {
    const { all, connections } = links();
    all.hear([ANA_TALKS]);
    await settle();

    connections[0]?.events?.failed();
    all.hear([]);
    await vi.advanceTimersByTimeAsync(2_000);

    expect(connections).toHaveLength(1);
  });

  it('keeps one connection to a talker heard twice', () => {
    const { all, connections } = links();

    all.hear([ANA_TALKS]);
    all.hear([ANA_TALKS]);

    expect(connections).toHaveLength(1);
  });

  it('hangs up on everyone once closed', () => {
    const { all, connections } = links();
    all.hear([ANA_TALKS]);

    all.close();

    expect(connections[0]?.closed).toBe(true);
  });
});

describe('setup messages', () => {
  it('adds a path from a listener to the connection that answered it', async () => {
    const { all, connections } = links();
    all.speak(new FakeVoice());
    all.heard(frame(LEO_LISTENS, 'tme', { type: 'offer', sdp: 'v=0 leo' }));
    await settle();

    all.heard(frame(LEO_LISTENS, 'tme', { type: 'candidate', candidate: PATH }));
    await settle();

    expect(connections[0]?.paths).toEqual([PATH]);
  });

  it('adds a path from a talker once its answer came', async () => {
    const { all, connections } = links();
    all.hear([ANA_TALKS]);
    await settle();

    all.heard(frame(ANA_TALKS, 'lme', { type: 'candidate', candidate: PATH }));
    all.heard(frame(ANA_TALKS, 'lme', { type: 'answer', sdp: 'v=0 back' }));
    await settle();

    expect(connections[0]?.paths).toEqual([PATH]);
  });

  it('lets go of a listener s connection once it failed', async () => {
    const { all, connections } = links();
    all.speak(new FakeVoice());
    all.heard(frame(LEO_LISTENS, 'tme', { type: 'offer', sdp: 'v=0 leo' }));
    await settle();

    connections[0]?.events?.failed();
    all.heard(frame(LEO_LISTENS, 'tme', { type: 'candidate', candidate: PATH }));
    await settle();

    expect(connections[0]?.closed).toBe(true);
    expect(connections[0]?.paths).toEqual([]);
  });

  it('passes over a message for a name this device does not have', async () => {
    const { all, connections } = links();
    all.speak(new FakeVoice());

    all.heard(frame(LEO_LISTENS, 'tother', { type: 'offer', sdp: 'v=0 leo' }));
    await settle();

    expect(connections).toHaveLength(0);
  });
});
