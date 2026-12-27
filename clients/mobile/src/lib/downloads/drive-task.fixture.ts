import type { DownloadTask } from '@kesha-antonov/react-native-background-downloader';
import { vi } from 'vitest';
import { driveTask } from './drive-task';
import type { Carried } from './pace/pace-meter';
import { type TransferHandle, TransferInterrupted } from './transfer-hooks';

type Begin = Parameters<DownloadTask['begin']>[0];
type Progress = Parameters<DownloadTask['progress']>[0];
type Done = Parameters<DownloadTask['done']>[0];
type Failure = Parameters<DownloadTask['error']>[0];

const quiet = () => undefined;

interface Handlers {
  begin: Begin;
  progress: Progress;
  done: Done;
  error: Failure;
}

const listenersOf = (on: Handlers) => ({
  begin: (handler: Begin) => {
    on.begin = handler;
  },
  progress: (handler: Progress) => {
    on.progress = handler;
  },
  done: (handler: Done) => {
    on.done = handler;
  },
  error: (handler: Failure) => {
    on.error = handler;
  },
});

function commandsOf(calls: string[]) {
  const command = (name: string) =>
    vi.fn(() => {
      calls.push(name);
      return Promise.resolve();
    });
  return {
    start: () => {
      calls.push('start');
    },
    stop: command('stop'),
    pause: command('pause'),
    resume: command('resume'),
  };
}

/** A task of the platform's downloader, and what the test makes it say. */
export function fakeTask(state: DownloadTask['state'] = 'PENDING') {
  const calls: string[] = [];
  const on: Handlers = { begin: quiet, progress: quiet, done: quiet, error: quiet };
  return {
    task: { id: 'i1', state, ...listenersOf(on), ...commandsOf(calls) },
    calls,
    answers: (headers: Record<string, string | null>) => on.begin({ headers, expectedBytes: 0 }),
    moves: (bytesDownloaded: number, bytesTotal: number) =>
      on.progress({ bytesDownloaded, bytesTotal }),
    ends: (bytes = 1) => on.done({ location: '', bytesDownloaded: bytes, bytesTotal: bytes }),
    dies: (error: string, errorCode: number) => on.error({ error, errorCode }),
  };
}

export type Fake = ReturnType<typeof fakeTask>;

interface Choices {
  estimatedTotal?: number | null;
  fresh?: boolean;
  accepted?: boolean;
}

interface Settled {
  how: string;
  error?: unknown;
}

function outcomeOf(transfer: Promise<unknown>): Settled {
  const settled: Settled = { how: 'running' };
  transfer
    .then(() => {
      settled.how = 'done';
    })
    .catch((error: unknown) => {
      settled.how = error instanceof TransferInterrupted ? 'interrupted' : 'failed';
      settled.error = error;
    });
  return settled;
}

/** Drives the task, and tells how the transfer goes. */
export function drive(
  fake: Fake,
  { estimatedTotal = 1000, fresh = true, accepted = true }: Choices = {},
) {
  const progress: number[] = [];
  const carried: Carried[] = [];
  const ended: string[] = [];
  const handles: TransferHandle[] = [];
  const hooks = {
    onTask: (handle: TransferHandle) => handles.push(handle) > 0 && accepted,
    onProgress: (moved: number) => progress.push(moved),
    onBytes: (bytes: Carried) => carried.push(bytes),
    onEnded: (id: string) => ended.push(id),
  };
  const settled = outcomeOf(driveTask(fake.task, { estimatedTotal, fresh, hooks }));
  const [handle] = handles;
  if (!handle) {
    throw new Error('the task was given to nobody');
  }
  return { progress, carried, ended, settled, handle };
}

export const settle = () => vi.advanceTimersByTimeAsync(0);
