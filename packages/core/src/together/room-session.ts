import { KromaApiError } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { ItemId } from '@kromatv/client/media';
import {
  type MemberReport,
  MessageText,
  type Reaction,
  type Room,
  type RoomChange,
  type RoomCommand,
  TogetherEvent,
  Watcher,
} from '@kromatv/client/together';
import { Listeners } from '../cast/google-cast/listeners';
import { PlaybackCoordinator } from './playback-coordinator';
import { RoomChat, type RoomChatFeed } from './room-chat';
import { RoomClock } from './room-clock';
import type { RoomSessionClient, RoomSessionOptions } from './room-session-options';
import { monotonicNow, scheduleTimeout } from './timing';

const GONE = 404;

const roomIdOf = (event: TogetherEvent) =>
  event.type === 'together.room' ? event.room.id : event.roomId;

const isWatching = (room: Room, viewer: UserId) =>
  room.members.some(({ userId }) => userId === viewer);

/** Why a room went on without this person: `nextTitle` once it moved on to a
 * title they may not watch. */
export type RoomLeftOut = 'nextTitle';

/** The room as the session last heard it, and the change its frame came with:
 * null when it came from a fetch or from this person's own command. `room`
 * reads `ended` once the server no longer knows it, once this person left, and
 * once the room went on without them, which `leftOut` says why. */
export interface RoomSessionState {
  room: Room;
  change: RoomChange | null;
  leftOut: RoomLeftOut | null;
}

/** One person watching in one room, on any screen: one {@link RoomClock} and one
 * {@link PlaybackCoordinator} fed with every frame for this room, the room
 * fetched again on every open of the socket, and the person's commands and
 * reports sent for it. It stops when the room ends, which halts the player, and
 * when the server answers that the room is gone, the person leaves, or the room
 * moves on to a title they may not watch, which leaves the player playing on its
 * own. A room that moves on to another title with them is one this player no
 * longer follows: the player of that title takes over. `subscribe` and
 * `snapshot` are the shape `useSyncExternalStore` takes. `chat` holds what is
 * said in the room while it runs, the person's own messages and changes among
 * them, and forgets it once the room is over for the person. */
export class RoomSession {
  private readonly client: RoomSessionClient;
  /** The event socket the session hears, for another part of the room, such
   * as its call, to hear the same frames. */
  readonly listen: RoomSessionOptions['listen'];
  private readonly viewer: UserId | null;
  private readonly clock: RoomClock;
  private readonly coordinator: PlaybackCoordinator;
  private readonly watchers = new Listeners();
  private readonly talk = new RoomChat();
  readonly chat: RoomChatFeed = this.talk;
  private state: RoomSessionState;
  private running = false;
  private unlisten: (() => void) | null = null;

  constructor(options: RoomSessionOptions) {
    const { client, room, player, now = monotonicNow, schedule = scheduleTimeout } = options;
    this.client = client;
    this.listen = options.listen;
    this.viewer = options.viewer;
    this.state = { room, change: null, leftOut: null };
    this.clock = new RoomClock({
      readServerMs: () => client.server.time().then(({ nowMs }) => nowMs),
      now,
      schedule,
    });
    this.coordinator = new PlaybackCoordinator({
      room,
      clock: this.clock,
      player,
      sink: {
        command: (command) => this.command(command),
        report: (report) => this.report(report),
      },
      now,
      schedule,
    });
  }

  start(): void {
    this.stop();
    this.running = true;
    this.clock.start();
    this.coordinator.start();
    this.unlisten = this.listen({
      onOpen: () => this.fetch(),
      onEvent: (frame) => this.heard(frame),
    });
  }

  play(): void {
    this.coordinator.play();
  }

  pause(): void {
    this.coordinator.pause();
  }

  seek(positionMs: number): void {
    this.coordinator.seek(positionMs);
  }

  preview(positionMs: number): void {
    this.coordinator.preview(positionMs);
  }

  cancelPreview(): void {
    this.coordinator.cancelPreview();
  }

  ready(): void {
    this.coordinator.ready();
  }

  stalled(): void {
    this.coordinator.stalled();
  }

  background(): void {
    this.coordinator.background();
  }

  foreground(): void {
    this.clock.foreground();
    this.coordinator.foreground();
  }

