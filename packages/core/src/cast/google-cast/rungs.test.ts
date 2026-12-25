import { describe, expect, it } from 'vitest';
import { rungBelow } from './rungs';
import { castItem } from './testing';

const [GOOGLE_TV, CAPPED, CHROMECAST] = [0, 1, 2];

function filmOf(width: number, height: number) {
  return castItem({ video: { codec: 'hevc', width, height, hdr: false, bitDepth: 8 } });
}

describe('the rung below', () => {
  it('caps a picture larger than 1080p before it changes codec', () => {
    expect(rungBelow(filmOf(3840, 2160), GOOGLE_TV)).toBe(CAPPED);
    expect(rungBelow(filmOf(1440, 1440), GOOGLE_TV)).toBe(CAPPED);
  });

  it('changes codec at once for a picture the cap would leave alone', () => {
    expect(rungBelow(filmOf(1920, 1080), GOOGLE_TV)).toBe(CHROMECAST);
  });

  it('goes from the capped picture to H.264, whatever its size', () => {
    expect(rungBelow(filmOf(1920, 1080), CAPPED)).toBe(CHROMECAST);
    expect(rungBelow(filmOf(3840, 2160), CAPPED)).toBe(CHROMECAST);
  });

  it('caps a picture of unknown size', () => {
    expect(rungBelow(castItem({ video: null }), GOOGLE_TV)).toBe(CAPPED);
  });
});
