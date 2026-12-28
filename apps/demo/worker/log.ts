/** Writes one line of numbers to the Worker's log, where nothing of a visitor may go. */
export function log(line: Record<string, number>): void {
  console.log(line);
}
