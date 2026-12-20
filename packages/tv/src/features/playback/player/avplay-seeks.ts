import type { AvplayApi } from '#tv/shared/playback/engine';

const ANSWER_MS = 8000;
const NEAR_SEC = 2;
const JUMP_SEC = 3;
const REPORTS = 3;

/** What the engine does with a seek's outcome. Seconds are on AVPlay's own
 * clock: the file's for a direct source, the anchor's for a master. */
export interface SeekOutcome {
  /** AVPlay says the seek is done. */
  landed: () => void;
  /** AVPlay refused the seek, never answered it, or answered and went on
   * playing where it was: the source has to be reopened at `sec`. */
  missed: (sec: number) => void;
}

interface Watch {
  target: number;
  last: number;
  left: number;
}

/**
 * The viewer's seeks, handed to AVPlay one at a time: Samsung allows no other
 * call while a seek is in flight, so a seek asked for meanwhile waits and only
 * the newest one is kept. A seek AVPlay says it took is then checked against
 * its clock, because over HTTP it reports success "even when the specified
 * timestamp is invalid", and it reads the server's master as a live playlist,
 * where a seek only lands inside the DVR range.
 */
export class AvplaySeeks {
  private generation = 0;
  private inFlight = false;
  private queued: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private watch: Watch | null = null;
  private last = 0;

  constructor(
    private readonly api: Pick<AvplayApi, 'seekTo'>,
    private readonly outcome: SeekOutcome,
  ) {}

  /** Seek to `sec` now, or once the seek in flight has been answered. */
  seek(sec: number): void {
    this.watch = null;
    if (this.inFlight) {
      this.queued = sec;
      return;
    }
    this.issue(sec);
  }

  /** Takes AVPlay's latest time report, in seconds, and answers whether the
   * engine's clock may follow it: not before AVPlay has answered a seek, nor
   * while a seek it took is still being checked, since until then the report
   * can be from where the film was. */
  reported(sec: number): boolean {
    this.last = sec;
    if (this.inFlight) {
      return false;
    }
    const watch = this.watch;
    if (watch === null) {
      return true;
    }
    if (Math.abs(sec - watch.target) <= NEAR_SEC || Math.abs(sec - watch.last) >= JUMP_SEC) {
      this.watch = null;
      return true;
    }
    watch.last = sec;
    watch.left -= 1;
    if (watch.left <= 0) {
      this.watch = null;
      this.outcome.missed(watch.target);
    }
    return false;
  }

  /** Forget every seek, answered or not: the source was reopened or let go. */
  reset(): void {
    this.generation += 1;
    this.settle();
    this.queued = null;
    this.watch = null;
  }

  private issue(sec: number): void {
    this.generation += 1;
    const generation = this.generation;
    this.inFlight = true;
    this.timer = setTimeout(() => this.refused(generation, sec), ANSWER_MS);
    try {
      this.api.seekTo(
        Math.max(0, Math.round(sec * 1000)),
        () => this.took(generation, sec),
        () => this.refused(generation, sec),
      );
    } catch {
      this.refused(generation, sec);
    }
  }

  private took(generation: number, sec: number): void {
    if (generation !== this.generation) {
      return;
    }
    this.settle();
    this.outcome.landed();
    if (!this.next()) {
      this.watch = { target: sec, last: this.last, left: REPORTS };
    }
  }

  private refused(generation: number, sec: number): void {
    if (generation !== this.generation) {
      return;
    }
    this.settle();
    if (!this.next()) {
      this.outcome.missed(sec);
    }
  }

  private next(): boolean {
    const queued = this.queued;
    if (queued === null) {
      return false;
    }
    this.queued = null;
    this.issue(queued);
    return true;
  }

  private settle(): void {
    this.inFlight = false;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
