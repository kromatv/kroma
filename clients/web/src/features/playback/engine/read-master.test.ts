import { expect, it, vi } from 'vitest';
import {
  answerFrom,
  type ReadMaster,
  type ShakaNetworking,
} from '#web/features/playback/engine/read-master';

const MANIFEST = 0;
const SEGMENT = 1;
const FROM = 'https://home.test/hls/aac/0/0/parts.m3u8?t=1';
const PART = 'https://home.test/hls/aac/0/0/seg_00000.0of8.m4s?t=1';

const read: ReadMaster = { from: FROM, text: '#EXTM3U\nseg_00000.m4s?t=1&x=é\n' };

function networking() {
  const requests = new Set<Parameters<ShakaNetworking['registerRequestFilter']>[0]>();
  const responses = new Set<Parameters<ShakaNetworking['registerResponseFilter']>[0]>();
  const network: ShakaNetworking = {
    registerRequestFilter: (filter) => requests.add(filter),
    registerResponseFilter: (filter) => responses.add(filter),
  };
  const ask = async (type: number, uri: string) => {
    const request: { uris: [string, ...string[]] } = { uris: [uri] };
    await [...requests].reduce(
      (before, filter) => before.then(() => filter(type, request)),
      Promise.resolve(),
    );
    const [asked] = request.uris;
    const text = asked.startsWith('blob:') ? await (await fetch(asked)).text() : null;
    const response = { uri: asked };
    await [...responses].reduce(
      (before, filter) => before.then(() => filter(type, response)),
      Promise.resolve(),
    );
    return { asked, answeredBy: response.uri, text };
  };
  return { player: { getNetworkingEngine: () => network }, ask };
}

it('answers the first request for the playlist with the one already read', async () => {
  const { player, ask } = networking();
  answerFrom(player, read);

  const answer = await ask(MANIFEST, FROM);

  expect(answer.text).toBe(read.text);
  expect(answer.answeredBy).toBe(FROM);
});

it('leaves every later request for the playlist to the network', async () => {
  const { player, ask } = networking();
  answerFrom(player, read);
  await ask(MANIFEST, FROM);

  const again = await ask(MANIFEST, FROM);

  expect(again).toEqual({ asked: FROM, answeredBy: FROM, text: null });
});

it.each([
  ['another playlist', MANIFEST, `${FROM}&later`],
  ['a segment', SEGMENT, FROM],
])('does not stand in for %s', async (_name, type, uri) => {
  const { player, ask } = networking();
  answerFrom(player, read);

  const answer = await ask(type, uri);

  expect(answer.asked).toBe(uri);
});

it('answers for the film that came with the playlist, and for no more of it', async () => {
  const { player, ask } = networking();
  const take = vi.fn(async (uri: string) => (uri === PART ? new Blob(['film']) : null));
  answerFrom(player, { ...read, take });

  const part = await ask(SEGMENT, PART);
  const next = await ask(SEGMENT, `${PART}&next`);

  expect(part).toMatchObject({ answeredBy: PART, text: 'film' });
  expect(next.asked).toBe(`${PART}&next`);
});

it('lets go of what it has answered with', async () => {
  const { player, ask } = networking();
  answerFrom(player, read);

  const { asked } = await ask(MANIFEST, FROM);

  await expect(fetch(asked)).rejects.toThrow();
});

it('does nothing for a player that has no network left', () => {
  expect(() => answerFrom({ getNetworkingEngine: () => null }, read)).not.toThrow();
});
