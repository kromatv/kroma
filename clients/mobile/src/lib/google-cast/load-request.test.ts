import { describe, expect, it } from 'vitest';
import { castLoad } from './fake-sdk.fixture';
import { loadRequestFor } from './load-request';

describe('loadRequestFor', () => {
  it('plays an fMP4 stream from where the viewer stopped, with its artwork', () => {
    expect(loadRequestFor(castLoad())).toEqual({
      autoplay: true,
      startTime: 1200,
      customData: { itemId: 'item-1' },
      mediaInfo: {
        contentUrl: 'https://kroma.example/api/items/item-1/hls/master.m3u8?t=ticket',
        contentType: 'application/vnd.apple.mpegurl',
        hls: true,
        streamDuration: 5400,
        metadata: {
          type: 'generic',
          title: 'The Film',
          subtitle: '2024',
          images: [{ url: 'https://kroma.example/poster.jpg' }],
        },
        customData: { itemId: 'item-1' },
      },
    });
  });

  it('side-loads each subtitle as a WebVTT track and turns the chosen one on', () => {
    const load = castLoad({
      textTracks: [
        { id: 1, url: 'https://kroma.example/sub/0.vtt?t=ticket', name: 'English', language: 'en' },
      ],
      activeTrackIds: [1],
    });

    const request = loadRequestFor(load);

    expect(request.mediaInfo.mediaTracks).toEqual([
      {
        id: 1,
        type: 'text',
        subtype: 'subtitles',
        contentId: 'https://kroma.example/sub/0.vtt?t=ticket',
        contentType: 'text/vtt',
        name: 'English',
        language: 'en',
      },
    ]);
    expect(request.activeTrackIds).toEqual([1]);
  });

  it('leaves out every field the title does not have', () => {
    const load = castLoad({
      hls: false,
      durationSec: null,
      subtitle: null,
      image: null,
      textTracks: [
        { id: 2, url: 'https://kroma.example/sub/1.vtt', name: 'Track 2', language: null },
      ],
    });

    const request = loadRequestFor(load);

    expect(request).not.toHaveProperty('activeTrackIds');
    expect(request.mediaInfo).not.toHaveProperty('streamDuration');
    expect(request.mediaInfo.metadata).toEqual({ type: 'generic', title: 'The Film' });
    expect(request.mediaInfo.mediaTracks?.[0]).not.toHaveProperty('language');
  });

  it('carries no track list for a title without subtitles', () => {
    expect(loadRequestFor(castLoad()).mediaInfo).not.toHaveProperty('mediaTracks');
  });
});
