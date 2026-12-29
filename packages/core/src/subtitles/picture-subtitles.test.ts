import { ItemId, type ShownPictures, type SubtitleTrack } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { parsePictures, picturesAt, stretchUrl, subtitleSource } from './picture-subtitles';

const FILM = ItemId.parse('heat');

const client = fakeClient({
  media: {
    subtitleUrl: (id, index) => `/${id}/${index}.vtt`,
    subtitlePicturesUrl: (id, index, seconds) => `/${id}/${index}/${seconds}/{nth}`,
  },
});

const read = (track: Pick<SubtitleTrack, 'codec' | 'pictures'>) =>
  subtitleSource(client, FILM, { index: 2, ...track });

const PICTURE = { x: 10, y: 20, width: 30, height: 4, png: 'iVBORw0KGgo=' };

const shown = (from: number, more: Partial<ShownPictures> = {}): ShownPictures => ({
  from,
  screen: [1920, 1080],
  ratio: 16 / 9,
  pictures: [PICTURE],
  ...more,
});

describe('subtitleSource', () => {
  it('reads a track of text whole', () => {
    expect(read({ codec: 'subrip' })).toEqual({ url: '/heat/2.vtt' });
  });

  it('reads the pictures of a disc a minute at a time', () => {
    expect(read({ codec: 'pgs', pictures: true })).toEqual({
      url: '/heat/2/60/{nth}',
      pictures: 60,
    });
  });

  it('reads no pictures from a server that does not give them', () => {
    expect(read({ codec: 'pgs' })).toBeNull();
    expect(read({ codec: 'pgs', pictures: false })).toBeNull();
  });
});

it('names a stretch in the address of its track', () => {
  expect(stretchUrl('/heat/2/60/{nth}?t=1', 7)).toBe('/heat/2/60/7?t=1');
});

describe('parsePictures', () => {
  it('reads what the server says', () => {
    expect(parsePictures(JSON.stringify({ shown: [shown(1000)] }))).toEqual([shown(1000)]);
  });

  it('refuses what is no stretch of pictures', () => {
    expect(() => parsePictures('WEBVTT')).toThrow();
    expect(() => parsePictures('{"shown":[{"from":1}]}')).toThrow();
  });
});

describe('picturesAt', () => {
  const track = [shown(1000), shown(3000, { pictures: [] }), shown(5000, { until: 6000 })];

  it('shows a picture until the next moment the track names', () => {
    expect(picturesAt(track, 0.9)).toBeNull();
    expect(picturesAt(track, 1)).toBe(track[0]);
    expect(picturesAt(track, 2.9)).toBe(track[0]);
    expect(picturesAt(track, 3)).toBeNull();
  });

  it('takes a picture away at the time it says itself', () => {
    expect(picturesAt(track, 5.5)).toBe(track[2]);
    expect(picturesAt(track, 6)).toBeNull();
  });
});
