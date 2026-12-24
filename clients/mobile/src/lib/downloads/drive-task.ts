import type { DownloadTask } from '@kesha-antonov/react-native-background-downloader';
import { transferFailure } from './transfer-failure';
import {
  CANCELLED,
  type TransferHandle,
  type TransferHooks,
  TransferInterrupted,
} from './transfer-hooks';

type Listen<Event extends 'begin' | 'progress' | 'done' | 'error'> = (
  handler: Parameters<DownloadTask[Event]>[0],
) => unknown;

/** The platform's task, as much of it as a transfer drives. */
export interface DrivenTask extends Pick<
  DownloadTask,
  'id' | 'state' | 'start' | 'stop' | 'pause' | 'resume'
> {
  begin: Listen<'begin'>;
  progress: Listen<'progress'>;
  done: Listen<'done'>;
  error: Listen<'error'>;
}

export interface Drive {
  estimatedTotal: number | null;
  hooks: TransferHooks;
  /** Whether the task is new, so this starts it, or one the platform kept. */
  fresh: boolean;
}

interface Trip extends Drive {
  task: DrivenTask;
  watchdog: Watchdog;
  resolve: () => void;
  reject: (error: Error) => void;
}

// A streamed remux is a live ffmpeg stream that can never resume mid-byte; iOS
// quietly parks the task instead of failing it, which looks like a frozen download
// without this watchdog. A resume that moves no bytes within this window is
// declared dead and the title restarts.
const RESUME_STALL_MS = 20_000;

class Watchdog {
  private timer: ReturnType<typeof setTimeout> | undefined;

  watch(onStall: () => void): void {
    this.rest();
    this.timer = setTimeout(onStall, RESUME_STALL_MS);
  }

  rest(): void {
    clearTimeout(this.timer);
  }
}

function stop({ task, watchdog, reject }: Trip, error: Error): void {
  watchdog.rest();
  void task.stop().catch(() => undefined);
  reject(error);
}

function contentType(headers: Record<string, string | null>): string | null {
  const found = Object.entries(headers).find(([name]) => name.toLowerCase() === 'content-type');
  return found ? found[1] : null;
}

function shareOf(downloaded: number, total: number | null): number {
  return total && total > 0 ? Math.min(0.99, downloaded / total) : -1;
}

function follow(trip: Trip): void {
  const { task, watchdog, hooks, estimatedTotal } = trip;
  task.begin(({ headers }) => {
    // A server without /download answers with the SPA HTML shell (200 text/html);
    // reject anything that isn't media bytes.
    const type = contentType(headers);
    if (type && !/video\/|octet-stream|matroska/i.test(type)) {
      stop(trip, new Error(`not a media response: ${type}`));
    }
  });
  task.progress(({ bytesDownloaded, bytesTotal }) => {
    watchdog.rest();
    hooks.onProgress(shareOf(bytesDownloaded, bytesTotal > 0 ? bytesTotal : estimatedTotal));
  });
  task.done(() => {
    watchdog.rest();
    hooks.onEnded?.(task.id);
    trip.resolve();
  });
  task.error(({ error, errorCode }) => {
    watchdog.rest();
    trip.reject(transferFailure(error, errorCode));
  });
}

function gripOn(trip: Trip): TransferHandle {
  const { task, watchdog } = trip;
  return {
    cancel: () => stop(trip, new Error(CANCELLED)),
    // A user pause emits no event (native swallows the -999); the promise
    // stays pending until resume or cancel.
    pause: () => {
      watchdog.rest();
      void task.pause().catch(() => undefined);
    },
    resume: () => {
      void task
        .resume()
        .catch((error: unknown) => trip.reject(new TransferInterrupted(String(error))));
      watchdog.watch(() => stop(trip, new TransferInterrupted('resume moved no bytes')));
    },
  };
}

// A task taken back may have ended before its handlers were wired, with its
// events gone: its state says so. A paused one stays parked for the viewer.
function setOff({ task, fresh, resolve, reject }: Trip): void {
  if (task.state === 'DONE') {
    resolve();
  } else if (task.state === 'FAILED' || task.state === 'STOPPED') {
    reject(new TransferInterrupted('transfer died while unattended'));
  } else if (fresh) {
    task.start();
  }
}

/** Follows `task` to its end. Rejects with {@link TransferInterrupted} when the
 * network, not the file, is at fault. */
export function driveTask(task: DrivenTask, drive: Drive): Promise<void> {
  return new Promise((resolve, reject) => {
    const trip: Trip = { ...drive, task, watchdog: new Watchdog(), resolve, reject };
    follow(trip);
    if (drive.hooks.onTask(gripOn(trip))) {
      setOff(trip);
    } else {
      stop(trip, new Error(CANCELLED));
    }
  });
}
