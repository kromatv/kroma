// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asksOf, keepAsks } from './kept-asks';
import { createPageAsks } from './page-asks';

const USERS = '/admin/users';
const LIST = '/api/admin/users';
const signedIn = { headers: { Authorization: 'Bearer ana' } };

const server = vi.fn<typeof fetch>();
const addressOf = (input: RequestInfo | URL) => (input instanceof Request ? input.url : input);
const pathsAsked = () => server.mock.calls.map(([input]) => new URL(addressOf(input)).pathname);
const at = (path: string) => `${location.origin}${path}`;
const goTo = (page: string) => history.replaceState(null, '', page);
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

async function openedOn(page: string) {
  goTo(page);
  const asks = createPageAsks(server);
  const read = async (path: string, init: RequestInit = signedIn) =>
    (await asks.fetch(at(path), init)).text();
  await read('/api/admin/modules');
  server.mockClear();
  return { asks, read };
}

async function askedAhead() {
  keepAsks(USERS, [LIST]);
  const opened = await openedOn('/movies');
  opened.asks.askFor(USERS);
  return opened;
}

beforeEach(() => {
  vi.useFakeTimers();
  let answers = 0;
  server.mockReset().mockImplementation(async () => {
    answers += 1;
    return new Response(`answer ${answers}`);
  });
});

describe('a page of the console about to open', () => {
  it('has all it asked for last time asked at once, and takes each answer once', async () => {
    keepAsks(USERS, [LIST, '/api/invites']);
    const { asks, read } = await openedOn('/movies');

    asks.askFor(USERS);
    const asked = pathsAsked();
    const first = [await read(LIST), await read('/api/invites')];
    const again = await read(LIST);

    expect(asked).toEqual([LIST, '/api/invites']);
    expect(first).toEqual(['answer 2', 'answer 3']);
    expect(again).toBe('answer 4');
  });

  it('is asked for under the bearer of the last request', async () => {
    keepAsks(USERS, [LIST]);
    const { asks } = await openedOn('/movies');

    asks.askFor(USERS);

    const [, init] = server.mock.calls[0] ?? [];
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer ana');
  });

  it('is asked for once while its answers are on their way', async () => {
    keepAsks(USERS, [LIST]);
    const { asks } = await openedOn('/movies');

    asks.askFor(USERS);
    asks.askFor(USERS);

    expect(pathsAsked()).toEqual([LIST]);
  });

  it('waits for somebody to be signed in', () => {
    keepAsks(USERS, [LIST]);

    createPageAsks(server).askFor(USERS);

    expect(server).not.toHaveBeenCalled();
  });
});

describe('an answer asked ahead', () => {
  it('is dropped after five seconds', async () => {
    const { read } = await askedAhead();

    await pass(5000);

    expect(await read(LIST)).toBe('answer 3');
  });

  it('keeps its own five seconds when it was asked for a second time', async () => {
    const { asks, read } = await askedAhead();
    await pass(4000);
    await read(LIST);
    asks.askFor(USERS);

    await pass(1500);

    expect(await read(LIST)).toBe('answer 3');
  });

  it('is dropped by a write, which it may be older than', async () => {
    const { asks, read } = await askedAhead();
    const writing = read('/api/admin/users/bo', { ...signedIn, method: 'DELETE' });
    asks.askFor(USERS);

    await writing;

    expect(await read(LIST)).toBe('answer 5');
  });

  it('is dropped by a write made as a request of its own', async () => {
    const { asks, read } = await askedAhead();

    await asks.fetch(new Request(at(LIST), { method: 'POST' }), signedIn);

    expect(await read(LIST)).toBe('answer 4');
  });

  it('is for the account it was asked by', async () => {
    const { read } = await askedAhead();

    const answer = await read(LIST, { headers: { Authorization: 'Bearer bo' } });

    expect(answer).toBe('answer 3');
  });

  it.each([
    ['refused', async () => new Response('busy', { status: 503 })],
    ['lost on the way', async () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('is asked for again when it was %s', async (_, answer) => {
    keepAsks(USERS, [LIST]);
    const { asks, read } = await openedOn('/movies');
    server.mockImplementationOnce(answer);

    asks.askFor(USERS);

    expect(await read(LIST)).toBe('answer 2');
  });
});

describe('what a page asks as it opens', () => {
  it('is kept for its next visit, without what comes later', async () => {
    const { read } = await openedOn('/movies');
    goTo(USERS);

    await read(LIST);
    await read('/api/invites?open=1');
    await pass(2500);
    await read('/api/admin/later');

    expect(asksOf(USERS)).toEqual([LIST, '/api/invites?open=1']);
  });

  it('is kept for that page when the reader has left for another', async () => {
    const { read } = await openedOn('/movies');
    goTo(USERS);
    await read(LIST);
    goTo('/admin/history');
    await read('/api/admin/history');

    await pass(2500);

    expect([asksOf(USERS), asksOf('/admin/history')]).toEqual([[LIST], ['/api/admin/history']]);
  });

  it('is the calls of the console alone on the page the app starts on', async () => {
    const { read } = await openedOn(USERS);

    await read('/api/continue');
    await read(LIST);
    await pass(2500);

    expect(asksOf(USERS)).toEqual(['/api/admin/modules', LIST]);
  });

  it.each([
    ['a page of the reader', '/movies', '/api/movies'],
    ['what is no call to the server', USERS, '/assets/users.js'],
  ])('is not kept for %s', async (_, page, path) => {
    const { read } = await openedOn('/');
    goTo(page);

    await read(path);
    await pass(2500);

    expect(asksOf(page)).toEqual([]);
  });

  it('leaves out a read that only checks a copy the browser holds', async () => {
    const { read } = await openedOn('/movies');
    goTo(USERS);

    await read(LIST, { headers: { 'If-None-Match': '"7"' } });
    await pass(2500);

    expect(asksOf(USERS)).toEqual([]);
  });

  it('is asked of the server the app talks to, wherever it is', async () => {
    keepAsks(USERS, [LIST]);
    const asks = createPageAsks(server);
    await asks.fetch(new Request('https://tv.kroma.test/home/api/auth/me'), signedIn);

    asks.askFor(USERS);

    expect(server.mock.calls[1]?.[0]).toBe('https://tv.kroma.test/home/api/admin/users');
  });
});
