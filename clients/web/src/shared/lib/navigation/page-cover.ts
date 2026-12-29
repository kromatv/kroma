/** What holds the next page back while something moves over the one that is left. */
export interface PageCover {
  /** Holds it for `ms`. */
  hold: (ms: number) => void;
  /** Settles once nothing holds it. */
  free: () => Promise<void>;
}

/** Holds nothing until it is told to. */
export function createPageCover(): PageCover {
  let held = Promise.resolve();
  return {
    hold: (ms) => {
      held = new Promise((done) => setTimeout(done, ms));
    },
    free: () => held,
  };
}
