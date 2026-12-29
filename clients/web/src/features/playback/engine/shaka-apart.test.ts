// @vitest-environment jsdom

import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { askApart } from '#web/features/playback/engine/shaka-apart';
import { openApart } from '#web/shared/lib/connection/apart';

const HOME = 'https://home.test';
const ELSEWHERE = 'https://elsewhere.test';
const PART = '/api/items/w1/hls/copy/0/0/seg_00000.m4s';
const NEXT = '/api/items/w1/hls/copy/0/0/seg_00001.m4s';
const LIST = '/api/items/w1/hls/copy/0/0/parts.m3u8';
const MANIFEST = 0;
const SEGMENT = 1;
const HEALTHY = {
  status: 'ok',
  version: '1.0.0',
  ffprobe: true,
  libraries: 1,
  items: 1,
  shows: 0,
};

const AS_IT_IS = {
  commonAccessTokenHeaderName: '',
  forceHTTP: false,
  forceHTTPS: false,
  minBytesForProgressEvents: 0,
};

const asked = vi.fn<typeof fetch>();
const progressed = vi.fn();

const answered = (body: BodyInit | null, init?: ResponseInit) =>
  Object.defineProperties(new Response(body, init), { url: { value: `${HOME}/final` } });

const waysAsked = () =>
  asked.mock.calls.map(([, init]) => (init?.credentials === 'omit' ? 'apart' : 'usual'));

const whatWasAsked = () => asked.mock.calls.map(([uri]) => uri);

const loadShaka = async () =>
  (await import('shaka-player/dist/shaka-player.hls-es2021.js')).default;

beforeAll(async () => {
  vi.stubGlobal('fetch', (...request: Parameters<typeof fetch>) => asked(...request));
  asked.mockResolvedValueOnce(Response.json(HEALTHY));
  await openApart(HOME);
  askApart(await loadShaka());
});

beforeEach(() => {
  vi.stubGlobal('fetch', (...request: Parameters<typeof fetch>) => asked(...request));
  asked.mockReset().mockImplementation(async () => answered('film'));
  progressed.mockReset();
});

async function piece(
  uri: string,
  {
    type = SEGMENT,
    ...change
  }: { type?: number; method?: string; headers?: Record<string, string> } = {},
) {
  const { net } = await loadShaka();
  const engine = new net.NetworkingEngine(progressed);
  engine.configure(AS_IT_IS);
  const once = { ...net.NetworkingEngine.defaultRetryParameters(), maxAttempts: 1 };
  const request = net.NetworkingEngine.makeRequest([uri], once);
  return engine.request(type, Object.assign(request, change));
}

const downloaded = async (...what: Parameters<typeof piece>) => (await piece(...what)).promise;

it('asks for a piece of the film apart, and hands it to Shaka', async () => {
  const answer = await downloaded(HOME + PART);

  expect(new TextDecoder().decode(answer.data)).toBe('film');
  expect(answer).toMatchObject({ uri: `${HOME}/final`, originalUri: HOME + PART, status: 200 });
  expect(answer.headers).toMatchObject({ 'content-type': 'text/plain;charset=UTF-8' });
  expect(asked.mock.calls).toMatchObject([[HOME + PART, { credentials: 'omit' }]]);
});

it('tells Shaka how fast the film comes, while it comes', async () => {
  vi.useFakeTimers({ toFake: ['performance'] });
  let left = 5;
  const film = new ReadableStream<Uint8Array>({
    pull: (body) => {
      vi.advanceTimersByTime(80);
      left -= 1;
      return left < 0 ? body.close() : body.enqueue(new Uint8Array(10));
    },
  });
  asked.mockResolvedValueOnce(answered(film));

  await downloaded(HOME + PART);

  const told = progressed.mock.calls.map(([ms, bytes]) => ({ ms, bytes }));
  expect(told[0]?.ms).toBeGreaterThan(100);
  expect(told.length).toBeGreaterThan(1);
  expect(told.reduce((sum, { bytes }) => sum + bytes, 0)).toBe(50);
});

it.each([
  ['the server refuses it', async () => answered(null, { status: 503 })],
  ['the connection breaks', () => Promise.reject(new TypeError('Failed to fetch'))],
])('leaves it to Shaka when %s', async (_why, answer) => {
  asked.mockImplementationOnce(answer);

  const film = await downloaded(HOME + PART);

  expect(film.status).toBe(200);
  expect(waysAsked()).toEqual(['apart', 'usual']);
});

it('asks for nothing more once Shaka has given the piece up', async () => {
  const signals: (AbortSignal | null | undefined)[] = [];
  asked.mockImplementation((_uri, init) => {
    signals.push(init?.signal);
    return new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
    });
  });
  const operation = await piece(HOME + PART);
  await vi.waitFor(() => expect(asked).toHaveBeenCalledOnce());

  await operation.abort();

  await expect(operation.promise).rejects.toMatchObject({ code: 7001 });
  expect(signals.map((signal) => signal?.aborted)).toEqual([true]);
});

it('asks for a piece the list names ahead, and tells Shaka of it once it asks', async () => {
  const names = '#EXTM3U\n#EXTINF:4,\nseg_00000.m4s\n\n#EXTINF:4,\nseg_00001.m4s\n';
  asked.mockResolvedValueOnce(answered(names));
  await downloaded(HOME + LIST, { type: MANIFEST });
  await downloaded(HOME + PART);
  await vi.waitFor(() => expect(asked).toHaveBeenCalledTimes(3));
  const ahead = whatWasAsked();
  progressed.mockReset();

  const next = await downloaded(HOME + NEXT);

  expect(ahead).toEqual([HOME + LIST, HOME + PART, HOME + NEXT]);
  expect(asked).toHaveBeenCalledTimes(3);
  expect(next).toMatchObject({ originalUri: HOME + NEXT, status: 200 });
  expect(progressed.mock.calls.map(([, bytes]) => bytes)).toContain('film'.length);
});

it('leaves a list that does not come to Shaka, and asks for no piece of it', async () => {
  asked.mockRejectedValueOnce(new TypeError('Failed to fetch'));

  const list = downloaded(HOME + LIST, { type: MANIFEST });

  await expect(list).rejects.toMatchObject({ code: 1002 });
  expect(whatWasAsked()).toEqual([HOME + LIST]);
});

it.each([
  ['a server not known to answer apart', ELSEWHERE + PART, {}],
  ['anything but a download', HOME + PART, { method: 'HEAD' }],
  ['a part of a file', HOME + PART, { headers: { Range: 'bytes=0-3' } }],
  ['a playlist', HOME + PART, { type: MANIFEST }],
])('leaves %s to Shaka', async (_what, uri, change) => {
  await downloaded(uri, change);

  expect(waysAsked()).toEqual(['usual']);
});
