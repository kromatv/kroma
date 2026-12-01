/** Records a failure where the worker's logs keep it; `what` says what did not
 *  happen, and nothing of it reaches a caller. */
export function report(what: string, ...detail: unknown[]): void {
  console.error(what, ...detail);
}
