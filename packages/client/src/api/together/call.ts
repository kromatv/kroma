import { z } from 'zod';
import { UserId } from '../accounts';
import { PeerId, RoomId } from './ids';

/** A member's part in the room's call: the one device they talk from, and
 * whether its microphone and its camera are on. It is also the body of
 * `PUT /api/together/rooms/{roomId}/call`, where turning both off ends the
 * part. A member with no part may still listen. */
export const MemberCall = z.object({ peer: PeerId, mic: z.boolean(), camera: z.boolean() });
export type MemberCall = z.infer<typeof MemberCall>;

/** A device in a room: the account it is signed in to, and the name it gave
 * itself for the room. */
export const Peer = z.object({ userId: UserId, peer: PeerId });
export type Peer = z.infer<typeof Peer>;

/** One network path, as a browser's `RTCIceCandidateInit` holds it. */
export const IceCandidate = z.object({
  candidate: z.string().max(2048),
  sdpMid: z.string().max(64).nullish(),
  sdpMLineIndex: z.number().int().min(0).max(65_535).nullish(),
  usernameFragment: z.string().max(256).nullish(),
});
export type IceCandidate = z.infer<typeof IceCandidate>;

const Description = z.string().max(32 * 1024);

/** One setup message for the connection between two devices of a call: what
 * one side offers to send and take, the other side's answer, or a network
 * path to try. A candidate of `null` says the sender has no more paths. */
export const Signal = z.discriminatedUnion('type', [
  z.object({ type: z.literal('offer'), sdp: Description }),
  z.object({ type: z.literal('answer'), sdp: Description }),
  z.object({ type: z.literal('candidate'), candidate: IceCandidate.nullable() }),
]);
export type Signal = z.infer<typeof Signal>;

/** `POST /api/together/rooms/{roomId}/call/signals`: one setup message from
 * the caller's device `from` to the device `to`, which must be in the room. */
export const SignalSend = z.object({ from: PeerId, to: Peer, signal: Signal });
export type SignalSend = z.infer<typeof SignalSend>;

/** The frames of a room's call over `/api/events`: a setup message, sent only
 * to the account of the device it names, and who is heard right now, sent to
 * everyone in the room. Not part of `TogetherEvent`, so a room's session
 * passes over them and the call parses its own. */
export const CallEvent = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('together.signal'),
    roomId: RoomId,
    from: Peer,
    to: PeerId,
    signal: Signal,
  }),
  z.object({
    type: z.literal('together.speaking'),
    roomId: RoomId,
    userId: UserId,
    speaking: z.boolean(),
  }),
]);
export type CallEvent = z.infer<typeof CallEvent>;

/** `GET /api/together/rooms/{roomId}/call/ice-servers`: where a device of the
 * room's call finds its own address, as `RTCPeerConnection` takes it. */
export const IceServers = z.object({
  iceServers: z.array(z.object({ urls: z.array(z.string()).min(1) })),
});
export type IceServers = z.infer<typeof IceServers>;
