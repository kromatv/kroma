// @vitest-environment jsdom

import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { askApart } from '#web/features/playback/engine/shaka-apart';
import { openApart } from '#web/shared/lib/connection/apart';

const HOME = 'https://home.test';
const ELSEWHERE = 'https://elsewhere.test';
const PART = '/api/items/w1/hls/copy/0/0/seg_00000.m4s';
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

const loadShaka = async () => (await import('shaka-player/dist/shaka-player.compiled.js')).default;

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
  change: { method?: string; headers?: Record<string, string> } = {},
) {
  const { net } = await loadShaka();
  const engine = new net.NetworkingEngine(progressed);
  engine.configure(AS_IT_IS);
  const once = { ...net.NetworkingEngine.defaultRetryParameters(), maxAttempts: 1 };
  const request = net.NetworkingEngine.makeRequest([uri], once);
  return engine.request(SEGMENT, Object.assign(request, change));
}

const downloaded = async (...what: Parameters<typeof piece>) => (await piece(...what)).promise;

it('asks for a piece of the film apart, and hands it to Shaka', async () => {
  const range = { Range: 'bytes=0-3' };

  const answer = await downloaded(HOME + PART, { headers: range });

  expect(new TextDecoder().decode(answer.data)).toBe('film');
  expect(answer).toMatchObject({ uri: `${HOME}/final`, originalUri: HOME + PART, status: 200 });
  expect(answer.headers).toMatchObject({ 'content-type': 'text/plain;charset=UTF-8' });
  expect(asked.mock.calls).toMatchObject([[HOME + PART, { headers: range, credentials: 'omit' }]]);
});

it('tells Shaka how fast the film comes, while it comes', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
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

it.each([
  ['a server not known to answer apart', ELSEWHERE + PART, 'GET'],
  ['anything but a download', HOME + PART, 'HEAD'],
])('leaves %s to Shaka', async (_what, uri, method) => {
  await downloaded(uri, { method });

  expect(waysAsked()).toEqual(['usual']);
});
