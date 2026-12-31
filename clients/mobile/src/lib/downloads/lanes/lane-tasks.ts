import type { DownloadTask } from '@kesha-antonov/react-native-background-downloader';
import { type DrivenTask, headerOf } from '../drive-task';

/** The platform's task for one lane. */
export type LaneTask = DrivenTask & Pick<DownloadTask, 'bytesDownloaded'>;

const FIRST_HEARD = ['FAILED', 'STOPPED', 'PENDING', 'PAUSED', 'DOWNLOADING'] as const;
const LANE_OF_TAG = /-\d+\.\d+\.[\da-f]+"?$/;

const CONNECTION_LOST = -1005;

/** What the platform knows the task for one lane of a title by. */
export const laneId = (itemId: string, lane: number) => `${itemId}~${lane}`;

const makingOf = (headers: Record<string, string | null>) =>
  headerOf(headers, 'etag')?.replace(LANE_OF_TAG, '');

/** The tasks that carry the lanes of one download, driven as one. It has ended
 * once each has, and fails with the first that does, which stops the others.
 * `arrived` counts the bytes of the lanes that are on the phone already. */
export class LaneTasks implements DrivenTask {
  readonly id: string;
  readonly bytesTotal = 0;
  private readonly tasks: readonly LaneTask[];
  private readonly arrived: number;
  private readonly makings = new Set<string>();
  private fails: Parameters<DrivenTask['error']>[0] = () => undefined;

  constructor(id: string, tasks: readonly LaneTask[], arrived = 0) {
    this.id = id;
    this.tasks = tasks;
    this.arrived = arrived;
  }

  get state(): DrivenTask['state'] {
    const states = new Set(this.tasks.map(({ state }) => state));
    return FIRST_HEARD.find((state) => states.has(state)) ?? 'DONE';
  }

  get bytesDownloaded(): number {
    return this.tasks.reduce((sum, { bytesDownloaded }) => sum + bytesDownloaded, this.arrived);
  }

  start(): void {
    for (const task of this.tasks) {
      task.start();
    }
  }

  stop(): Promise<void> {
    return this.each('stop', () => true);
  }

  pause(): Promise<void> {
    return this.each('pause', ({ state }) => state === 'DOWNLOADING');
  }

  resume(): Promise<void> {
    return this.each('resume', ({ state }) => state === 'PAUSED');
  }

  begin(handler: Parameters<DrivenTask['begin']>[0]): void {
    for (const task of this.tasks) {
      task.begin((begun) => {
        this.hearMaking(makingOf(begun.headers));
        handler(begun);
      });
    }
  }

  progress(handler: Parameters<DrivenTask['progress']>[0]): void {
    for (const task of this.tasks) {
      task.progress(() =>
        handler({ bytesDownloaded: this.bytesDownloaded, bytesTotal: this.bytesTotal }),
      );
    }
  }

  done(handler: Parameters<DrivenTask['done']>[0]): void {
    for (const task of this.tasks) {
      task.done((ended) => {
        if (this.state === 'DONE') {
          handler({ ...ended, bytesDownloaded: this.bytesDownloaded });
        }
      });
    }
  }

  error(handler: Parameters<DrivenTask['error']>[0]): void {
    this.fails = (failure) => {
      void this.stop().catch(() => undefined);
      handler(failure);
    };
    for (const task of this.tasks) {
      task.error(this.fails);
    }
  }

  private hearMaking(making: string | undefined): void {
    if (making) {
      this.makings.add(making);
    }
    if (this.makings.size > 1) {
      this.fails({ error: 'the lanes are of two files', errorCode: CONNECTION_LOST });
    }
  }

  private async each(
    act: 'stop' | 'pause' | 'resume',
    concerns: (task: LaneTask) => boolean,
  ): Promise<void> {
    await Promise.all(this.tasks.filter(concerns).map((task) => task[act]()));
  }
}
