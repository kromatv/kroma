import type { Reaction, Room, RoomChange, TogetherEvent, Watcher } from '@kromatv/client/together';
import { Listeners } from '../cast/google-cast/listeners';

/** How many things said a room keeps, the oldest dropped first. */
export const ROOM_CHAT_KEPT = 200;

/** What someone does to a room that its history keeps: the room's own waits
 * for a stalled player only hold it a moment, and are left out. */
export type RoomMove = Extract<
  RoomChange['kind'],
  'play' | 'pause' | 'seek' | 'watch' | 'join' | 'leave'
>;

interface RoomEntryBase {
  id: number;
  by: Watcher;
  atMs: number;
}

/** A message said in a room. */
export interface RoomMessage extends RoomEntryBase {
  kind: 'message';
  text: string;
}

/** A reaction someone sent to a room, `atMs` when it came. */
export interface RoomReaction extends RoomEntryBase {
  kind: 'reaction';
  reaction: Reaction;
}

/** Something someone did to a room, and where the room stood after it. */
export interface RoomMoved extends RoomEntryBase {
  kind: 'change';
  move: RoomMove;
  positionMs: number;
}

/** One thing in a room's timeline, numbered in the order the session kept it. */
export type RoomEntry = RoomMessage | RoomReaction | RoomMoved;

/** What happened in a room while a session ran, oldest first, and how many
 * messages from the others came since the person last read them. */
export interface RoomChatState {
  entries: readonly RoomEntry[];
  unread: number;
}

/** What a room session has heard said, in the shape `useSyncExternalStore`
 * takes, and `read`, once the person has seen every message. */
export interface RoomChatFeed {
  subscribe: (watcher: () => void) => () => void;
  snapshot: () => RoomChatState;
  read: () => void;
}

/** A frame of the event socket that says something in a room. */
export type RoomSaid = Exclude<TogetherEvent, { type: 'together.room' }>;

const QUIET: RoomChatState = { entries: [], unread: 0 };

const MOVES: ReadonlySet<RoomChange['kind']> = new Set([
  'play',
  'pause',
  'seek',
  'watch',
  'join',
  'leave',
]);

const isMove = (kind: RoomChange['kind']): kind is RoomMove => MOVES.has(kind);

/** What happens in one room while a session runs, held in memory and nowhere
 * else: every reaction a new one, even the same sent twice, and every change
 * kept once, however often its room is heard. */
export class RoomChat implements RoomChatFeed {
  private readonly watchers = new Listeners();
  private state = QUIET;
  private kept = 0;
  private movedAt = -1;

  subscribe = (watcher: () => void): (() => void) => this.watchers.add(watcher);

  snapshot = (): RoomChatState => this.state;

  read = (): void => {
    if (this.state.unread > 0) {
      this.change({ ...this.state, unread: 0 });
    }
  };

  heard(said: RoomSaid): void {
    if (said.type === 'together.reaction') {
      const { by, reaction } = said;
      this.add((id) => ({ kind: 'reaction', id, by, reaction, atMs: Date.now() }));
    } else {
      const { by, text, atMs } = said;
      this.add((id) => ({ kind: 'message', id, by, text, atMs }), 1);
    }
  }

  keep({ by, text, atMs }: Pick<RoomMessage, 'by' | 'text' | 'atMs'>): void {
    this.add((id) => ({ kind: 'message', id, by, text, atMs }));
  }

  moved(room: Room, change: RoomChange | null): void {
    if (!change || !isMove(change.kind) || room.seq <= this.movedAt) {
      return;
    }
    this.movedAt = room.seq;
    const { positionMs } = room.anchor;
    const { by, kind } = change;
    this.add((id) => ({ kind: 'change', id, by, move: kind, positionMs, atMs: Date.now() }));
  }

  /** Holds what `from` held, in place of what it held itself. */
  takeOver(from: RoomChat): void {
    this.kept = from.kept;
    this.movedAt = from.movedAt;
    this.change(from.state);
  }

  clear(): void {
    this.movedAt = -1;
    if (this.state !== QUIET) {
      this.change(QUIET);
    }
  }

  private add(numbered: (id: number) => RoomEntry, unread = 0): void {
    this.kept += 1;
    const entries = [...this.state.entries, numbered(this.kept)].slice(-ROOM_CHAT_KEPT);
    this.change({ entries, unread: this.state.unread + unread });
  }

  private change(state: RoomChatState): void {
    this.state = state;
    this.watchers.notify();
  }
}
