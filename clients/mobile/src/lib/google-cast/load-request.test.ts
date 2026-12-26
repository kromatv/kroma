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

  it('leaves out every field the title does not have', () => {
    const load = castLoad({ durationSec: null, subtitle: null, image: null });

    const request = loadRequestFor(load);

    expect(request.mediaInfo).not.toHaveProperty('streamDuration');
    expect(request.mediaInfo.metadata).toEqual({ type: 'generic', title: 'The Film' });
  });
});
