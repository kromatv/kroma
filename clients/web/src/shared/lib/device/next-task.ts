/** Settles in a task of its own, so that what was asked for meanwhile, a press
 * or a frame, goes first. */
export function nextTask(): Promise<void> {
  return new Promise((done) => setTimeout(done));
}
