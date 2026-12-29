import { MediaItem } from '@kromatv/client/media';
import { DownloadedSub } from '@kromatv/client/subtitles';
import { fakeClient } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { movie } from '#mobile/lib/downloads/media-item.fixture';
import { downloadedTracks, streamedTracks } from './subtitle-tracks';

const text = { language: 'fr', codec: 'subrip', title: 'SDH', forced: true, default: false };
const picture = { ...text, codec: 'hdmv_pgs_subtitle' };

const FILM = MediaItem.parse({ ...movie([]), subtitles: [picture, text] });

const generated = DownloadedSub.parse({
  id: 'sub-1',
  language: 'en',
  label: 'English',
  provider: 'whisper',
  url: '/subs/1.vtt',
});

const client = fakeClient({
  media: {
    subtitleUrl: (id, index) => `https://kroma.test/${id}/${index}.vtt`,
    subtitlePicturesUrl: (id, index, sec) => `https://kroma.test/${id}/${index}/${sec}/{nth}`,
    artwork: { resolve: (url) => (url === '/subs/1.vtt' ? `https://kroma.test${url}` : null) },
  },
});

describe('the subtitles of a streamed title', () => {
  it('are the text tracks of its file, at their place in it, then the generated ones', () => {
    expect(streamedTracks(client, FILM, [generated])).toEqual([
      {
        index: 1,
        language: 'fr',
        title: 'SDH',
        forced: true,
        nativeSource: '1',
        url: 'https://kroma.test/i1/1.vtt',
      },
      {
        index: 1000,
        language: 'en',
        label: 'English',
        generated: true,
        nativeSource: 'g:sub-1',
        url: 'https://kroma.test/subs/1.vtt',
      },
    ]);
  });

  it('have those of a disc too when the server gives their pictures', () => {
    const disc = MediaItem.parse({ ...FILM, subtitles: [{ ...picture, pictures: true }] });

    expect(streamedTracks(client, disc, [])).toEqual([
      {
        index: 0,
        language: 'fr',
        title: 'SDH',
        forced: true,
        url: 'https://kroma.test/i1/0/60/{nth}',
        pictures: 60,
      },
    ]);
  });

  it('keep the address the server gave when nothing resolves it', () => {
    const elsewhere = { ...generated, url: 'https://cdn.test/2.vtt' };

    const [, second] = streamedTracks(client, FILM, [elsewhere]);

    expect(second?.url).toBe('https://cdn.test/2.vtt');
  });
});

describe('the subtitles of a downloaded title', () => {
  const entry = {
    itemId: 'i1',
    item: FILM,
    fileUri: 'file:///heat.mp4',
    posterUrl: null,
    backdropUrl: null,
    sizeBytes: 1,
    downloadedAt: '2026-01-01T00:00:00Z',
  };

  it('are read from the device', () => {
    const subs = [{ index: 1, language: 'fr', title: 'SDH', ai: true, path: 'file:///e1.vtt' }];

    expect(downloadedTracks({ ...entry, subs })).toEqual([
      { index: 1, language: 'fr', title: 'SDH', generated: true, url: 'file:///e1.vtt' },
    ]);
  });

  it('are none in a download that kept none', () => {
    expect(downloadedTracks(entry)).toEqual([]);
  });
});
