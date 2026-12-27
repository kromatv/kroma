import { z } from 'zod';
import { UserId } from '../accounts';
import { ItemId } from '../media';
import { MemberCall } from './call';
import { PeerId, RoomId, RoomKey } from './ids';

const Position = z.number().nonnegative();
const Seq = z.number().int().nonnegative();

/** Where a room stands. `starting` holds everyone until each player can play the
 * new spot, and `waiting` holds them for someone whose stream stalled. A phase a
 * newer server invents reads as `paused`, so an older player stops rather than
 * running on alone. */
export const RoomPhase = z
  .enum(['starting', 'playing', 'paused', 'waiting', 'ended'])
  .catch('paused');
export type RoomPhase = z.infer<typeof RoomPhase>;

/** The room's position at one instant of the server's clock. While the room
 * plays, it is at `positionMs + (now - atServerMs)`, and `atServerMs` may lie
 * ahead of now: a start set on the same instant for every player. Otherwise it
 * stays at `positionMs`. */
export const RoomAnchor = z.object({ positionMs: Position, atServerMs: z.number() });
export type RoomAnchor = z.infer<typeof RoomAnchor>;

/** What one member's player is doing. `catchingUp` was left behind after a stall
 * and finds the others on its own; `away` is in the background and is never
 * waited for. A state a newer server invents reads as `watching`. */
export const MemberState = z
  .enum(['watching', 'loading', 'stalled', 'catchingUp', 'away'])
  .catch('watching');
export type MemberState = z.infer<typeof MemberState>;

/** What a player reports about itself: every {@link MemberState} but
 * `catchingUp`, which only the room decides. */
export const ReportedMemberState = MemberState.unwrap().exclude(['catchingUp']);
export type ReportedMemberState = z.infer<typeof ReportedMemberState>;

/** Someone who watches, or may watch, a title with the caller: an account, as
 * the profile picker shows it. */
export const Watcher = z.object({
  userId: UserId,
  name: z.string(),
  avatarUrl: z.string().nullish(),
});
export type Watcher = z.infer<typeof Watcher>;

/** One person in a room, with what their player is doing, the device it plays
 * on (`seat`, absent from a client or a server older than it), and their part
 * in the room's call, if they have one. */
export const RoomMember = Watcher.extend({
  state: MemberState,
  seat: PeerId.nullish(),
  call: MemberCall.nullish(),
});
export type RoomMember = z.infer<typeof RoomMember>;

/** A room as every member sees it. `seq` grows with every change, and every
 * frame carries the whole room, so a lost frame costs nothing. */
export const Room = z.object({
  id: RoomId,
  itemId: ItemId,
  phase: RoomPhase,
  anchor: RoomAnchor,
  seq: Seq,
  members: z.array(RoomMember),
});
export type Room = z.infer<typeof Room>;

/** What the link to a room carries besides its id. */
export const RoomLink = z.object({ key: RoomKey });
export type RoomLink = z.infer<typeof RoomLink>;

/** What changed in a room and who changed it, for the banner that names them.
 * A kind a newer server invents reads as `other`, which draws no banner. */
export const RoomChange = z.object({
  by: Watcher,
  kind: z
    .enum(['play', 'pause', 'seek', 'watch', 'join', 'leave', 'stall', 'catchUp', 'other'])
    .catch('other'),
});
export type RoomChange = z.infer<typeof RoomChange>;

/** `POST /api/together/rooms`: watch `itemId` with the people in `invite`, from
 * `positionMs` or the start, playing at once for the caller. */
export const RoomStart = z.object({
  itemId: ItemId,
  invite: z.array(UserId),
  positionMs: Position.optional(),
});
export type RoomStart = z.infer<typeof RoomStart>;

/** What a member asks of everyone. `seq` is the room's as that person last saw
 * it: a command based on an older one changes nothing, so two people pausing at
 * once make one pause. A pause names the frame its sender saw, which everyone
 * stops on. Skipping an intro or the credits is a seek. */
export const RoomCommand = z.discriminatedUnion('type', [
  z.object({ type: z.literal('play'), seq: Seq }),
  z.object({ type: z.literal('pause'), seq: Seq, positionMs: Position }),
  z.object({ type: z.literal('seek'), seq: Seq, positionMs: Position }),
]);
export type RoomCommand = z.infer<typeof RoomCommand>;

/** `POST /api/together/rooms/{roomId}/watch`: everyone moves on to `itemId`,
 * from its start. Like a command, a watch based on an older `seq` than the
 * room's last play, pause, seek or watch changes nothing. Whoever may not see
 * `itemId` leaves the room in the same change. */
export const RoomWatch = z.object({ itemId: ItemId, seq: Seq });
export type RoomWatch = z.infer<typeof RoomWatch>;

/** A member's beat, sent whenever its player's state changes and every 15
 * seconds; a member silent for two minutes leaves the room. `seq` is the room's
 * that the state answers, so being ready for an older seek releases nothing. One
 * from a `seat` the person no longer watches on changes nothing. */
export const MemberReport = z.object({
  state: ReportedMemberState,
  seq: Seq,
  seat: PeerId.optional(),
});
export type MemberReport = z.infer<typeof MemberReport>;

/** The six reactions, each drawn as a face. */
export const Reaction = z.enum(['heart', 'laugh', 'wow', 'sad', 'fire', 'star']);
export type Reaction = z.infer<typeof Reaction>;

/** A message: one short line, trimmed. */
export const MessageText = z.string().trim().nonempty().max(200);

/** The frames streamed over `/api/events` to a room's members. Not part of
 * `ServerEvent`: a listener widens the socket,
 * `new KromaEvents<ServerEvent | TogetherEvent>()`, and parses each frame. */
export const TogetherEvent = z.discriminatedUnion('type', [
  z.object({ type: z.literal('together.room'), room: Room, change: RoomChange.optional() }),
  z.object({
    type: z.literal('together.reaction'),
    roomId: RoomId,
    by: Watcher,
    reaction: Reaction,
  }),
  z.object({
    type: z.literal('together.message'),
    roomId: RoomId,
    by: Watcher,
    text: MessageText,
    atMs: z.number(),
  }),
]);
export type TogetherEvent = z.infer<typeof TogetherEvent>;
