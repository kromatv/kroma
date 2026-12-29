import { describe, expect, it } from 'vitest';
import { makeItem } from '../hevc/directplay.fixture';
import { beyondDecoder, decoderMaxFrame } from '../hevc/directplay';
import { MSE_CAPS } from '../hevc/runtime-caps';
import {
  capabilitiesUnder,
  type PictureQuality,
  qualityFrame,
  qualityOf,
  smallerQualities,
} from './picture-quality';

const sized = (width: number, height: number) =>
  makeItem({ videoCodec: 'hevc', width, height, audio: [] });

const UHD = sized(3840, 2160);
const HD = sized(1920, 1080);

describe('the pictures a title can be watched in', () => {
  it.each([
    { size: [3840, 2160], smaller: ['1080p', '720p'] },
    { size: [3840, 1604], smaller: ['1080p', '720p'] },
    { size: [2560, 1440], smaller: ['1080p', '720p'] },
    { size: [2048, 858], smaller: ['720p'] },
    { size: [1920, 1080], smaller: ['720p'] },
    { size: [1440, 1080], smaller: ['720p'] },
    { size: [1280, 720], smaller: [] },
    { size: [720, 576], smaller: [] },
    { size: [0, 0], smaller: [] },
  ])('are $smaller under $size', ({ size: [width = 0, height = 0], smaller }) => {
    expect(smallerQualities(sized(width, height))).toEqual(smaller);
  });

  it('are the one of its own for a file nobody read', () => {
    expect(smallerQualities({ video: null })).toEqual([]);
  });

  it('leave out one the title does not have', () => {
    const asked = ['1080p', '720p', 'auto', '480p'];

    expect(asked.map((id) => qualityOf(HD, id))).toEqual(['auto', '720p', 'auto', 'auto']);
  });

  it('are fitted in a box, and the file keeps its own size', () => {
    const boxes = (['auto', '1080p', '720p'] satisfies PictureQuality[]).map((quality) =>
      qualityFrame(UHD, quality),
    );

    expect(boxes).toEqual([undefined, { width: 1920, height: 1080 }, { width: 1280, height: 720 }]);
  });
});

describe('a device held to a quality', () => {
  it('takes no picture over it, whichever codec carries it', () => {
    const held = capabilitiesUnder(MSE_CAPS, UHD, '1080p');

    expect(beyondDecoder(UHD, held)?.limit).toEqual({ width: 1920, height: 1080 });
    expect(decoderMaxFrame(UHD, held)).toEqual({ width: 1920, height: 1080 });
  });

  it('keeps a decoder that stops lower where it stops', () => {
    const small = { width: 1280, height: 720 };
    const caps = { ...MSE_CAPS, frameLimits: { hevc: small, vp9: small } };

    const { frameLimits } = capabilitiesUnder(caps, UHD, '1080p');

    expect(frameLimits).toEqual({
      hevc: small,
      vp9: small,
      h264: { width: 1920, height: 1080 },
    });
  });

  it('is the device itself for the picture of the file', () => {
    expect(capabilitiesUnder(MSE_CAPS, UHD, 'auto')).toBe(MSE_CAPS);
    expect(capabilitiesUnder(MSE_CAPS, HD, '1080p')).toBe(MSE_CAPS);
  });
});
