import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { askAhead, takeAhead } from '#web/features/playback/stream/stream-ahead';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';
import { beginningOf, streamServer } from '#web/features/playback/stream/stream-beginning.fixture';

const HLS = 'https://home.test/hls/copy/0/0';
const PLAYLIST = `${HLS}/parts.m3u8`;

let film = 0;
let urls: { beginning: string; ahead: string; master: string };

beforeEach(() => {
  film += 1;
  const beginning = `${HLS}/parts/first?film=${film}`;
  urls = { beginning, ahead: `${beginning}&ahead=1`, master: `${HLS}/index.m3u8` };
  vi.useFakeTimers();
});

afterEach(() => {
  vi.runAllTimers();
});

const opening = () =>
  new Response(
    beginningOf({
      '/hls/copy/0/0/parts.m3u8': '#EXTM3U',
      '/hls/copy/0/0/seg_00000.m4s': 'the first second',
    }),
  );

function serving(answers: Record<string, () => Response> = {}) {
  const { asked, fetch } = streamServer({
    [urls.ahead]: opening,
    ...answers,
  });
  const fetched = vi.fn(fetch);
  vi.stubGlobal('fetch', fetched);
  return { asked, fetched };
}

const { signal } = new AbortController();

const settle = () => vi.advanceTimersByTimeAsync(0);

const another = (name: string) => ({
  ...urls,
  beginning: `${urls.beginning}&${name}`,
  ahead: `${urls.ahead}&${name}`,
});

function onALine() {
  const waiting: ReturnType<typeof pendingAnswer<Response>>[] = [];
  const { fetched } = serving();
  fetched.mockImplementation((_url, init) => {
    const next = pendingAnswer<Response>();
    waiting.push(next);
    const givenUpOn = new Promise<never>((_, reject) => {
      init?.signal?.addEventListener('abort', reject);
    });
    return Promise.race([next.promise, givenUpOn]);
  });
  const asked = () => fetched.mock.calls.map(([url]) => url);
  const givenUp = () => fetched.mock.calls.map(([, init]) => init?.signal?.aborted);
  const answer = (place: number) => waiting[place]?.answer(opening());
  return { asked, givenUp, answer };
}

it('gives the film asked for ahead to the player, once', async () => {
  serving();
  askAhead(urls);

  const first = await takeAhead(urls.beginning, signal);
  const second = await takeAhead(urls.beginning, signal);

  expect(first?.film).toMatchObject({ from: PLAYLIST, text: '#EXTM3U' });
  expect(second).toBeNull();
});

it('tells the server that the film is played once it is taken', async () => {
  const { asked } = serving();
  askAhead(urls);
  await takeAhead(urls.beginning, signal);

  expect(asked).toEqual([urls.ahead, PLAYLIST]);
});

it('holds what comes after the beginning until the server knows', async () => {
  const { promise, answer } = pendingAnswer<Response>();
  const { fetched } = serving();
  askAhead(urls);
  await settle();
  fetched.mockReturnValueOnce(promise);
  const taken = await takeAhead(urls.beginning, signal);
  const settled = vi.fn();
  const later = taken?.film.take(`${HLS}/seg_00009.m4s`).then(settled);
  await vi.advanceTimersByTimeAsync(1000);
  expect(settled).not.toHaveBeenCalled();

  answer(new Response('#EXTM3U'));
  await later;

  expect(settled).toHaveBeenCalledWith(null);
});

it('hands over a file of the beginning before the server knows', async () => {
  const { fetched } = serving();
  askAhead(urls);
  await settle();
  fetched.mockReturnValueOnce(pendingAnswer<Response>().promise);
  const taken = await takeAhead(urls.beginning, signal);

  const first = await taken?.film.take(`${HLS}/seg_00000.m4s`);

  expect(await first?.text()).toBe('the first second');
});

it('hands over the list the server answers with, once', async () => {
  serving({ [PLAYLIST]: () => new Response('#EXTM3U\nmore of it') });
  askAhead(urls);
  const taken = await takeAhead(urls.beginning, signal);

  const next = await taken?.film.take(PLAYLIST);
  const later = await taken?.film.take(PLAYLIST);

  expect([await next?.text(), later]).toEqual(['#EXTM3U\nmore of it', null]);
});

it.each([
  ['refused it', () => new Response('busy', { status: 503 })],
  [
    'was not reached',
    () => {
      throw new TypeError('Failed to fetch');
    },
  ],
])('has the player ask for the list itself where the server %s', async (_, answer) => {
  serving({ [PLAYLIST]: answer });
  askAhead(urls);
  const taken = await takeAhead(urls.beginning, signal);

  expect(await taken?.film.take(PLAYLIST)).toBeNull();
});

it('has nothing asked for after the beginning until the server knows', async () => {
  const { promise, answer } = pendingAnswer<Response>();
  const { fetched } = serving();
  askAhead(urls);
  await settle();
  fetched.mockReturnValueOnce(promise);
  const taken = await takeAhead(urls.beginning, signal);
  const settled = vi.fn();
  const nearlyIn = taken?.film.last.nearlyIn.then(settled);
  await vi.advanceTimersByTimeAsync(1000);
  expect(settled).not.toHaveBeenCalled();

  answer(new Response('#EXTM3U'));
  await nearlyIn;

  expect(settled).toHaveBeenCalled();
});

