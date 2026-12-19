import { fakeClient } from '@kromatv/client/test';
import { describe, expect, it, vi } from 'vitest';
import { type GoogleCastLoadDeps, planLoad } from './load';
import { GOOGLE_CAST_RUNGS } from './rungs';
import { castClient, castItem, keyOnly, onPage } from './testing';

const [GOOGLE_TV] = GOOGLE_CAST_RUNGS;
const streamUrl = () => '/api/items/it1/stream';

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

describe('planLoad for the file itself', () => {
  it('points the TV at the file, with every text subtitle side-loaded', async () => {
    const planned = await planLoad(deps(), ask(castItem(), 0, 30));

    expect(planned.originSec).toBe(0);
    expect(planned.load).toEqual({
      itemId: 'it1',
      url: 'https://kroma.example/api/items/it1/stream?t=T',
      contentType: 'video/mp4',
      hls: false,
      startSec: 30,
      durationSec: 100,
      title: 'Dune',
      subtitle: '2021',
      image: null,
      textTracks: [
        {
          id: 1,
          url: 'https://kroma.example/api/items/it1/subtitles/0.vtt?t=T',
          name: 'lang.en',
          language: 'eng',
        },
      ],
      activeTrackIds: [1],
    });
  });

  it('switches no subtitle on when none was chosen', async () => {
    const planned = await planLoad(deps(), ask());

    expect(planned.load.activeTrackIds).toEqual([]);
  });
});

describe('planLoad for the remux', () => {
  it('starts the TV where the anchored stream really starts', async () => {
    const masterStart = vi.fn(() => Promise.resolve(597.5));
    const item = castItem({ container: 'mkv', durationMs: 7_200_000 });

    const planned = await planLoad(deps({ masterStart }), ask(item, 0));

    expect(masterStart).toHaveBeenCalledWith(
      'https://kroma.example/api/items/it1/hls/copy/600/1/index.m3u8?video=hevc,h264,vp9&t=T&subtitle=0',
      600,
    );
    expect(planned.originSec).toBe(597.5);
    expect(planned.load).toMatchObject({
      contentType: 'application/x-mpegURL',
      hls: true,
      startSec: 2.5,
      durationSec: 6602.5,
      textTracks: [],
      activeTrackIds: [],
    });
  });
});

describe('planLoad metadata', () => {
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
    const client = fakeClient({ media: { streamUrl, artwork: { backdropFor, resolve } } });

    const { load } = await planLoad(deps({ client }), ask(castItem({ subtitles: [] })));

    expect(load.image).toBe('https://kroma.example/api/art/poster.jpg?w=720');
  });
});
