import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { CallEvent, Peer, PeerId, RoomId, Signal } from '@kromatv/client/together';
import type { Schedule } from '../timing';
import { CallLink, type CallLinkOptions } from './call-link';
import type { CallMedia, CallPicture } from './call-media';

/** A setup message as the event socket brings it. */
export type SignalFrame = Extract<CallEvent, { type: 'together.signal' }>;

/** The names one device takes in a room's call: one the listeners reach it
 * by while it talks, the other it listens by. */
export interface CallNames {
  talker: PeerId;
  listener: PeerId;
}

/** What every connection of a device in a call is made with. `faces` says
 * whether it asks for the others' faces beside their voices. `onFace` takes the
 * picture of each person seen, and null once they no longer are. */
export interface CallLinksOptions {
  roomId: RoomId;
  names: CallNames;
  client: { together: Pick<KromaClient['together'], 'signal'> };
  media: CallMedia;
  iceServers: readonly RTCIceServer[];
  schedule: Schedule;
  faces: boolean;
  onFace: (userId: UserId, picture: CallPicture | null) => void;
}

/** The two ends of a connection: this device's name, and the other device. */
export interface CallEnds {
  from: PeerId;
  to: Peer;
}

function inOrder(post: (signal: Signal) => Promise<unknown>): (signal: Signal) => void {
  let described: Promise<unknown> = Promise.resolve();
  return (signal) => {
    const sent = described.then(() => post(signal)).catch(() => undefined);
    if (signal.type !== 'candidate') {
      described = sent;
    }
  };
}

/** A connection between `ends`. Its description goes out first, then every
 * network path it finds, each without waiting for the one before. */
export function linkBetween(
  { from, to }: CallEnds,
  { client, media, roomId, iceServers, schedule }: CallLinksOptions,
  events: Pick<CallLinkOptions, 'failed' | 'up' | 'face'>,
): CallLink {
  const send = inOrder((signal) => client.together.signal(roomId, { from, to, signal }));
  return new CallLink({ connection: media.connect(iceServers), schedule, send, ...events });
}
