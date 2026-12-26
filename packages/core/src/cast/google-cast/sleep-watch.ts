import type { Playhead } from './casting';

const SLEPT_MS = 90_000;

/** Tells whether a sender still knows where the title on the TV is. A phone's
 *  timers stand still while it sleeps, and as it wakes its Cast SDK repeats
 *  where the title was when it fell asleep: neither that nor the clock says
 *  where the title is, so nothing is known until the TV is heard again. */
export class SleepWatch {
  private readonly now: () => number;
  private awakeAt: number;
  private lost: Playhead | null = null;

  constructor(now: () => number) {
    this.now = now;
    this.awakeAt = now();
  }

  /** Whether the title was lost while the sender slept, and not heard since. */
  get isLost(): boolean {
    return this.lost !== null;
  }

  /** Notes that the sender is awake. `last` is the playhead as it last knew it,
   *  lost when more than a nap went by since the note before. */
  look(last: Playhead | null): void {
    const now = this.now();
    if (now - this.awakeAt > SLEPT_MS) {
      this.lost ??= last;
    }
    this.awakeAt = now;
  }

  /** Takes a report of the TV for its word once the title moved on in it as it
   *  must have while the sender slept. */
  hear(playhead: Playhead): void {
    const { lost } = this;
    if (!lost) {
      return;
    }
    const slept = playhead.at - lost.at;
    if (!lost.playing || playhead.positionMs - lost.positionMs >= slept / 2) {
      this.lost = null;
    }
  }

  /** The TV took an order or a new title, so what follows is known again. */
  answered(): void {
    this.lost = null;
    this.awakeAt = this.now();
  }
}
