import type { RequestContext } from '../../core/client';
import type { UserId } from '../accounts';
import type { ItemId } from '../media';
import { IceServers, type MemberCall, type SignalSend } from './call';
import type { PeerId, RoomId } from './ids';
import {
  type MemberReport,
  type Reaction,
  Room,
  type RoomCommand,
  type RoomStart,
  type RoomWatch,
  Watcher,
} from './schemas';

const ROOM = '/together/rooms/:roomId';

const at = (roomId: RoomId) => ({ params: { roomId } });

const callApi = (ctx: RequestContext) => ({
  /** Sets the caller's part in the room's call, and resolves with the room
   * after it. A part with neither the microphone nor the camera on ends it.
   * A server older than the call answers 404. */
  call: (roomId: RoomId, part: MemberCall) =>
    ctx.put(`${ROOM}/call`, Room, { ...at(roomId), body: part }),

  /** Passes one setup message on to the device it names in the room. */
  signal: (roomId: RoomId, send: SignalSend) =>
    ctx.post(`${ROOM}/call/signals`, { ...at(roomId), body: send }),

  /** Where the caller's device finds its own address for the room's call. */
  iceServers: (roomId: RoomId) => ctx.get(`${ROOM}/call/ice-servers`, IceServers, at(roomId)),

  /** Tells the others in the room whether the caller is heard right now. */
  speaking: (roomId: RoomId, heard: { speaking: boolean }) =>
    ctx.post(`${ROOM}/call/speaking`, { ...at(roomId), body: heard }),
});

/** Watching together: people on one server playing the same title at the same
 * moment, each on their own device. Every call acts for the caller alone, as a
 * member of a room or as someone invited to it. */
export default function togetherApi(ctx: RequestContext) {
  return {
    /** Who may watch `itemId` with the caller, the caller left out. */
    people: (itemId: ItemId) => ctx.get('/together/people', Watcher.array(), { query: { itemId } }),

    /** The rooms the caller is in or invited to. */
    rooms: () => ctx.get('/together/rooms', Room.array()),

    room: (roomId: RoomId) => ctx.get(ROOM, Room, at(roomId)),

    start: (body: RoomStart) => ctx.post('/together/rooms', Room, { body }),

    /** Also settles the caller's invitation on every device. */
    join: (roomId: RoomId) => ctx.post(`${ROOM}/join`, Room, at(roomId)),

    /** Makes `seat` the one device the caller watches on, in place of any other
     * of theirs, and resolves with the room after it. A server from before it
     * answers 404. */
    sit: (roomId: RoomId, seat: PeerId) =>
      ctx.put(`${ROOM}/seat`, Room, { ...at(roomId), body: { seat } }),

    /** Leaves the room. Naming the `seat` that closed leaves nothing when the
     * caller watches on another device by now. */
    leave: (roomId: RoomId, seat?: PeerId) =>
      ctx.post(`${ROOM}/leave`, { ...at(roomId), body: seat && { seat } }),

    invite: (roomId: RoomId, userIds: readonly UserId[]) =>
      ctx.post(`${ROOM}/invite`, { ...at(roomId), body: { userIds } }),

    /** *Not now*: the invitation goes, and the room stays on the caller's home
     * while it lasts. */
    decline: (roomId: RoomId) => ctx.post(`${ROOM}/decline`, at(roomId)),

    /** Resolves with the room after the command, which is the room unchanged
     * when the command was based on an older `seq`. */
    command: (roomId: RoomId, command: RoomCommand) =>
      ctx.post(`${ROOM}/commands`, Room, { ...at(roomId), body: command }),

    /** Resolves with the room after the move, unchanged when the watch was
     * based on an older `seq` or names the title the room already watches. */
    watch: (roomId: RoomId, watch: RoomWatch) =>
      ctx.post(`${ROOM}/watch`, Room, { ...at(roomId), body: watch }),

    report: (roomId: RoomId, report: MemberReport) =>
      ctx.post(`${ROOM}/report`, { ...at(roomId), body: report }),

    react: (roomId: RoomId, reaction: Reaction) =>
      ctx.post(`${ROOM}/reactions`, { ...at(roomId), body: { reaction } }),

    message: (roomId: RoomId, text: string) =>
      ctx.post(`${ROOM}/messages`, { ...at(roomId), body: { text } }),

    ...callApi(ctx),
  };
}

declare module '../../core/client' {
  interface Domains {
    together: ReturnType<typeof togetherApi>;
  }
}
