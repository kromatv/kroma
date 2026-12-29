import type { SubtitleTrack } from '@kromatv/client/media';
import { ItemId } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { filmViews } from '#tv/features/playback/player/subtitle-views';

const EPISODE = ItemId.parse('ep1');
const client = fakeClient({
  media: {
    subtitleUrl: (id, index) => `/sub/${id}/${index}.vtt`,
    subtitlePicturesUrl: (id, index, seconds) => `/sub/${id}/${index}/${seconds}/{nth}`,
  },
});

describe('filmViews', () => {
  it('keeps the index the file gives a track when a picture track before it is left out', () => {
    const tracks: SubtitleTrack[] = [
      { language: 'fra', codec: 'hdmv_pgs_subtitle' },
      { language: 'fre', codec: 'subrip', title: 'Complets', forced: false },
    ];

    expect(filmViews(client, EPISODE, tracks)).toEqual([
      { index: 1, language: 'fre', title: 'Complets', forced: false, url: '/sub/ep1/1.vtt' },
    ]);
  });

  it('keeps the pictures of a disc the server gives', () => {
    const tracks: SubtitleTrack[] = [{ language: 'fra', codec: 'pgs', pictures: true }];

    expect(filmViews(client, EPISODE, tracks)).toMatchObject([
      { index: 0, url: '/sub/ep1/0/60/{nth}', pictures: 60 },
    ]);
  });
});
