import { beforeEach, expect, it, vi } from 'vitest';
import { PieceApart } from '#web/features/playback/engine/piece-apart';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';

const ADDRESS = 'https://home.test/hls/copy/0/0/seg_00001.m4s?t=1';

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(60_000);
});

const after = (ms: number) => vi.advanceTimersByTimeAsync(ms);

function onItsWay() {
  const { promise, answer } = pendingAnswer<Response>();
  const asked = vi.fn((_uri: string, _init?: RequestInit) => promise);
  vi.stubGlobal('fetch', asked);
  let film: ReadableStreamDefaultController<Uint8Array<ArrayBuffer>> | undefined;
  const body = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start: (controller) => {
      film = controller;
    },
  });
  const nearlyIn = vi.fn();
  const piece = new PieceApart(ADDRESS);
  void piece.nearlyIn.then(nearlyIn);
  return {
    piece,
    nearlyIn,
    signal: () => asked.mock.calls[0]?.[1]?.signal,
    begins: async (ms: number, init: ResponseInit) => {
      await after(ms);
      answer(new Response(body, init));
      await after(0);
    },
    brings: async (ms: number, bytes: number) => {
      await after(ms);
      film?.enqueue(new Uint8Array(bytes));
      await after(0);
    },
    ends: async () => {
      film?.close();
      await after(0);
    },
  };
}

const SIZED = { headers: { 'content-length': '1000' } };

it('is nearly in once what is missing takes no longer than its answer took to begin', async () => {
  const { nearlyIn, begins, brings } = onItsWay();
  await begins(300, SIZED);
  await brings(600, 600);
  const before = nearlyIn.mock.calls.length;

  await brings(100, 100);

  expect([before, nearlyIn.mock.calls.length]).toEqual([0, 1]);
});

it('is nearly in once all of it is, where the server does not say its size', async () => {
  const { nearlyIn, begins, brings, ends } = onItsWay();
  await begins(300, {});
  await brings(300, 900);
  const before = nearlyIn.mock.calls.length;

  await ends();

  expect([before, nearlyIn.mock.calls.length]).toEqual([0, 1]);
});

it('is never nearly in where the server refused it', async () => {
  const { piece, nearlyIn, begins } = onItsWay();

  await begins(300, { status: 503 });

  await expect(piece.answer).rejects.toThrow('503');
  expect(nearlyIn).not.toHaveBeenCalled();
});

it('tells who comes late what is in already, and the rest as it comes', async () => {
  const { piece, begins, brings, ends } = onItsWay();
  const onHeaders = vi.fn();
  const onProgress = vi.fn();
  await begins(300, SIZED);
  await brings(200, 400);

  piece.tell({ onHeaders, onProgress });
  await brings(50, 100);
  await brings(60, 100);
  await brings(10, 400);
  await ends();

  expect(onHeaders.mock.calls).toEqual([[{ 'content-length': '1000' }]]);
  expect(onProgress.mock.calls).toEqual([
    [500, 400, 600],
    [110, 200, 400],
    [10, 400, 0],
  ]);
});

it('tells who listens from the start of the answer once it begins', async () => {
  const { piece, begins } = onItsWay();
  const onHeaders = vi.fn();
  piece.tell({ onHeaders, onProgress: vi.fn() });
  const before = onHeaders.mock.calls.length;

  await begins(300, SIZED);

  expect([before, onHeaders.mock.calls.length]).toEqual([0, 1]);
});

it('ends the download it is given up for', () => {
  const { piece, signal } = onItsWay();
  const before = [piece.isGivenUp, signal()?.aborted];

  piece.giveUp();

  expect([before, piece.isGivenUp, signal()?.aborted]).toEqual([[false, false], true, true]);
});
