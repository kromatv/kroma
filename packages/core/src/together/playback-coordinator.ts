import type { ItemId } from '@kromatv/client/media';
import type { MemberReport, Room, RoomCommand } from '@kromatv/client/together';
import { driftCorrection } from './drift-correction';
import { MemberReporter } from './member-reporter';
import { PlayerSeeker } from './player-seeker';
import type { RoomClock } from './room-clock';
import { roomPositionMs } from './room-position';
import { pastTheEnd, withinTitle } from './title-end';
import { monotonicNow, repeat, type Schedule, scheduleTimeout } from './timing';
import type { TogetherPlayer } from './together-player';

const TICK_MS = 250;
const HELD_TOLERANCE_MS = 50;

/** Where a coordinator sends what it says to the room. `command` resolves with
 * the room after the command, as `client.together.command` does. */
export interface RoomSink {
  command(command: RoomCommand): Promise<Room>;
  report(report: MemberReport): Promise<unknown>;
}

/** `room` is the room as joined; `now` is the local monotonic clock in ms, by
 * default `performance.now()`. */
export interface PlaybackCoordinatorOptions {
  room: Room;
  clock: Pick<RoomClock, 'serverNow'>;
  player: TogetherPlayer;
  sink: RoomSink;
  now?: () => number;
  schedule?: Schedule;
}

/** Keeps one local player in step with its room, and says what the person does
 * to everyone. `update` takes each room frame and ignores one older than the
 * room it holds. `pause`, `play` and `seek` are the person's commands, each
 * based on the room it holds; a `play` in a room that already plays starts this
 * player again instead, as after a platform refused to start it. `preview`
 * moves this screen alone while the person drags, until `seek` drops or
 * `cancelPreview` lets go. `ready`, `stalled`, `background` and `foreground`
 * are the player's and the app's events, which it reports; in the background
 * only `foreground` is heard. A room that moved on to another title is one this
 * player cannot follow: it stops there, the player paused, and reports nothing
 * more. */
export class PlaybackCoordinator {
  private room: Room;
  private readonly itemId: ItemId;
  private readonly clock: Pick<RoomClock, 'serverNow'>;
  private readonly player: TogetherPlayer;
  private readonly sink: RoomSink;
  private readonly schedule: Schedule;
  private readonly seeker: PlayerSeeker;
  private readonly reporter: MemberReporter;
  private rate = 1;
  private playing: boolean | null = null;
  private previewing = false;
  private pending = 0;
  private cancelTick: (() => void) | null = null;
  private cancelStart: (() => void) | null = null;

  constructor({
    room,
    clock,
    player,
    sink,
    now = monotonicNow,
    schedule = scheduleTimeout,
  }: PlaybackCoordinatorOptions) {
    this.room = room;
    this.itemId = room.itemId;
    this.clock = clock;
    this.player = player;
    this.sink = sink;
    this.schedule = schedule;
    this.seeker = new PlayerSeeker(player, now);
    this.reporter = new MemberReporter({
      send: (report) => void this.sink.report(report).catch(() => undefined),
      seq: () => this.room.seq,
      schedule: this.schedule,
    });
  }

  start(): void {
    this.stop();
    this.cancelTick = repeat(this.schedule, TICK_MS, () => this.correct());
    this.reporter.start();
    this.follow();
  }

  update(room: Room): void {
    if (room.seq >= this.room.seq) {
      this.room = room;
      this.follow();
    }
  }

  play(): void {
    if (this.room.phase === 'playing') {
      this.playing = null;
      this.follow();
      return;
    }
    this.send({ type: 'play', seq: this.room.seq });
  }

  pause(): void {
    const positionMs = this.player.positionMs();
    this.halt();
    this.send({ type: 'pause', seq: this.room.seq, positionMs });
  }

  seek(positionMs: number): void {
    this.previewing = false;
    this.send({ type: 'seek', seq: this.room.seq, positionMs });
  }

  preview(positionMs: number): void {
    this.previewing = true;
    void Promise.resolve()
      .then(() => this.player.seek(positionMs))
      .catch(() => undefined);
  }

  cancelPreview(): void {
    this.previewing = false;
    this.follow();
  }

  ready(): void {
    this.say('watching');
  }

  stalled(): void {
    this.say('stalled');
  }

