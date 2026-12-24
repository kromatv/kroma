import type { StoryboardManifest } from '@kromatv/client/media';

type Answer = StoryboardManifest | 'pending' | null;

interface PollOptions {
  load: () => Promise<Answer>;
  /** Hears the sheet once; nothing is asked for afterwards. */
  onSheet: (manifest: StoryboardManifest) => void;
  /** How long to wait after the nth answer in a row that the sheet is still
   *  being built, or null to stop asking. */
  waitAfter: (pending: number) => number | null;
}

const FAST_MS = 1500;
const SLOW_MS = 15_000;
const FAST_TRIES = 40;
const MAX_TRIES = FAST_TRIES + 240;

/** Every 1.5 s for a minute, then every 15 s for an hour. */
export function lazySheetWait(pending: number): number | null {
  if (pending > MAX_TRIES) {
    return null;
  }
  return pending <= FAST_TRIES ? FAST_MS : SLOW_MS;
}

/** Asks for a sheet the server may still be building, until it has it. A title
 *  without one and a failed request both end the asking. */
export class StoryboardPoll {
  private readonly options: PollOptions;
  private over = false;
  private pending = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(options: PollOptions) {
    this.options = options;
  }

  /** Asks now, and counts the waits from the first one again. */
  readonly start = (): void => {
    if (!this.over) {
      clearTimeout(this.timer);
      this.pending = 0;
      this.ask();
    }
  };

  readonly stop = (): void => {
    this.over = true;
    clearTimeout(this.timer);
  };

  private readonly ask = (): void => {
    this.options
      .load()
      .then((answer) => this.hear(answer))
      .catch(() => undefined);
  };

  private hear(answer: Answer): void {
    if (this.over || !answer) {
      return;
    }
    if (answer === 'pending') {
      this.wait();
      return;
    }
    this.over = true;
    this.options.onSheet(answer);
  }

  private wait(): void {
    this.pending += 1;
    const delay = this.options.waitAfter(this.pending);
    if (delay !== null) {
      this.timer = setTimeout(this.ask, delay);
    }
  }
}
