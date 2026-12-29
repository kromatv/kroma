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

class Parked {
  private cancelled = false;
  private paused = false;
  private wake: (() => void) | null = null;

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

  async wait(ms: number): Promise<void> {
    await this.sleep(ms);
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

/** The server's last word on a download it is not still making. */
export type SettledDownload = Extract<PreparedDownload, { status: 'ready' | 'stream' }>;

function settled(answer: Exclude<PreparedDownload, { status: 'preparing' }>): SettledDownload {
  if (answer.status === 'waiting' || answer.status === 'refused') {
    throw new Error(`the smaller download is ${answer.status}`);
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
    return { status: 'stream', audio, picture, weighs };
  }
  hooks.onPreparing?.(answer.progress);
  await parked.wait(POLL_MS);
  return poll(ask, hooks, parked);
}

/** Has the server make the download ahead, asking every few seconds until it
 * is made. Resolves `ready` with the file's exact size, or `stream` when the
 * server streams it instead (too large, failed, or a server older than this)
 * or can already send the file as it is written, either with the audio tracks
 * it keeps. A cancel rejects with
 * {@link CANCELLED}, a pause holds the asking, a network failure is a
 * {@link TransferInterrupted} the queue retries, and a smaller download whose
 * picture the server no longer has fails. */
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
