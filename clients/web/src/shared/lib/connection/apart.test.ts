import { beforeEach, expect, it, vi } from 'vitest';
import { fetchApart, isApart, openApart } from '#web/shared/lib/connection/apart';

const HEALTHY = {
  status: 'ok',
  version: '1.0.0',
  ffprobe: true,
  libraries: 1,
  items: 1,
  shows: 0,
};
const APART = { credentials: 'omit', redirect: 'manual' };

const asked = vi.fn<typeof fetch>();
const servers = (function* named() {
  for (let n = 1; ; n += 1) {
    yield `https://server-${n}.test`;
  }
})();

const aServer = () => servers.next().value;

const redirected = () =>
  Object.defineProperties(new Response(), { type: { value: 'opaqueredirect' } });

async function anOpenServer() {
  const server = aServer();
  asked.mockResolvedValueOnce(Response.json(HEALTHY));
  await openApart(server);
  asked.mockClear();
  return server;
}

beforeEach(() => {
  asked.mockReset().mockImplementation(async () => new Response('film'));
  vi.stubGlobal('fetch', asked);
});

it('asks the usual way until the server has answered apart', async () => {
  const film = `${aServer()}/api/film`;
  const init = { headers: { Range: 'bytes=0-1' } };

  await fetchApart(film, init);

  expect(isApart(film)).toBe(false);
  expect(asked.mock.calls).toEqual([[film, init]]);
});

it('sends no cookie with a film once the server has answered without one', async () => {
  const server = await anOpenServer();
  const film = `${server}/api/film`;
  const { signal } = new AbortController();

  const answer = await fetchApart(film, { signal });

  expect(await answer.text()).toBe('film');
  expect(asked.mock.calls).toEqual([[film, { signal, ...APART }]]);
});

it('asks for the health of the server without a cookie', async () => {
  const server = aServer();
  asked.mockResolvedValueOnce(Response.json(HEALTHY));

  await openApart(server);

  expect(asked.mock.calls).toEqual([[`${server}/api/health`, APART]]);
});

it('leaves the films of another server alone', async () => {
  const server = await anOpenServer();

  expect(isApart(`${server}/api/film`)).toBe(true);
  expect(isApart(`${server}.elsewhere.test/api/film`)).toBe(false);
});

it.each([
  ['nobody answers', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['a sign-in page answers', async () => new Response('<html>')],
  ['something else answers', async () => Response.json({ status: 'ok' })],
  ['the server refuses', async () => Response.json(HEALTHY, { status: 401 })],
])('keeps to the usual way when %s', async (_why, answer) => {
  const server = aServer();
  asked.mockImplementationOnce(answer);

  await openApart(server);

  expect(isApart(`${server}/api/film`)).toBe(false);
});

it.each([
  ['sent to a sign-in page', redirected],
  ['asked who it is', () => new Response(null, { status: 401 })],
  ['refused', () => new Response(null, { status: 403 })],
])('asks again the usual way, and from then on, when %s', async (_how, answer) => {
  const server = await anOpenServer();
  const film = `${server}/api/film`;
  asked.mockResolvedValueOnce(answer());

  const film1 = await fetchApart(film);

  expect(await film1.text()).toBe('film');
  expect(asked.mock.calls).toEqual([
    [film, APART],
    [film, undefined],
  ]);
  expect(isApart(film)).toBe(false);
});

it('hands over any other answer as it is', async () => {
  const film = `${await anOpenServer()}/api/film`;
  asked.mockResolvedValueOnce(new Response(null, { status: 503 }));

  const answer = await fetchApart(film);

  expect(answer.status).toBe(503);
  expect(asked).toHaveBeenCalledOnce();
  expect(isApart(film)).toBe(true);
});
