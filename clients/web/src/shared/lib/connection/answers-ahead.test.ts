// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askAhead, withAnswersAhead } from './answers-ahead';

const PATH = '/api/splash';
const HREF = `${location.origin}${PATH}`;

const server = vi.fn<typeof fetch>();
const app = withAnswersAhead(async () => new Response('asked again'));
const read = async (asked: string | Request) => (await app(asked)).text();

beforeEach(() => {
  window.kromaAnswers = undefined;
  server.mockReset().mockImplementation(async () => new Response('asked ahead'));
  vi.stubGlobal('fetch', server);
});

describe('an answer asked for ahead', () => {
  it('goes to the first request the app makes for that path, and to no other', async () => {
    void askAhead(PATH);

    expect(await read(`${location.origin}/api/health`)).toBe('asked again');
    expect(await read(new Request(HREF))).toBe('asked ahead');
    expect(await read(HREF)).toBe('asked again');
  });

  it('is asked for with the search and the headers given, which the app knows nothing of', async () => {
    const headers = { 'Accept-Language': 'fr' };

    void askAhead(PATH, { headers, search: '?draw=7' });

    expect(server).toHaveBeenCalledExactlyOnceWith(`${HREF}?draw=7`, { headers });
    expect(await read(HREF)).toBe('asked ahead');
  });

  it('is posted for when it needs a body', async () => {
    const body = { accessToken: 'access-1' };

    void askAhead(PATH, { headers: { 'Accept-Language': 'fr' }, body });

    expect(server).toHaveBeenCalledExactlyOnceWith(HREF, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept-Language': 'fr' },
      body: JSON.stringify(body),
    });
  });

  it('is given to who asked for it, and nothing when it was refused', async () => {
    const given = await askAhead(PATH);
    server.mockImplementation(async () => new Response('busy', { status: 503 }));
    const refused = await askAhead(PATH);

    expect(await given?.text()).toBe('asked ahead');
    expect(refused).toBeNull();
  });

  it('is asked for again when the app comes for it much later', async () => {
    vi.useFakeTimers();
    void askAhead(PATH);

    vi.advanceTimersByTime(20_000);

    expect(await read(HREF)).toBe('asked again');
  });

  it('is held for as long as it was asked to be', async () => {
    vi.useFakeTimers();
    void askAhead(PATH, { keptMs: 8000 });

    vi.advanceTimersByTime(8000);

    expect(await read(HREF)).toBe('asked again');
  });

  it.each([
    ['refused', async () => new Response('busy', { status: 503 })],
    ['lost on the way', async () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('is asked for again when it was %s', async (_, answer) => {
    server.mockImplementation(answer);
    void askAhead(PATH);

    expect(await read(HREF)).toBe('asked again');
  });
});

it('asks as usual when nothing was asked for ahead', async () => {
  expect(await read(HREF)).toBe('asked again');
});
