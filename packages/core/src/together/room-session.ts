import type { ItemId } from '@kromatv/client/media';
import type { MemberReport, Room, RoomChange, RoomCommand } from '@kromatv/client/together';
import { PlaybackCoordinator } from './playback-coordinator';
import { RoomClock } from './room-clock';
import { isWatching } from './room-entry';
import { RoomPresence } from './room-presence';
import { RoomSeat } from './room-seat';
import type { RoomSessionClient, RoomSessionOptions } from './room-session-options';
import { monotonicNow, scheduleTimeout } from './timing';

/** A {@link RoomPresence} that watches there, on any screen: one {@link RoomClock}
 * and one {@link PlaybackCoordinator} fed with every frame for this room, and the
 * person's commands and reports sent for it. The end of the room halts the
 * player. The session also stops when the person leaves, or the room moves on to
 * a title they may not watch, which leaves the player playing on its own. A
 * person watches on one device, the last a session started on: the one they had
 * before stops there, its player paused. A room that moves on to another title
 * with them is one this player no longer follows: the player of that title takes
 * over. */
export class RoomSession extends RoomPresence {
  private readonly client: RoomSessionClient;
  private readonly clock: RoomClock;
  private readonly coordinator: PlaybackCoordinator;
  private readonly seat: RoomSeat;

  constructor(options: RoomSessionOptions) {
    super(options);
    const { client, room, player, now = monotonicNow, schedule = scheduleTimeout } = options;
    this.client = client;
    this.seat = new RoomSeat(client.together, room.id, options.viewer);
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

  override start(): void {
    super.start();
    this.clock.start();
    this.coordinator.start();
    this.sit();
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

  /** Takes on the move of the room on to this session's title as `previous`, the
   * session of a player that opened in the same room before this one, heard it:
   * the move that brought this player. */
  carryOn(previous: RoomSession): void {
    const { room, change } = previous.state;
    if (change?.kind === 'watch' && room.itemId === this.state.room.itemId) {
      this.change({ ...this.state, change });
    }
  }

  override async leave(): Promise<void> {
    this.end();
    await this.seat.leave();
  }

  /** Stops here, and leaves the place in the room to another of the person's screens. */
  handOver(): void {
    this.halt();
  }

  override stop(): void {
    super.stop();
    this.clock.stop();
    this.coordinator.stop();
  }

  protected override opened(): void {
    super.opened();
    if (this.running && !this.seat.taken()) {
      this.sit();
    }
  }

  protected override follow(room: Room, change: RoomChange | null): void {
    if (this.seat.lostIn(room)) {
      this.coordinator.letGo();
      this.halt({ room, change, leftOut: 'elsewhere' });
      return;
    }
    if (this.leavesOut(room, change)) {
      this.end({ room, change, leftOut: 'nextTitle' });
      return;
    }
    this.coordinator.update(room);
    this.hold(room, change);
  }

  private sit(): void {
    this.seat.take((room) => this.running && this.follow(room, null));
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
    return this.seat.report(report).catch((error: unknown) => this.failed(error));
  }

  private leavesOut(room: Room, change: RoomChange | null): boolean {
    const moved = change?.kind === 'watch' && room.seq >= this.state.room.seq;
    return moved && this.viewer !== null && !isWatching(room, this.viewer);
  }
}