  /** Moves everyone on to `itemId`, from its start, based on the room as the
   * session holds it: someone else's play, pause, seek or move heard first
   * makes it change nothing. */
  watch(itemId: ItemId): void {
    if (this.running) {
      const { id, seq } = this.state.room;
      this.take(this.client.together.watch(id, { itemId, seq }));
    }
  }

  /** Takes on what `previous`, the session of a player that opened in the same
   * room before this one, heard: what was said there, and the move of the room
   * on to this session's title, which brought this player. */
  carryOn(previous: RoomSession): void {
    this.talk.takeOver(previous.talk);
    const { room, change } = previous.state;
    if (change?.kind === 'watch' && room.itemId === this.state.room.itemId) {
      this.state = { ...this.state, change };
      this.tell();
    }
  }

  async leave(): Promise<void> {
    this.end();
    await this.client.together.leave(this.state.room.id).catch(() => undefined);
  }

  stop(): void {
    this.running = false;
    this.unlisten?.();
    this.unlisten = null;
    this.clock.stop();
    this.coordinator.stop();
  }

  /** Sends `reaction` to the others, and keeps it at once as the viewer's, so
   * it shows here as soon as it is picked: the server tells only the others.
   * Rejects what the server refused. */
  react(reaction: Reaction): Promise<void> {
    const { room } = this.state;
    const me = room.members.find(({ userId }) => userId === this.viewer);
    if (me) {
      this.talk.reacted({ by: Watcher.parse(me), reaction });
    }
    return this.client.together.react(room.id, reaction);
  }

  /** Sends `text`, trimmed, to the others, and keeps it as `from` said it once
   * the server took it: the server tells only the others. Rejects a text that
   * is not a message, and what the server refused. */
  async message(text: string, from: Watcher): Promise<void> {
    const said = MessageText.parse(text);
    await this.client.together.message(this.state.room.id, said);
    if (this.running) {
      this.talk.keep({ by: from, text: said, atMs: Date.now() });
    }
  }

  subscribe = (watcher: () => void): (() => void) => this.watchers.add(watcher);

  snapshot = (): RoomSessionState => this.state;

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

  private fetch(): void {
    if (this.running) {
      this.take(this.client.together.room(this.state.room.id));
    }
  }

  private take(answer: Promise<Room>): void {
    void answer.then(
      (room) => this.follow(room, null),
      (error: unknown) => this.failed(error),
    );
  }

  private command(command: RoomCommand): Promise<Room> {
    const answer = this.client.together.command(this.state.room.id, command);
    void answer.then(
      (room) => this.hold(room, null),
      (error: unknown) => this.failed(error),
    );
    return answer;
  }

  private report(report: MemberReport): Promise<void> {
    return this.client.together
      .report(this.state.room.id, report)
      .catch((error: unknown) => this.failed(error));
  }

  private follow(room: Room, change: RoomChange | null): void {
    if (this.leavesOut(room, change)) {
      this.end({ room, change, leftOut: 'nextTitle' });
      return;
    }
    this.coordinator.update(room);
    this.hold(room, change);
  }

  private leavesOut(room: Room, change: RoomChange | null): boolean {
    const moved = change?.kind === 'watch' && room.seq >= this.state.room.seq;
    return moved && this.viewer !== null && !isWatching(room, this.viewer);
  }

  private hold(room: Room, change: RoomChange | null): void {
    const held = this.state.room.seq;
    if (room.seq < held || (room.seq === held && change === null)) {
      return;
    }
    if (room.phase === 'ended') {
      this.end({ room, change, leftOut: null });
      return;
    }
    this.state = { room, change, leftOut: null };
    this.talk.moved(room, change);
    this.tell();
  }

  private failed(error: unknown): void {
    if (this.running && error instanceof KromaApiError && error.status === GONE) {
      this.end();
    }
  }

  private end(last: RoomSessionState = this.unchanged()): void {
    this.stop();
    this.talk.clear();
    this.state = { ...last, room: { ...last.room, phase: 'ended' } };
    this.tell();
  }

  private unchanged(): RoomSessionState {
    return { room: this.state.room, change: null, leftOut: null };
  }

  private tell(): void {
    this.watchers.notify();
  }
}
