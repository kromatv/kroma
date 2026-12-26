import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import type { Playhead } from './casting';
import { SleepWatch } from './sleep-watch';

const EVERY_MS = 10_000;

/** Where a title being cast stands, read when a beat is due. */
export interface ResumeReading {
  item: MediaItem;
  positionMs: number;
  playing: boolean;
}

/** What a saver is built on. `playhead` is the last the sender knew of the TV,
 *  `onRest` hears that a title paused or left the TV, once its position is
 *  with the server. */
export interface ResumeSaverOptions {
  client: KromaClient;
  now: () => number;
  playhead: () => Playhead | null;
  onRest: () => void;
}

/** Saves the resume point of a title on a Google Cast TV: on every beat while
 *  it plays, and whenever it comes to rest. A server that follows the TV by the
 *  film it sends knows better than a sender that slept, so one that lost the
 *  title saves nothing until it hears the TV again. */
export class ResumeSaver {
  private readonly options: ResumeSaverOptions;
  private readonly sleep: SleepWatch;
  private beat: ReturnType<typeof setInterval> | undefined;

  constructor(options: ResumeSaverOptions) {
    this.options = options;
    this.sleep = new SleepWatch(options.now);
  }

  /** Beats on what `read` answers, until `stop`. */
  start(read: () => ResumeReading | null): void {
    this.stop();
    this.beat = setInterval(() => {
      const reading = read();
      this.look();
      if (reading?.playing) {
        void this.save(reading.item, reading.positionMs);
      }
    }, EVERY_MS);
  }

  stop(): void {
    clearInterval(this.beat);
  }

  /** Saves where `item` paused or stopped, then says it is at rest. */
  rest(item: MediaItem, positionMs: number): void {
    void this.save(item, positionMs).then(this.options.onRest);
  }

  /** Notes that the sender is awake, before it takes in what the TV says. */
  look(): void {
    this.sleep.look(this.options.playhead());
  }

  hear(playhead: Playhead): void {
    this.sleep.hear(playhead);
  }

  /** The TV took an order or a new title, so where it is is known again. */
  answered(): void {
    this.sleep.answered();
  }

  private async save(item: MediaItem, positionMs: number): Promise<void> {
    if (this.sleep.isLost) {
      return;
    }
    await this.options.client.playback
      .save(item.id, Math.max(0, positionMs), item.durationMs ?? null)
      .catch(() => undefined);
  }
}
