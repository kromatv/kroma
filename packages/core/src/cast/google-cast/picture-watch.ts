import type { Casting } from './casting';
import { rungBelow, GOOGLE_CAST_RUNGS } from './rungs';

const PATIENCE_MS = 25_000;
const LAST_PATIENCE_MS = 60_000;
const ASLEEP_MS = 5000;

/** Whether a rung is left to try for `casting` below the one it is on. */
export function hasRungBelow({ item, rung }: Casting): boolean {
  return GOOGLE_CAST_RUNGS[rungBelow(item, rung)] !== undefined;
}

/** Waits for the first picture of a title the TV took. A TV that cannot play
 *  what it was sent does not always say so, and a sender that only listens
 *  would wait for good: `late` runs when none came in time, later on the last
 *  rung, where there is nothing better to send. */
export class PictureWatch {
  private cancel: () => void = () => undefined;
  private readonly now: () => number;
  private readonly late: (casting: Casting) => void;

  constructor(now: () => number, late: (casting: Casting) => void) {
    this.now = now;
    this.late = late;
  }

  /** Waits for `casting`, unless its picture was seen already. */
  follow(casting: Casting | null): void {
    this.stop();
    if (casting?.playedAt === null) {
      this.wait(casting, hasRungBelow(casting) ? PATIENCE_MS : LAST_PATIENCE_MS);
    }
  }

  stop(): void {
    this.cancel();
  }

  // A phone's timers stand still while it sleeps, and the TV's reports with them.
  private wait(casting: Casting, ms: number): void {
    const due = this.now() + ms;
    const timer = setTimeout(() => {
      if (this.now() - due > ASLEEP_MS) {
        this.wait(casting, ms);
        return;
      }
      this.late(casting);
    }, ms);
    this.cancel = () => clearTimeout(timer);
  }
}
