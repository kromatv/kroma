/** The bytes of a title that reached the phone, of how many once that is known. */
export interface Carried {
  done: number;
  total: number | null;
}

/** How the downloads move: `rate` in bytes a second, 0 when nothing arrives any
 * more and null until it was measured, and what each title of this run of the
 * queue has carried. */
export interface Pace {
  rate: number | null;
  carried: Readonly<Record<string, Carried>>;
}

interface Sample {
  at: number;
  moved: number;
}

const WINDOW_MS = 10_000;
const SETTLED_MS = 2_000;
const TICK_MS = 1_000;
const TELLING_MS = 5_000;

/** Measures the queue's transfers from the bytes they report. The rate is the
 * one of the last ten seconds, kept from one title to the next, and it is read
 * again every second for as long as someone looks. */
export class PaceMeter {
  private readonly listeners = new Set<() => void>();
  private carried: Pace['carried'] = {};
  private samples: Sample[] = [];
  private moved = 0;
  private kept: number | null = null;
  private began: Sample | null = null;
  private mean: number | null = null;
  private pace: Pace = { rate: null, carried: this.carried };
  private timer: ReturnType<typeof setInterval> | undefined;

  readonly read = (): Pace => this.pace;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    this.timer ??= setInterval(this.refresh, TICK_MS);
    this.refresh();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        clearInterval(this.timer);
        this.timer = undefined;
      }
    };
  };

  /** Notes where the transfer of `id` stands. */
  note(id: string, carried: Carried): void {
    const before = this.carried[id]?.done ?? carried.done;
    this.moved += Math.max(0, carried.done - before);
    this.carried = { ...this.carried, [id]: carried };
    const now = { at: Date.now(), moved: this.moved };
    this.samples.push(now);
    this.began ??= now;
  }

  /** Bytes a second of the last transfer from its first byte to its end, the time
   * the phone was locked included, or null when it was too short to tell. */
  average(): number | null {
    return this.mean;
  }

  /** The transfer ended or was paused: the time until the next bytes is not a
   * slow download. */
  rest(): void {
    this.kept = this.rate();
    this.mean = this.sinceItBegan();
    this.forgetSamples();
  }

  /** The network went: its speed says nothing of the one that comes back. */
  lose(): void {
    this.kept = null;
    this.mean = null;
    this.forgetSamples();
  }

  /** The title left the queue without its file. */
  drop(id: string): void {
    const { [id]: _dropped, ...rest } = this.carried;
    this.carried = rest;
  }

  /** The queue is empty: what its titles carried is no part of the next run. */
  clear(): void {
    this.carried = {};
  }

  private readonly refresh = (): void => {
    const rate = this.rate();
    if (rate === this.pace.rate && this.carried === this.pace.carried) {
      return;
    }
    this.pace = { rate, carried: this.carried };
    for (const listener of this.listeners) {
      listener();
    }
  };

  private forgetSamples(): void {
    this.samples = [];
    this.began = null;
  }

  private sinceItBegan(): number | null {
    const span = this.began ? Date.now() - this.began.at : 0;
    if (!this.began || span < TELLING_MS) {
      return null;
    }
    return ((this.moved - this.began.moved) * 1000) / span;
  }

  private rate(): number | null {
    const now = Date.now();
    this.samples = recent(this.samples, now - WINDOW_MS);
    const [first] = this.samples;
    const span = first ? now - first.at : 0;
    if (!first || span < SETTLED_MS) {
      return this.kept;
    }
    return ((this.moved - first.moved) * 1000) / span;
  }
}

function recent(samples: Sample[], since: number): Sample[] {
  const inside = samples.findIndex(({ at }) => at > since);
  return inside < 0 ? samples.slice(-1) : samples.slice(Math.max(0, inside - 1));
}
