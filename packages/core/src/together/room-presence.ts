import { KromaApiError } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import {
  MessageText,
  type Reaction,
  type Room,
  type RoomChange,
  TogetherEvent,
  Watcher,
} from '@kromatv/client/together';
import { chatOnDevice } from './chat-on-device';
import type { RoomChat, RoomChatFeed } from './room-chat';
import { isWatching } from './room-entry';
import type {
  RoomPresenceOptions,
  RoomSessionOptions,
  RoomSessionState,
} from './room-session-options';
import { Watched } from './watched';

const GONE = 404;

const roomIdOf = (event: TogetherEvent) =>
  event.type === 'together.room' ? event.room.id : event.roomId;

/** One person in one room on a device that plays nothing there: it hears the
 * room and speaks in it while they watch on another of their screens. The room
 * is fetched again on every open of the socket. It stops when the room ends,
 * when the server answers that it is gone, and once the person is no longer in
 * it. `chat` holds what is said in the room, the person's own messages and
 * changes among them, and forgets it once the room is over for the person. */
export class RoomPresence extends Watched<RoomSessionState> {
  /** The event socket the room is heard on, for another part of it, such as
   * its call, to hear the same frames. */
  readonly listen: RoomSessionOptions['listen'];
  readonly chat: RoomChatFeed;
  protected readonly viewer: UserId | null;
  protected running = false;
  private readonly together: RoomPresenceOptions['client']['together'];
  private readonly talk: RoomChat;
  private unlisten: (() => void) | null = null;

  constructor({ client, room, viewer, listen }: RoomPresenceOptions) {
    super({ room, change: null, leftOut: null });
    this.together = client.together;
    this.viewer = viewer;
    this.listen = listen;
    this.talk = chatOnDevice(client.together, room.id);
    this.chat = this.talk;
  }

  start(): void {
    this.stop();
    this.running = true;
    this.unlisten = this.listen({
      onOpen: () => this.opened(),
      onEvent: (frame) => this.heard(frame),
    });
  }

  stop(): void {
    this.running = false;
    this.unlisten?.();
    this.unlisten = null;
  }

  /** Takes the person out of the room, on whichever screen they watch. */
  async leave(): Promise<void> {
    this.end();
    await this.together.leave(this.state.room.id).catch(() => undefined);
  }

  /** Sends `reaction` to the others, and keeps it at once as the viewer's: the
   * server tells only the others. Rejects what the server refused. */
  react(reaction: Reaction): Promise<void> {
    const { room } = this.state;
    const me = room.members.find(({ userId }) => userId === this.viewer);
    if (me) {
      this.talk.reacted({ by: Watcher.parse(me), reaction });
    }
    return this.together.react(room.id, reaction);
  }

  /** Sends `text`, trimmed, to the others, and keeps it as `from` said it once
   * the server took it: the server tells only the others. Rejects a text that
   * is not a message, and what the server refused. */
  async message(text: string, from: Watcher): Promise<void> {
    const said = MessageText.parse(text);
    await this.together.message(this.state.room.id, said);
    if (this.running) {
      this.talk.keep({ by: from, text: said, atMs: Date.now() });
    }
  }

  protected opened(): void {
    if (this.running) {
      this.take(this.together.room(this.state.room.id));
    }
  }

  protected follow(room: Room, change: RoomChange | null): void {
    if (isWatching(room, this.viewer)) {
      this.hold(room, change);
    } else {
      this.end({ room, change });
    }
  }

  protected take(answer: Promise<Room>): void {
    void answer.then(
      (room) => this.follow(room, null),
      (error: unknown) => this.failed(error),
    );
  }

  protected hold(room: Room, change: RoomChange | null): void {
    const held = this.state.room.seq;
    if (room.seq < held || (room.seq === held && change === null)) {
      return;
    }
    if (room.phase === 'ended') {
      this.end({ room, change });
      return;
    }
    this.change({ room, change, leftOut: null });
    this.talk.moved(room, change);
  }

  protected failed(error: unknown): void {
    if (this.running && error instanceof KromaApiError && error.status === GONE) {
      this.end();
    }
  }

  protected end(last: Partial<RoomSessionState> = {}): void {
    this.halt(last);
    this.talk.clear();
  }

  /** Stops here and keeps what was said, for the person's other screen. */
  protected halt(last: Partial<RoomSessionState> = {}): void {
    const { room = this.state.room, change = null, leftOut = null } = last;
    this.stop();
    this.change({ room: { ...room, phase: 'ended' }, change, leftOut });
  }

  private heard(frame: unknown): void {
    const event = TogetherEvent.safeParse(frame).data;
    if (event && roomIdOf(event) === this.state.room.id) {
      this.hear(event);
    }
  }

  private hear(event: TogetherEvent): void {
    if (event.type === 'together.room') {
      const { room, change = null } = event;
      this.follow(room, change);
    } else {
      this.talk.heard(event);
    }
  }
}
