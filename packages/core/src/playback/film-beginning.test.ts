import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type FilmBeginning, readBeginning } from './film-beginning';

const PLAYLIST = '/api/items/i1/hls/aac/0/0/parts.m3u8?t=tok';
const FOLDER = 'https://home.test/api/items/i1/hls/aac/0/0';
const TEXT = '#EXTM3U';

const encoder = new TextEncoder();

interface Part {
  name: string;
  seconds: number;
  text: string;
}

const part = (at: number, seconds = 0.5): Part => ({
  name: `seg_00000.${at}of8.m4s`,
  seconds,
  text: `part ${at}`,
});

function packed(contents: string): Uint8Array<ArrayBuffer> {
  const listed = encoder.encode(contents);
  const bytes = new Uint8Array(4 + listed.length);
  new DataView(bytes.buffer).setUint32(0, listed.length);
  bytes.set(listed, 4);
  return bytes;
}

const listing = (files: readonly Part[]) =>
  packed(
    JSON.stringify({
      files: files.map(({ name, seconds, text }) => ({ name, seconds, size: text.length })),
    }),
  );

function answered(body: BodyInit | null): Response {
  const response = new Response(body);
  Object.defineProperty(response, 'url', {
    value: 'https://home.test/api/items/i1/hls/copy/0/0/parts/first?t=tok',
  });
  return response;
}

async function arriving(film: readonly Part[]) {
  let line: ReadableStreamDefaultController<Uint8Array> | undefined;
  const body = new ReadableStream<Uint8Array>({
    start: (controller) => {
      line = controller;
    },
  });
  line?.enqueue(listing([{ name: PLAYLIST, seconds: 0, text: TEXT }, ...film]));
  line?.enqueue(encoder.encode(TEXT));
  const beginning = await readBeginning(answered(body));
  return {
    beginning,
    send: async (text: string, afterMs = 0) => {
      await vi.advanceTimersByTimeAsync(afterMs);
      line?.enqueue(encoder.encode(text));
      await vi.advanceTimersByTimeAsync(0);
    },
    cut: () => line?.close(),
  };
}

const isSettled = (promise: Promise<void>): Promise<boolean> =>
  Promise.race([promise.then(() => true), Promise.resolve().then(() => false)]);

const hasStarted = ({ startable }: FilmBeginning) => isSettled(startable);

const isNearlyIn = ({ last }: FilmBeginning) => isSettled(last.nearlyIn);

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(3_600_000);
});
afterEach(() => vi.useRealTimers());

it('reads the playlist and where it is asked for from then on', async () => {
  const { beginning } = await arriving([part(0)]);

  expect(beginning).toMatchObject({
    from: 'https://home.test/api/items/i1/hls/aac/0/0/parts.m3u8?t=tok',
    text: TEXT,
  });
});

it('hands over each file under the address the playlist gives it, once', async () => {
  const { beginning, send } = await arriving([part(0), part(1)]);
  await send('part 0part 1');

  const second = await beginning.take(`${FOLDER}/seg_00000.1of8.m4s?t=tok`);

  expect(await second?.text()).toBe('part 1');
  expect(await beginning.take(`${FOLDER}/seg_00000.1of8.m4s?t=tok`)).toBeNull();
  expect(await beginning.take(`${FOLDER}/seg_00001.m4s?t=tok`)).toBeNull();
});

it('hands a file over as soon as the last of it is in', async () => {
  const { beginning, send } = await arriving([part(0), part(1)]);
  const got = vi.fn();
  void beginning.take(`${FOLDER}/seg_00000.0of8.m4s`).then(async (file) => got(await file?.text()));

  await send('part');
  expect(got).not.toHaveBeenCalled();
  await send(' 0pa');

  expect(got).toHaveBeenCalledWith('part 0');
});

it('has nothing to hand over once the answer was cut short', async () => {
  const { beginning, cut } = await arriving([part(0)]);

  cut();

  await expect(beginning.startable).rejects.toThrow('cut short');
  expect(await beginning.take(`${FOLDER}/seg_00000.0of8.m4s`)).toBeNull();
});

it('starts a film that comes as fast as it plays with half a cushion', async () => {
  const { beginning, send } = await arriving([0, 1, 2, 3, 4].map((at) => part(at)));
  await send('part 0', 500);
  await send('part 1', 500);
  await send('part 2', 500);
  expect(await hasStarted(beginning)).toBe(false);

  await send('part 3', 500);

  expect(await hasStarted(beginning)).toBe(true);
});

it('starts a film that comes much faster than it plays almost at once', async () => {
  const { beginning, send } = await arriving([part(0), part(1), part(2)]);
  await send('part 0', 100);
  expect(await hasStarted(beginning)).toBe(false);

  await send('part 1', 100);

  expect(await hasStarted(beginning)).toBe(true);
});

it('waits for some film, however fast what comes before it arrives', async () => {
  const { beginning, send } = await arriving([part(0, 0), part(1), part(2)]);

  await send('part 0');

  expect(await hasStarted(beginning)).toBe(false);
});

it('starts a film whose beginning is all in, however slowly it came', async () => {
  const { beginning, send } = await arriving([part(0), part(1)]);

  await send('part 0', 60_000);
  expect(await hasStarted(beginning)).toBe(false);
  await send('part 1', 60_000);

  expect(await hasStarted(beginning)).toBe(true);
});

it('says when what is missing of it comes within a journey', async () => {
  const { beginning, send } = await arriving([part(0), part(1), part(2), part(3)]);
  await send('part 0', 200);
  await send('part 1', 200);
  const before = await isNearlyIn(beginning);

  await send('part 2', 200);

  expect([before, await isNearlyIn(beginning)]).toEqual([false, true]);
  expect(beginning.last.uri).toBe(`${FOLDER}/seg_00000.3of8.m4s`);
});

it('never says so where the answer was cut short', async () => {
  const { beginning, cut } = await arriving([part(0)]);

  cut();

  await expect(beginning.last.nearlyIn).rejects.toThrow('cut short');
});

it('reads a list as long as any film has', async () => {
  const list = JSON.stringify({ files: [{ name: PLAYLIST, seconds: 0, size: 0 }] });

  const beginning = await readBeginning(answered(packed(list.padEnd(256 * 1024))));

  expect(beginning.text).toBe('');
});

it.each([
  ['nothing at all', null],
  ['a list that is no list', packed('{"files":[]}')],
  [
    'a list longer than any film has',
    packed(
      JSON.stringify({ files: [{ name: PLAYLIST, seconds: 0, size: 0 }] }).padEnd(256 * 1024 + 1),
    ),
  ],
])('takes no film out of %s', async (_name, body) => {
  await expect(readBeginning(answered(body))).rejects.toThrow();
});
