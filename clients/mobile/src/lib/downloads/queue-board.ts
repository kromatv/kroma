import type { MediaItem } from '@kromatv/client/media';
import { type Carried, PaceMeter } from './pace/pace-meter';
import { writePaused, writeWanted } from './store';
import type { TransferHandle } from './transfer-hooks';

/** How React is told what changed on the board. */
export interface QueueDrawing {
  items: (items: Map<string, MediaItem>) => void;
  paused: (ids: string[]) => void;
  progress: (change: (active: Record<string, number>) => Record<string, number>) => void;
  queued: (ids: string[]) => void;
}

/** The queue as its handlers read it, ahead of what React has drawn, with the
 * two lists a next launch needs kept on the disk. */
export class QueueBoard {
  readonly running = new Set<string>();
  readonly handles = new Map<string, TransferHandle>();
  readonly attempts = new Map<string, number>();
  readonly items = new Map<string, MediaItem>();
  readonly pace = new PaceMeter();
  queue: string[] = [];

  private readonly cancelled = new Set<string>();
  private readonly leaving = new Set<string>();
  private readonly paused = new Set<string>();
  private readonly draw: QueueDrawing;

  constructor(draw: QueueDrawing) {
    this.draw = draw;
  }

  /** Whether a title waits or runs. One being cancelled does not, though it
   * keeps its slot until its transfer has ended. */
  holds(id: string): boolean {
    return this.queue.includes(id) || (this.running.has(id) && !this.leaving.has(id));
  }

  leave(id: string): void {
    this.leaving.add(id);
  }

  remember(item: MediaItem): void {
    this.items.set(item.id, item);
    this.draw.items(new Map(this.items));
  }

  forget(id: string): void {
    this.items.delete(id);
    this.attempts.delete(id);
    this.draw.items(new Map(this.items));
  }

  /** How many times in a row a title was interrupted. */
  interruptions(id: string): number {
    return this.attempts.get(id) ?? 0;
  }

  lineUp(queue: string[]): void {
    this.queue = queue;
    this.draw.queued(queue);
  }

  takeNext(): MediaItem | undefined {
    const [next] = this.queue.map((id) => this.items.get(id));
    this.lineUp(this.queue.slice(1));
    return next;
  }

  park(id: string): void {
    this.paused.add(id);
    this.pace.rest();
    this.keepPaused();
  }

  unpark(id: string): void {
    this.paused.delete(id);
    this.keepPaused();
  }

  /** Cancels a running title that has no platform task yet: {@link accept}
   * refuses the task once there is one. */
  cancelEarly(id: string): void {
    this.cancelled.add(id);
  }

  /** Takes the grip on a running title's task, false when it was cancelled
   * before it had one. */
  accept(id: string, handle: TransferHandle): boolean {
    this.handles.set(id, handle);
    return !this.cancelled.delete(id);
  }

  release(id: string): void {
    this.running.delete(id);
    this.leaving.delete(id);
    this.cancelled.delete(id);
    this.handles.delete(id);
    this.pace.rest();
    if (this.running.size + this.queue.length === 0) {
      this.pace.clear();
    }
    this.unpark(id);
  }

  /** Shows how far a running title is. The platform can still report one that has
   * just left its slot, which is not heard. */
  track(id: string, progress: number): void {
    if (this.running.has(id)) {
      this.draw.progress((active) => ({ ...active, [id]: progress }));
    }
  }

  /** Counts what a running title has carried, heard as {@link track} is. */
  carry(id: string, carried: Carried): void {
    if (this.running.has(id)) {
      this.pace.note(id, carried);
    }
  }

  untrack(id: string): void {
    this.draw.progress(({ [id]: _dropped, ...rest }) => rest);
  }

  keepWanted(): void {
    const ids = [...this.running, ...this.queue];
    void writeWanted(ids.flatMap((id) => this.items.get(id) ?? []));
  }

  private keepPaused(): void {
    const ids = [...this.paused];
    this.draw.paused(ids);
    void writePaused(ids);
  }
}
