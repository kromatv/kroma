import { type MemberReport, Room, type RoomCommand } from '@kromatv/client/together';
import { vi } from 'vitest';
import { PlaybackCoordinator } from './playback-coordinator';
import type { RoomClock } from './room-clock';
import type { TogetherPlayer } from './together-player';

const SERVER_AHEAD_MS = 1_000_000;

export const serverNow = () => Date.now() + SERVER_AHEAD_MS;

const serverClock: Pick<RoomClock, 'serverNow'> = { serverNow };

export function room(overrides: Partial<Omit<Room, 'id' | 'itemId'>> = {}): Room {
  return Room.parse({
    id: 'room-1',
    itemId: 'item-1',
    phase: 'playing',
    anchor: { positionMs: 0, atServerMs: serverNow() },
    seq: 1,
    members: [],
    ...overrides,
  });
}

export const onAnotherTitle = (held: Room): Room => Room.parse({ ...held, itemId: 'item-2' });

export const playingFromZero = () => room({ anchor: { positionMs: 0, atServerMs: serverNow() } });

export const settle = () => vi.advanceTimersByTimeAsync(0);

const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class FakePlayer implements TogetherPlayer {
  readonly seeks: number[] = [];
  readonly rates: number[] = [];
  playing = false;
  rate = 1;
  seekMs = 0;
  changesRate = true;
  endsAtMs: number | null = null;
  private baseMs = 0;
  private sinceMs = Date.now();
  private seeking = false;

  positionMs(): number {
    const moving = this.playing && !this.seeking;
    const atMs = moving ? this.baseMs + (Date.now() - this.sinceMs) * this.rate : this.baseMs;
    return Math.min(atMs, this.endsAtMs ?? atMs);
  }

  play(): void {
    this.rebase(this.positionMs());
    this.playing = true;
  }

  pause(): void {
    this.rebase(this.positionMs());
    this.playing = false;
  }

  async seek(positionMs: number): Promise<void> {
    this.seeks.push(positionMs);
    this.rebase(positionMs);
    this.seeking = true;
    await later(this.seekMs);
    this.seeking = false;
    this.rebase(positionMs);
  }

  setRate(rate: number): void {
    this.rebase(this.positionMs());
    this.rate = rate;
    this.rates.push(rate);
  }

  canChangeRate(): boolean {
    return this.changesRate;
  }

  endMs(): number | null {
    return this.endsAtMs;
  }

  skew(byMs: number): void {
    this.rebase(this.positionMs() + byMs);
  }

  private rebase(positionMs: number): void {
    this.baseMs = positionMs;
    this.sinceMs = Date.now();
  }
}

export function coordinated(held: Room, player = new FakePlayer(), clock = serverClock) {
  const commands: RoomCommand[] = [];
  const reports: MemberReport[] = [];
  const answers: Array<(answer: Room) => void> = [];
  const coordinator = new PlaybackCoordinator({
    room: held,
    clock,
    player,
    sink: {
      command: (command) => {
        commands.push(command);
        return new Promise<Room>((resolve) => answers.push(resolve));
      },
      report: (report) => {
        reports.push(report);
        return Promise.resolve();
      },
    },
    now: () => Date.now(),
  });
  coordinator.start();
  const answer = (next: Room) => answers.shift()?.(next);
  return { coordinator, player, commands, reports, answer };
}

export const startingIn = (ms: number) =>
  coordinated(room({ anchor: { positionMs: 5000, atServerMs: serverNow() + ms } }));
