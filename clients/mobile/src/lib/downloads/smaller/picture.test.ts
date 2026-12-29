import { MediaItem } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { movie } from '../media-item.fixture';
import { sourceBytes, withSmallPicture } from './picture';

const file = (id: string, size: number) => ({
  id,
  size,
  container: 'mkv',
  durationMs: null,
  relPath: null,
  video: null,
  audio: null,
  audioTracks: [],
  subtitles: [],
  probed: true,
});

const film = (extra: Partial<MediaItem>): MediaItem => ({ ...movie([]), ...extra });

describe('sourceBytes', () => {
  it('weighs the file the title plays by default', () => {
    const files = MediaItem.shape.files.parse([file('a', 1), file('b', 2)]);
    const [first, second] = files;

    const sizes = [second?.id ?? null, null].map((defaultFileId) =>
      sourceBytes(film({ files, defaultFileId })),
    );

    expect(sizes).toEqual([second?.size, first?.size]);
  });

  it('has nothing to say of a title with no file', () => {
    expect(sourceBytes(film({}))).toBeNull();
  });
});

describe('withSmallPicture', () => {
  it('describes a picture in AV1, of a size the server chose', () => {
    const video = { codec: 'hevc', width: 3840, height: 2160, hdr: false, bitDepth: 10 };

    const small = withSmallPicture(film({ video }));

    expect(small.video).toEqual({ ...video, codec: 'av1', width: null, height: null });
  });

  it('describes a picture in the codec the server says it chose', () => {
    const video = { codec: 'av1', width: 1920, height: 1080, hdr: false, bitDepth: 8 };

    expect(withSmallPicture(film({ video }), 'hevc').video?.codec).toBe('hevc');
  });

  it('leaves a title nobody probed as it is', () => {
    expect(withSmallPicture(film({})).video).toBeNull();
  });
});
