import { ItemId } from '@kromatv/client/media';
import { expect, it } from 'vitest';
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

it('asks for the master alone where another player does', () => {
  const urls = streamUrls(media, { ...choice, throughShaka: false });

  expect(urls).toEqual({ beginning: null, ahead: null, master: streamUrls(media, choice).master });
});
