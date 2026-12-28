import { fakeClient, metadata } from '@kromatv/client/test';
import { describe, expect, it, vi } from 'vitest';
import { type GoogleCastLoadDeps, planLoad } from './load';
import { GOOGLE_CAST_RUNGS } from './rungs';
import { castClient, castItem, keyOnly, onPage } from './testing';

const [GOOGLE_TV] = GOOGLE_CAST_RUNGS;
const hlsMasterUrl = () => '/api/items/it1/hls/copy/600/1/index.m3u8';

function deps(over: Partial<GoogleCastLoadDeps> = {}): GoogleCastLoadDeps {
  return {
    client: castClient(),
    t: keyOnly,
    absolute: onPage,
    masterStart: vi.fn((_url: string, requested: number) => Promise.resolve(requested - 2.5)),
    ...over,
  };
}

function ask(item = castItem(), subtitleIndex: number | null = null, atSec = 600) {
  if (!GOOGLE_TV) {
    throw new Error('no rung');
  }
  return { item, choice: { audioIndex: 1, subtitleIndex }, atSec, rung: GOOGLE_TV };
}

describe('planLoad', () => {
  it.each(['mkv', 'mp4'])(
    'starts the TV where the anchored stream of an %s really starts',
    async (container) => {
      const masterStart = vi.fn(() => Promise.resolve(597.5));
      const item = castItem({ container, durationMs: 7_200_000 });

      const planned = await planLoad(deps({ masterStart }), ask(item, 0));

      const url =
        'https://kroma.example/api/items/it1/hls/copy/600/1/index.m3u8?video=hevc,h264,vp9&t=T&subtitle=0';
      expect(masterStart).toHaveBeenCalledWith(url, 600);
      expect(planned).toEqual({
        originSec: 597.5,
        load: {
          itemId: 'it1',
          url,
          contentType: 'application/x-mpegURL',
          startSec: 2.5,
          durationSec: 6602.5,
          title: 'Dune',
          subtitle: '2021',
          image: null,
        },
      });
    },
  );
});

describe('planLoad audio', () => {
  it('asks the server for AAC when the TV may not play the track', async () => {
    const surround = { index: 1, codec: 'eac3', channels: 6, language: 'eng', default: true };

    const { load } = await planLoad(deps(), ask(castItem({ audioTracks: [surround] })));

    expect(load.url).toContain('/hls/aac/600/1/');
  });
});

describe('planLoad metadata', () => {
  it('titles a film by its name in the catalog, with no year when none is known', async () => {
    const item = castItem({ metadata: metadata({ title: 'Dune : Première partie' }), year: null });

    const { load } = await planLoad(deps(), ask(item));

    expect(load).toMatchObject({ title: 'Dune : Première partie', subtitle: null });
  });

  it('titles an episode by its own name, under its show and number', async () => {
    const item = castItem({
      kind: 'episode',
      showTitle: 'Severance',
      season: 2,
      episode: 3,
      episodeTitle: 'Who Is Alive?',
    });

    const { load } = await planLoad(deps(), ask(item));

    expect(load).toMatchObject({ title: 'Who Is Alive?', subtitle: 'Severance · S2E3' });
  });

  it('shows the backdrop, else the poster, as an absolute URL', async () => {
    const backdropFor = vi.fn(() => null);
    const resolve = vi.fn(() => '/api/art/poster.jpg?w=720');
    const client = fakeClient({ media: { hlsMasterUrl, artwork: { backdropFor, resolve } } });

    const { load } = await planLoad(deps({ client }), ask(castItem({ subtitles: [] })));

    expect(load.image).toBe('https://kroma.example/api/art/poster.jpg?w=720');
  });
});
