import { ItemId } from '@kromatv/client/media';
import { expect, it, vi } from 'vitest';
import { type StreamChoice, streamUrls } from '#web/features/playback/stream/stream-urls';
import { createWebTestClient } from '#web/shared/lib/providers/web-runtime.fixture';

const { media } = createWebTestClient({ baseUrl: 'https://home.test' });

const choice: StreamChoice = {
  itemId: ItemId.parse('it1'),
  decision: { kind: 'web-mse', aacMaster: true },
  throughShaka: true,
  anchor: 60,
  audioIndex: 1,
};

it('asks for the beginning where Shaka plays, and marks the one asked for ahead', () => {
  const { beginning, ahead, master } = streamUrls(media, choice);

  expect(new URL(beginning ?? '').pathname).toBe('/api/items/it1/hls/aac/60/1/parts/first');
  expect(new URL(ahead ?? '').searchParams.get('ahead')).toBe('1');
  expect(new URL(beginning ?? '').searchParams.has('ahead')).toBe(false);
  expect(new URL(master).pathname).toBe('/api/items/it1/hls/aac/60/1/index.m3u8');
});

it('asks for a picture no larger than the one that was chosen', () => {
  const decision = { ...choice.decision, maxFrame: { width: 1280, height: 720 } };

  const { beginning, master } = streamUrls(media, { ...choice, decision });

  for (const url of [beginning ?? '', master]) {
    expect(new URL(url).searchParams.get('maxh')).toBe('720');
  }
});

function stubSpeakers(maxChannelCount: number) {
  const opened = vi.fn(function AudioContextStub() {
    return { destination: { maxChannelCount }, close: () => Promise.resolve() };
  });
  vi.stubGlobal('AudioContext', opened);
  return opened;
}

it.each([
  [2, null],
  [6, 'aac6'],
])('tells of the %i speakers of this machine for a sound that is made again', (speakers, said) => {
  stubSpeakers(speakers);

  const { beginning, master } = streamUrls(media, choice);

  for (const url of [beginning ?? '', master]) {
    expect(new URL(url).searchParams.get('copy')).toBe(said);
  }
});

it('leaves the speakers alone for a sound that is kept', () => {
  const opened = stubSpeakers(6);

  streamUrls(media, { ...choice, decision: { ...choice.decision, aacMaster: false } });

  expect(opened).not.toHaveBeenCalled();
});

it('asks for the master alone where another player does', () => {
  const urls = streamUrls(media, { ...choice, throughShaka: false });

  expect(urls).toEqual({ beginning: null, ahead: null, master: streamUrls(media, choice).master });
});
