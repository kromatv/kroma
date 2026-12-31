import { KromaApiError } from '@kromatv/client';
import type { PreparedDownload } from '@kromatv/client/media';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { preparedDownload } from './prepared';
import {
  CANCELLED,
  type TransferHandle,
  type TransferHooks,
  TransferInterrupted,
} from './transfer-hooks';

interface Watched {
  hooks: TransferHooks;
  handle: () => TransferHandle;
  progress: (number | null)[];
}

function watched(answer: 'accepted' | 'cancelled' = 'accepted'): Watched {
  let handle: TransferHandle | null = null;
  const progress: (number | null)[] = [];
  return {
    hooks: {
      onTask: (h) => {
        handle = h;
        return answer === 'accepted';
      },
      onProgress: () => undefined,
      onPreparing: (p) => progress.push(p),
    },
    handle: () => {
      if (!handle) {
        throw new Error('no handle yet');
      }
      return handle;
    },
    progress,
  };
}

function answers(...queue: (PreparedDownload | Error)[]) {
  return vi.fn(async () => {
    const next = queue.shift() ?? { status: 'stream' };
    if (next instanceof Error) {
      throw next;
    }
    return next;
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

describe('preparedDownload', () => {
  it('asks until the file is made and resolves with its exact size', async () => {
    const ask = answers(
      { status: 'preparing', progress: null },
      { status: 'preparing', progress: 0.5 },
      { status: 'ready', bytes: 1234 },
    );
    const w = watched();

    const size = preparedDownload(ask, w.hooks);
    await vi.advanceTimersByTimeAsync(6000);

    await expect(size).resolves.toEqual({ status: 'ready', bytes: 1234 });
    expect(w.progress).toEqual([null, 0.5]);
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it('asks twice a second at first, then every few seconds', async () => {
    const ask = vi.fn(async (): Promise<PreparedDownload> => {
      return { status: 'preparing', progress: null };
    });

    void preparedDownload(ask, watched().hooks);
    await vi.advanceTimersByTimeAsync(20_000);
    const soon = ask.mock.calls.length;
    await vi.advanceTimersByTimeAsync(30_000);

    expect(soon).toBe(41);
    expect(ask).toHaveBeenCalledTimes(51);
  });

  it.each<[string, PreparedDownload | Error]>([
    ['the server streams it', { status: 'stream' }],
    ['the server predates preparing', new KromaApiError(404, 'not found')],
  ])('resolves as streamed when %s', async (_, answer) => {
    const w = watched();

    await expect(preparedDownload(answers(answer), w.hooks)).resolves.toEqual({
      status: 'stream',
    });
  });

  it('resolves as streamed once the server sends the file as it is written', async () => {
    const ask = answers(
      { status: 'preparing', progress: null, follow: false },
      { status: 'preparing', progress: 0.1, follow: true, audio: [1] },
      { status: 'ready', bytes: 1234 },
    );
    const w = watched();

    const settled = preparedDownload(ask, w.hooks);
    await vi.advanceTimersByTimeAsync(6000);

    await expect(settled).resolves.toEqual({ status: 'stream', follow: true, audio: [1] });
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('turns a lost connection into an interruption the queue retries', async () => {
    const w = watched();

    const size = preparedDownload(answers(new TypeError('Network request failed')), w.hooks);

    await expect(size).rejects.toBeInstanceOf(TransferInterrupted);
  });

  it('fails outright when the server refuses', async () => {
    const w = watched();

    const size = preparedDownload(answers(new KromaApiError(401, 'unauthorized')), w.hooks);

    await expect(size).rejects.not.toBeInstanceOf(TransferInterrupted);
  });

  it('stops asking and rejects as cancelled when cancelled while the server works', async () => {
    const ask = answers({ status: 'preparing', progress: 0.1 }, { status: 'ready', bytes: 1 });
    const w = watched();

    const size = preparedDownload(ask, w.hooks);
    const settled = expect(size).rejects.toThrow(CANCELLED);
    await vi.advanceTimersByTimeAsync(0);
    w.handle().cancel();
    await vi.advanceTimersByTimeAsync(6000);

    await settled;
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('holds the asking while paused and picks it up on resume', async () => {
    const ask = answers({ status: 'preparing', progress: 0.1 }, { status: 'ready', bytes: 7 });
    const w = watched();

    const size = preparedDownload(ask, w.hooks);
    await vi.advanceTimersByTimeAsync(0);
    w.handle().pause();
    await vi.advanceTimersByTimeAsync(30_000);
    const askedWhilePaused = ask.mock.calls.length;
    w.handle().resume();
    await vi.advanceTimersByTimeAsync(0);

    expect(askedWhilePaused).toBe(1);
    await expect(size).resolves.toEqual({ status: 'ready', bytes: 7 });
  });

  it('never asks when the download was cancelled before it began', async () => {
    const ask = answers({ status: 'ready', bytes: 1 });
    const w = watched('cancelled');

    await expect(preparedDownload(ask, w.hooks)).rejects.toThrow(CANCELLED);
    expect(ask).not.toHaveBeenCalled();
  });

  it.each<PreparedDownload>([{ status: 'waiting', progress: 0.5 }, { status: 'refused' }])(
    'fails a smaller download whose picture the server no longer has',
    async (answer) => {
      const w = watched();

      const made = preparedDownload(answers(answer), w.hooks);

      await expect(made).rejects.toThrow(`the smaller download is ${answer.status}`);
    },
  );
});
