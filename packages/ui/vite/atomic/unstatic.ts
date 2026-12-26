/** Thrown for a value that cannot be known before the app runs; `reason` says
 *  what stopped it, for the build's report. */
export class Unstatic extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`not static: ${reason}`);
    this.reason = reason;
  }
}

/** What `read` gives, or what `otherwise` makes of the reason it cannot be known
 *  before the app runs. Any other error goes through. */
export function orUnstatic<T, U>(read: () => T, otherwise: (error: Unstatic) => U): T | U {
  try {
    return read();
  } catch (error) {
    if (error instanceof Unstatic) {
      return otherwise(error);
    }
    throw error;
  }
}
