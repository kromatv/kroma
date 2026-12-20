import { type KromaClient, KromaApiError } from '@kromatv/client';
import {
  type MemberReport,
  type Room,
  type RoomChange,
  type RoomCommand,
  TogetherEvent,
} from '@kromatv/client/together';
import { PlaybackCoordinator } from './playback-coordinator';
import { RoomClock } from './room-clock';
import { monotonicNow, type Schedule, scheduleTimeout } from './timing';
import type { TogetherPlayer } from './together-player';

const GONE = 404;

/** What hears the event socket for a {@link RoomSession}: `onOpen` on every
 * connect and reconnect, `onEvent` with every frame as it came. */
export interface RoomFrameListener {
  onOpen: () => void;
  onEvent: (frame: unknown) => void;
}

/** The calls a {@link RoomSession} makes. */
export interface RoomSessionClient {
  together: Pick<KromaClient['together'], 'room' | 'command' | 'report' | 'leave'>;
  server: Pick<KromaClient['server'], 'time'>;
}

/** The room as the session last heard it, and the change its frame came with:
 * null when it came from a fetch or from this person's own command. `room`
 * reads `ended` once the server no longer knows it, and once this person left. */
export interface RoomSessionState {
  room: Room;
  change: RoomChange | null;
}

/** `room` is the room as joined or started. `listen` hears the event socket
 * until the function it returns is called. `now` is a local monotonic clock in
 * ms, by default `performance.now()`. */
export interface RoomSessionOptions {
  client: RoomSessionClient;
  room: Room;
  player: TogetherPlayer;
  listen: (listener: RoomFrameListener) => () => void;
  now?: () => number;
  schedule?: Schedule;
}

/** One person watching in one room, on any screen: one {@link RoomClock} and one
 * {@link PlaybackCoordinator} fed with every frame for this room, the room
 * fetched again on every open of the socket, and the person's commands and
 * reports sent for it. It stops when the room ends, which halts the player, and
 * when the server answers that the room is gone or the person leaves, which
 * leaves the player playing on its own. `subscribe` and `snapshot` are the shape
 * `useSyncExternalStore` takes. */
export class RoomSession {
  private readonly client: RoomSessionClient;
  private readonly listen: RoomSessionOptions['listen'];
  private readonly clock: RoomClock;
  private readonly coordinator: PlaybackCoordinator;
  private readonly watchers = new Set<() => void>();
  private state: RoomSessionState;
  private running = false;
  private unlisten: (() => void) | null = null;

  constructor(options: RoomSessionOptions) {
    const { client, room, player, now = monotonicNow, schedule = scheduleTimeout } = options;
    this.client = client;
    this.listen = options.listen;
    this.state = { room, change: null };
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

  subscribe = (watcher: () => void): (() => void) => {
    this.watchers.add(watcher);
    return () => {
      this.watchers.delete(watcher);
    };
  };

  snapshot = (): RoomSessionState => this.state;

  private heard(frame: unknown): void {
    const event = TogetherEvent.safeParse(frame);
    if (event.data?.type === 'together.room' && event.data.room.id === this.state.room.id) {
      const { room, change = null } = event.data;
      this.follow(room, change);
    }
  }

  private fetch(): void {
    if (this.running) {
      void this.client.together.room(this.state.room.id).then(
        (room) => this.follow(room, null),
        (error: unknown) => this.failed(error),
      );
    }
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
    this.coordinator.update(room);
    this.hold(room, change);
  }

  private hold(room: Room, change: RoomChange | null): void {
    const held = this.state.room.seq;
    if (room.seq < held || (room.seq === held && change === null)) {
      return;
    }
    this.state = { room, change };
    if (room.phase === 'ended') {
      this.stop();
    }
    this.tell();
  }

  private failed(error: unknown): void {
    if (this.running && error instanceof KromaApiError && error.status === GONE) {
      this.end();
    }
  }

  private end(): void {
    this.stop();
    this.state = { room: { ...this.state.room, phase: 'ended' }, change: null };
    this.tell();
  }

  private tell(): void {
    for (const watcher of this.watchers) {
      watcher();
    }
  }
}