it('has nothing for another film', async () => {
  serving();
  askAhead(urls);

  expect(await takeAhead(`${urls.beginning}&other`, signal)).toBeNull();
});

it('has nothing where the server refused', async () => {
  serving({ [urls.ahead]: () => new Response(null, { status: 503 }) });
  askAhead(urls);

  expect(await takeAhead(urls.beginning, signal)).toBeNull();
});

it('has nothing left after five minutes', async () => {
  serving();
  askAhead(urls);
  vi.advanceTimersByTime(5 * 60_000);

  expect(await takeAhead(urls.beginning, signal)).toBeNull();
});

it('asks once for a film whose page is drawn again', async () => {
  const { asked } = serving();
  const leave = askAhead(urls);
  leave();
  leave();
  askAhead(urls);
  await vi.advanceTimersByTimeAsync(10_000);

  expect(await takeAhead(urls.beginning, signal)).not.toBeNull();
  expect(asked.filter((url) => url === urls.ahead)).toHaveLength(1);
});

it('keeps the film while the player replaces the page', async () => {
  serving();
  const leave = askAhead(urls);
  leave();
  await vi.advanceTimersByTimeAsync(2999);

  expect(await takeAhead(urls.beginning, signal)).not.toBeNull();
});

it('keeps a film that was read once its page is left', async () => {
  const next = another('next');
  const { asked } = serving({ [next.ahead]: opening });
  const leave = askAhead(urls);
  askAhead(next);
  await vi.waitFor(() => expect(asked).toContain(next.ahead));

  leave();
  await vi.advanceTimersByTimeAsync(60_000);

  expect(await takeAhead(urls.beginning, signal)).not.toBeNull();
});

it('gives up a film on its way three seconds after its page was left', async () => {
  const { givenUp } = onALine();
  const leave = askAhead(urls);
  await settle();
  leave();
  leave();
  await vi.advanceTimersByTimeAsync(2999);
  expect(givenUp()).toEqual([false]);

  await vi.advanceTimersByTimeAsync(1);

  expect(givenUp()).toEqual([true]);
  expect(await takeAhead(urls.beginning, signal)).toBeNull();
});

it('goes on with a film that one of two still asks for', async () => {
  const { asked, givenUp } = onALine();
  const leave = askAhead(urls);
  askAhead(urls);
  leave();
  await vi.advanceTimersByTimeAsync(3000);

  expect(asked()).toEqual([urls.ahead]);
  expect(givenUp()).toEqual([false]);
});

it('gives up a film that was left as soon as the next is asked for', async () => {
  const { asked, givenUp } = onALine();
  const next = another('next');
  const leave = askAhead(urls);
  await settle();
  leave();
  askAhead(next);
  await settle();

  expect(asked()).toEqual([urls.ahead, next.ahead]);
  expect(givenUp()).toEqual([true, false]);
});

it('asks for the next film once the one still asked for is in', async () => {
  const { asked, answer } = onALine();
  const next = another('next');
  askAhead(urls);
  askAhead(next);
  await settle();
  expect(asked()).toEqual([urls.ahead]);

  answer(0);

  await vi.waitFor(() => expect(asked()).toEqual([urls.ahead, next.ahead]));
});

it('gives the line to the film that is played', async () => {
  const { asked, givenUp } = onALine();
  const next = another('next');
  askAhead(urls);
  askAhead(next);
  await settle();

  void takeAhead(next.beginning, signal);
  await settle();

  expect(asked()).toEqual([urls.ahead, next.ahead]);
  expect(givenUp()).toEqual([true, false]);
});

it('holds the three films asked for last', async () => {
  const [first, second, third, fourth] = [another('1'), another('2'), another('3'), another('4')];
  const { asked } = serving({
    [first.ahead]: opening,
    [second.ahead]: opening,
    [third.ahead]: opening,
    [fourth.ahead]: opening,
  });
  const leaves = [askAhead(first), askAhead(second)];
  askAhead(third);
  await vi.waitFor(() => expect(asked).toHaveLength(3));
  leaves.forEach((leave) => leave());
  askAhead(fourth);
  await vi.waitFor(() => expect(asked).toHaveLength(4));

  const kept = [fourth, third, second, first].map(({ beginning }) => takeAhead(beginning, signal));

  expect((await Promise.all(kept)).map((ahead) => ahead !== null)).toEqual([
    true,
    true,
    true,
    false,
  ]);
});

it('asks again for a film the server refused', async () => {
  const { asked } = serving({ [urls.ahead]: () => new Response(null, { status: 503 }) });
  askAhead(urls);
  await settle();
  askAhead(urls);
  await settle();

  expect(asked).toEqual([urls.ahead, urls.ahead]);
});

it('leaves a film alone that the player has taken', async () => {
  const { fetched } = serving();
  const leave = askAhead(urls);
  await takeAhead(urls.beginning, signal);
  leave();
  await vi.advanceTimersByTimeAsync(3000);

  expect(fetched.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
});

it('stops reading with the player that took it', async () => {
  const { fetched } = serving();
  const player = new AbortController();
  askAhead(urls);
  await takeAhead(urls.beginning, player.signal);
  player.abort();

  expect(fetched.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
});

it('asks for nothing where the player takes no beginning', () => {
  const { asked } = serving();

  askAhead({ ...urls, beginning: null, ahead: null })();

  expect(asked).toEqual([]);
});
