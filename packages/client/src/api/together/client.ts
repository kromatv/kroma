import type { RequestContext } from '../../core/client';
import type { UserId } from '../accounts';
import type { ItemId } from '../media';
import { IceServers, type MemberCall, type SignalSend } from './call';
import type { PeerId, RoomId, RoomKey } from './ids';
import {
  type MemberReport,
  type Reaction,
  Room,
  type RoomCommand,
  RoomLink,
  type RoomStart,
  type RoomWatch,
  Watcher,
} from './schemas';

const ROOM = '/together/rooms/:roomId';

const at = (roomId: RoomId) => ({ params: { roomId } });

const callApi = (ctx: RequestContext) => ({
  /** Neither the microphone nor the camera on ends it. A server older than the call answers 404. */
  call: (roomId: RoomId, part: MemberCall) =>
    ctx.put(`${ROOM}/call`, Room, { ...at(roomId), body: part }),

  signal: (roomId: RoomId, send: SignalSend) =>
    ctx.post(`${ROOM}/call/signals`, { ...at(roomId), body: send }),

  iceServers: (roomId: RoomId) => ctx.get(`${ROOM}/call/ice-servers`, IceServers, at(roomId)),

  speaking: (roomId: RoomId, heard: { speaking: boolean }) =>
    ctx.post(`${ROOM}/call/speaking`, { ...at(roomId), body: heard }),
});

/** Watching together: people on one server playing the same title at the same
 * moment, each on their own device. Every call acts for the caller alone, as a
 * member of a room or as someone invited to it. */
export default function togetherApi(ctx: RequestContext) {
  return {
    /** Without the caller. */
    people: (itemId: ItemId) => ctx.get('/together/people', Watcher.array(), { query: { itemId } }),

    rooms: () => ctx.get('/together/rooms', Room.array()),

    room: (roomId: RoomId) => ctx.get(ROOM, Room, at(roomId)),

    start: (body: RoomStart) => ctx.post('/together/rooms', Room, { body }),

    /** Also settles the invitation on every device. The `key` of the room's link lets in someone
     * nobody invited. */
    join: (roomId: RoomId, key?: RoomKey) =>
      ctx.post(`${ROOM}/join`, Room, { ...at(roomId), body: key && { key } }),

    /** What the link to the room carries, for someone watching in it to give. An older server
     * answers 404. */
    link: (roomId: RoomId) => ctx.post(`${ROOM}/link`, RoomLink, at(roomId)),

    /** The one device the caller watches on, in place of any other. An older server answers 404. */
    sit: (roomId: RoomId, seat: PeerId) =>
      ctx.put(`${ROOM}/seat`, Room, { ...at(roomId), body: { seat } }),

    /** Naming the `seat` that closed leaves nothing when the caller watches on another device by
     * now. */
    leave: (roomId: RoomId, seat?: PeerId) =>
      ctx.post(`${ROOM}/leave`, { ...at(roomId), body: seat && { seat } }),

    invite: (roomId: RoomId, userIds: readonly UserId[]) =>
      ctx.post(`${ROOM}/invite`, { ...at(roomId), body: { userIds } }),

    /** The room stays on the caller's home while it lasts. */
    decline: (roomId: RoomId) => ctx.post(`${ROOM}/decline`, at(roomId)),

    /** Resolves with the room, unchanged when the command was based on an older `seq`. */
    command: (roomId: RoomId, command: RoomCommand) =>
      ctx.post(`${ROOM}/commands`, Room, { ...at(roomId), body: command }),

    /** Resolves with the room, unchanged when the watch was based on an older `seq` or names the
     * same title. */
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
