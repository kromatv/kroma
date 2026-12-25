import { afterEach, expect, it, vi } from 'vitest';
import { askStream } from '#web/features/playback/stream/ask-stream';
import { askAhead } from '#web/features/playback/stream/stream-ahead';
import { beginningOf, streamServer } from '#web/features/playback/stream/stream-beginning.fixture';

const BEGINNING = 'https://home.test/hls/copy/0/0/parts/first';
const MASTER = 'https://home.test/hls/copy/0/0/index.m3u8';

afterEach(() => vi.unstubAllGlobals());

function serving(answers: Record<string, () => Response>) {
  const { asked, fetch } = streamServer(answers);
  vi.stubGlobal('fetch', fetch);
  return asked;
}

const { signal } = new AbortController();

it('asks for the beginning of the film and no more', async () => {
  const asked = serving({
    [BEGINNING]: () => new Response(beginningOf('/hls/aac/0/0/parts.m3u8', '#EXTM3U')),
  });

  const { response, read } = await askStream({ beginning: BEGINNING, master: MASTER }, signal);

  expect(response.status).toBe(200);
  expect(await read()).toMatchObject({
    from: 'https://home.test/hls/aac/0/0/parts.m3u8',
    text: '#EXTM3U',
  });
  expect(asked).toEqual([BEGINNING]);
});

it('takes the beginning that was asked for before Play', async () => {
  const beginning = `${BEGINNING}?early`;
  const ahead = `${beginning}&ahead=1`;
  const asked = serving({
    [ahead]: () => new Response(beginningOf('/hls/copy/0/0/parts.m3u8', '#EXTM3U')),
  });
  askAhead({ beginning, ahead, master: MASTER });

  const { response, read } = await askStream({ beginning, master: MASTER }, signal);

  expect(response.status).toBe(200);
  expect(await read()).toMatchObject({ text: '#EXTM3U' });
  expect(asked).not.toContain(beginning);
});

it('asks for the master of a server that knows of no beginning', async () => {
  const asked = serving({ [MASTER]: () => new Response('#EXTM3U') });

  const { read } = await askStream({ beginning: BEGINNING, master: MASTER }, signal);

  expect(await read()).toEqual({ from: MASTER, text: '#EXTM3U' });
  expect(asked).toEqual([BEGINNING, MASTER]);
});

it('asks for the master alone for a player that takes no parts', async () => {
  const asked = serving({ [MASTER]: () => new Response('#EXTM3U') });

  await askStream({ beginning: null, master: MASTER }, signal);

  expect(asked).toEqual([MASTER]);
});

it.each([
  ['beginning', BEGINNING],
  ['master', MASTER],
])('has nothing to play from where the %s is refused', async (_name, refused) => {
  serving({ [refused]: () => new Response(null, { status: 503 }) });

  const { response, read } = await askStream({ beginning: BEGINNING, master: MASTER }, signal);

  expect(response.status).toBe(503);
  expect(await read()).toBeNull();
});
