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
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function serving(answers: Record<string, () => Response> = {}) {
  const { asked, fetch } = streamServer({
    [urls.ahead]: () => new Response(beginningOf('/hls/copy/0/0/parts.m3u8', '#EXTM3U')),
    ...answers,
  });
  const fetched = vi.fn(fetch);
  vi.stubGlobal('fetch', fetched);
  return { asked, fetched };
}

const { signal } = new AbortController();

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

it('lets go of a film whose page was left for another', async () => {
  const { fetched } = serving();
  const leave = askAhead(urls);
  leave();
  leave();
  await vi.advanceTimersByTimeAsync(3000);

  expect(await takeAhead(urls.beginning, signal)).toBeNull();
  expect(fetched.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
});

it('stops reading one film once the next is asked for', () => {
  const { fetched } = serving();
  askAhead(urls);
  askAhead({ ...urls, beginning: `${urls.beginning}&next`, ahead: `${urls.ahead}&next` });

  expect(fetched.mock.calls.map(([, init]) => init?.signal?.aborted)).toEqual([true, false]);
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
