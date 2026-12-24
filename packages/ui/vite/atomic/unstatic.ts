/** Thrown for a value that cannot be known before the app runs; `reason` says
 *  what stopped it, for the build's report. */
export class Unstatic extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`not static: ${reason}`);
    this.reason = reason;
  }
}
