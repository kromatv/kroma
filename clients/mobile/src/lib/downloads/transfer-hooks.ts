import type { Carried } from './pace/pace-meter';

export const CANCELLED = 'cancelled';

/** A network-shaped failure: the connection died, not the content. The caller
 * requeues and retries instead of surfacing an error the user can't act on. */
export class TransferInterrupted extends Error {}

/** The caller's grip on a running transfer. Pause parks it (a platform task
 * keeps native resume data across app restarts); resume picks it back up. */
export interface TransferHandle {
  cancel(): void;
  pause(): void;
  resume(): void;
}

/** What a transfer reports while it runs. `onPreparing` is the server making
 * the file before any byte moves, with its progress from 0 to 1 once known.
 * `onBytes` is what the phone has of the file, each time that grows.
 * `onEnded` is the platform task done, with the id iOS's wake is held under. */
export interface TransferHooks {
  onTask(handle: TransferHandle): boolean;
  onProgress(frac: number): void;
  onBytes?(carried: Carried): void;
  onPreparing?(progress: number | null): void;
  onEnded?(taskId: string): void;
}