  background(): void {
    this.reporter.set('away');
  }

  foreground(): void {
    this.reporter.set('watching');
    this.playing = null;
    this.follow();
  }

  stop(): void {
    this.cancelTick?.();
    this.cancelTick = null;
    this.cancelStart?.();
    this.cancelStart = null;
    this.reporter.stop();
    this.setRate(1);
  }

  /** Stops keeping the player in step, and pauses it. */
  letGo(): void {
    this.stop();
    this.halt();
  }

  private say(state: 'watching' | 'stalled'): void {
    if (this.reporter.state() !== 'away') {
      this.reporter.set(state);
    }
  }

  private following(): boolean {
    const away = this.reporter.state() === 'away';
    return this.cancelTick !== null && this.pending === 0 && !this.previewing && !away;
  }

  private follow(): void {
    if (this.room.itemId !== this.itemId) {
      this.letGo();
    } else if (this.following()) {
      this.place();
      this.answerStart();
    }
  }

  private answerStart(): void {
    if (this.room.phase === 'starting' && this.reporter.state() !== 'loading') {
      this.reporter.answer();
    }
  }

  private place(): void {
    this.cancelStart?.();
    this.cancelStart = null;
    const { phase, anchor } = this.room;
    const serverMs = this.clock.serverNow();
    const startsInMs = serverMs === null ? 0 : anchor.atServerMs - serverMs;
    if (phase === 'playing' && startsInMs <= 0) {
      this.resume();
      this.correct();
      return;
    }
    this.halt();
    if (phase === 'ended') {
      return;
    }
    this.seekIfOff(anchor.positionMs);
    if (phase === 'playing') {
      this.cancelStart = this.schedule(() => this.place(), startsInMs);
    }
  }

  private serverMsOnceStarted(): number | null {
    const serverMs = this.clock.serverNow();
    const started = serverMs !== null && serverMs >= this.room.anchor.atServerMs;
    return this.room.phase === 'playing' && started ? serverMs : null;
  }

  private correct(): void {
    const roomMs = this.roomMsToFollow();
    if (roomMs === null) {
      return;
    }
    const correction = driftCorrection({
      driftMs: this.player.positionMs() - roomMs,
      rate: this.player.canChangeRate() ? this.rate : null,
      sinceSeekMs: this.seeker.sinceLastMs(),
    });
    if (correction.kind === 'rate') {
      this.setRate(correction.rate);
    } else if (correction.kind === 'seek') {
      this.seekTo(withinTitle(this.endMs(), roomMs + this.seeker.aheadMs()));
    }
  }

  private roomMsToFollow(): number | null {
    const serverMs = this.serverMsOnceStarted();
    if (serverMs === null || !this.following() || this.seeker.busy()) {
      return null;
    }
    const roomMs = roomPositionMs(this.room, serverMs);
    return pastTheEnd(this.endMs(), roomMs, this.player.positionMs()) ? null : roomMs;
  }

  private endMs(): number | null {
    return this.player.endMs?.() ?? null;
  }

  private seekIfOff(positionMs: number): void {
    if (Math.abs(this.player.positionMs() - positionMs) > HELD_TOLERANCE_MS) {
      this.seekTo(positionMs);
    }
  }

  private seekTo(positionMs: number): void {
    this.setRate(1);
    this.reporter.set('loading');
    void this.seeker.seek(positionMs).then(() => this.seekSettled());
  }

  private seekSettled(): void {
    if (!this.seeker.busy() && this.reporter.state() === 'loading') {
      this.reporter.set('watching');
    }
  }

  private resume(): void {
    if (this.playing !== true) {
      this.playing = true;
      this.player.play();
    }
  }

  private halt(): void {
    this.setRate(1);
    if (this.playing !== false) {
      this.playing = false;
      this.player.pause();
    }
  }

  private setRate(rate: number): void {
    if (rate !== this.rate) {
      this.rate = rate;
      this.player.setRate?.(rate);
    }
  }

  private send(command: RoomCommand): void {
    this.pending += 1;
    void this.sink.command(command).then(
      (room) => this.answered(room),
      () => this.answered(null),
    );
  }

  private answered(room: Room | null): void {
    this.pending -= 1;
    if (room !== null && room.seq >= this.room.seq) {
      this.room = room;
    }
    this.follow();
  }
}
