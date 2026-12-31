import { KromaApiError, KromaSchemaError } from '@kromatv/client';
import type { PreparedDownload } from '@kromatv/client/media';
import { messageOf } from '#mobile/lib/message-of';
import {
  CANCELLED,
  type TransferHandle,
  type TransferHooks,
  TransferInterrupted,
} from './transfer-hooks';

const POLL_MS = 3000;
const SOON_MS = 500;
const TIMES_SOON = 40;

class Parked {
  private cancelled = false;
  private paused = false;
  private wake: (() => void) | null = null;
  private asked = 0;

  readonly handle: TransferHandle = {
    cancel: () => {
      this.cancelled = true;
      this.wake?.();
    },
    pause: () => {
      this.paused = true;
    },
    resume: () => {
      this.paused = false;
      this.wake?.();
    },
  };

  throwIfCancelled(): void {
    if (this.cancelled) {
      throw new Error(CANCELLED);
    }
  }

  async wait(): Promise<void> {
    await this.sleep(this.asked < TIMES_SOON ? SOON_MS : POLL_MS);
    this.asked += 1;
    if (this.paused && !this.cancelled) {
      await this.sleep();
    }
    this.throwIfCancelled();
  }

  private sleep(ms?: number): Promise<void> {
    return new Promise((resolve) => {
      this.wake = resolve;
      if (ms !== undefined) {
        setTimeout(resolve, ms);
      }
    });
  }
}

function predatesPreparing(err: unknown): boolean {
  return (
    err instanceof KromaSchemaError ||
    (err instanceof KromaApiError && (err.status === 404 || err.status === 405))
  );
}

function refused(err: unknown): boolean {
  return err instanceof KromaApiError && err.status < 500;
}

async function standing(ask: () => Promise<PreparedDownload>): Promise<PreparedDownload> {
  try {
    return await ask();
  } catch (err) {
    if (predatesPreparing(err)) {
      return { status: 'stream' };
    }
    const message = messageOf(err);
    throw refused(err) ? new Error(message) : new TransferInterrupted(message);
  }
}

/** The server's last word on a download it is not still making, or that it sends
 * as it makes it (`follow`). */
export type SettledDownload = Extract<PreparedDownload, { status: 'ready' | 'stream' }> & {
  follow?: true;
};

/** The server does not make the smaller version of a title a transfer was for. */
export class SmallerUnavailable extends Error {}

function settled(answer: Exclude<PreparedDownload, { status: 'preparing' }>): SettledDownload {
  if (answer.status === 'waiting' || answer.status === 'refused') {
    throw new SmallerUnavailable(`the smaller download is ${answer.status}`);
  }
  return answer;
}

async function poll(
  ask: () => Promise<PreparedDownload>,
  hooks: TransferHooks,
  parked: Parked,
): Promise<SettledDownload> {
  const answer = await standing(ask);
  parked.throwIfCancelled();
  if (answer.status !== 'preparing') {
    return settled(answer);
  }
  if (answer.follow) {
    const { audio, picture, weighs } = answer;
    return { status: 'stream', follow: true, audio, picture, weighs };
  }
  hooks.onPreparing?.(answer.progress);
  await parked.wait();
  return poll(ask, hooks, parked);
}

/** Has the server make the download ahead, asking until it is made: twice a
 * second at first, for a file that is sent as it is written to begin at once, then
 * every few seconds. Resolves `ready` with the file's exact size, or `stream` when the
 * server streams it instead (too large, failed, or a server older than this)
 * or can already send the file as it is written, either with the audio tracks
 * it keeps. A cancel rejects with
 * {@link CANCELLED}, a pause holds the asking, a network failure is a
 * {@link TransferInterrupted} the queue retries, and a smaller download the
 * server does not make, or no longer has, is a {@link SmallerUnavailable}. */
export async function preparedDownload(
  ask: () => Promise<PreparedDownload>,
  hooks: TransferHooks,
): Promise<SettledDownload> {
  const parked = new Parked();
  if (!hooks.onTask(parked.handle)) {
    throw new Error(CANCELLED);
  }
  return poll(ask, hooks, parked);
}
