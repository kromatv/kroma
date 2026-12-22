/** Leaves one line in a Worker's logs: what failed, under `event`, and how. */
export function logFailure(event: string, failure: unknown): void {
  console.error(JSON.stringify({ event, message: String(failure) }));
}
