import { CallEvent, RoomId, type SignalSend } from '@kromatv/client/together';
import { vi } from 'vitest';
import { scheduleTimeout } from '../timing';
import { ANA, fakeMedia, peer, STUN } from './call.fixture';
import type { CallLinksOptions } from './call-links-options';

const SignalFrame = CallEvent.options[0];

export const ANA_TALKS = peer(ANA, 'tana');
export const ANA_LISTENS = peer(ANA, 'lana');
export const PATH = { candidate: 'candidate:1 1 udp 1 192.168.1.20 5000 typ host' };

/** A setup message `from` a device, as the event socket brings it. */
export const setupFrame = (from: typeof ANA_TALKS, to: string, signal: object) =>
  SignalFrame.parse({ type: 'together.signal', roomId: 'room-1', from, to, signal });

/** What a device's connections are made with in a test: every connection made,
 * every setup message sent, and what lets the next one go. */
export function linking() {
  const { media, connections } = fakeMedia();
  const sent: SignalSend[] = [];
  const pending: (() => void)[] = [];
  const onFace = vi.fn();
  const signal = vi.fn((_roomId: RoomId, send: SignalSend) => {
    sent.push(send);
    return new Promise<void>((resolve) => pending.push(resolve));
  });
  const options: CallLinksOptions = {
    roomId: RoomId.parse('room-1'),
    names: { talker: peer(ANA, 'tme').peer, listener: peer(ANA, 'lme').peer },
    client: { together: { signal } },
    media,
    iceServers: STUN,
    schedule: scheduleTimeout,
    faces: true,
    onFace,
  };
  return { options, connections, sent, pending, onFace };
}
