import { expect, it, vi } from 'vitest';
import {
  answerFrom,
  type ReadMaster,
  type ShakaNetworking,
} from '#web/features/playback/engine/read-master';

const MANIFEST = 0;
const SEGMENT = 1;
const URL_ASKED = 'https://home.test/hls/copy/0/0/index.m3u8?t=1';

const read: ReadMaster = {
  url: URL_ASKED,
  from: 'https://home.test/hls/aac/0/0/index.m3u8?t=1',
  text: '#EXTM3U\nseg_00000.m4s?t=1&x=é\n',
};

function networking() {
  const requests = new Set<Parameters<ShakaNetworking['registerRequestFilter']>[0]>();
  const responses = new Set<Parameters<ShakaNetworking['registerResponseFilter']>[0]>();
  const network: ShakaNetworking = {
    registerRequestFilter: (filter) => requests.add(filter),
    registerResponseFilter: (filter) => responses.add(filter),
    unregisterRequestFilter: (filter) => requests.delete(filter),
    unregisterResponseFilter: (filter) => responses.delete(filter),
  };
  const ask = async (type: number, uri: string) => {
    const request = { uris: [uri] };
    requests.forEach((filter) => filter(type, request));
    const [asked = ''] = request.uris;
    const response = { uri: asked };
    responses.forEach((filter) => filter(type, response));
    const text = asked.startsWith('data:') ? await (await fetch(asked)).text() : null;
    return { asked, answeredBy: response.uri, text };
  };
  return { player: { getNetworkingEngine: () => network }, ask, requests, responses };
}

it('answers the first request for the master with the one already read', async () => {
  const { player, ask } = networking();
  answerFrom(player, read);

  const answer = await ask(MANIFEST, URL_ASKED);

  expect(answer.text).toBe(read.text);
  expect(answer.answeredBy).toBe(read.from);
});

it('leaves every later request to the network', async () => {
  const { player, ask, requests, responses } = networking();
  answerFrom(player, read);
  await ask(MANIFEST, URL_ASKED);

  const again = await ask(MANIFEST, URL_ASKED);

  expect(again).toEqual({ asked: URL_ASKED, answeredBy: URL_ASKED, text: null });
  expect(requests.size + responses.size).toBe(0);
});

it.each([
  ['another master', MANIFEST, `${URL_ASKED}&later`],
  ['a segment', SEGMENT, URL_ASKED],
])('does not stand in for %s', async (_name, type, uri) => {
  const { player, ask } = networking();
  answerFrom(player, read);

  const answer = await ask(type, uri);

  expect(answer.asked).toBe(uri);
});

it('does nothing for a player already taken apart', () => {
  const getNetworkingEngine = vi.fn(() => null);

  expect(() => answerFrom({ getNetworkingEngine }, read)).not.toThrow();
});
