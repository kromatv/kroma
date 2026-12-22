/** Prints one line a Worker's logs keep: what happened, and what is safe to know about it. */
export function log(event: string, details: Record<string, string>): void {
  console.error(JSON.stringify({ event, ...details }));
}
