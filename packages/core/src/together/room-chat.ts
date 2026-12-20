import type { Reaction, TogetherEvent, Watcher } from '@kromatv/client/together';
import { Listeners } from '../cast/google-cast/listeners';

/** A message said in a room, numbered in the order the session kept it. */
export interface RoomMessage {
  id: number;
  by: Watcher;
  text: string;
  atMs: number;
}

/** A reaction someone sent to a room. */
export interface RoomReaction {
  by: Watcher;
  reaction: Reaction;
}

/** What was said in a room while a session ran: its messages, oldest first, and
 * the latest reaction, null before the first. */
export interface RoomChatState {
  messages: readonly RoomMessage[];
  reaction: RoomReaction | null;
}

/** What a room session has heard said, in the shape `useSyncExternalStore`
 * takes. */
export interface RoomChatFeed {
  subscribe: (watcher: () => void) => () => void;
  snapshot: () => RoomChatState;
}

/** A frame of the event socket that says something in a room. */
export type RoomSaid = Exclude<TogetherEvent, { type: 'together.room' }>;

const QUIET: RoomChatState = { messages: [], reaction: null };

/** What is said in one room while a session runs, held in memory and nowhere
 * else: every reaction a new one, even the same sent twice. */
export class RoomChat implements RoomChatFeed {
  private readonly watchers = new Listeners();
  private state = QUIET;
  private kept = 0;

  subscribe = (watcher: () => void): (() => void) => this.watchers.add(watcher);

  snapshot = (): RoomChatState => this.state;

  heard(said: RoomSaid): void {
    if (said.type === 'together.reaction') {
      this.change({ ...this.state, reaction: { by: said.by, reaction: said.reaction } });
    } else {
      this.keep(said);
    }
  }

  keep({ by, text, atMs }: Omit<RoomMessage, 'id'>): void {
    this.kept += 1;
    const message = { id: this.kept, by, text, atMs };
    this.change({ ...this.state, messages: [...this.state.messages, message] });
  }

  clear(): void {
    if (this.state !== QUIET) {
      this.change(QUIET);
    }
  }

  private change(state: RoomChatState): void {
    this.state = state;
    this.watchers.notify();
  }
}
