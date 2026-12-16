import { describe, expect, it } from 'vitest';
import { heroArtWidth, heroHeight } from './hero-height';

describe('how tall a title page artwork stands', () => {
  it('takes three fifths of a phone held upright', () => {
    expect(heroHeight({ width: 390, height: 844 })).toBe(506);
  });

  it('stays in proportion with the width on a tablet held upright', () => {
    expect(heroHeight({ width: 820, height: 1180 })).toBe(492);
  });

  it('follows the height of a phone on its side', () => {
    expect(heroHeight({ width: 844, height: 390 })).toBe(234);
  });

  it('never grows past its cap on a large screen', () => {
    expect(heroHeight({ width: 1366, height: 1366 })).toBe(640);
  });
});

describe('how wide a title page asks for its backdrop', () => {
  it('asks a phone for a picture wide enough to fill its tall frame', () => {
    expect(heroArtWidth({ width: 390, height: 844 })).toBe(900);
  });

  it('asks a wide window for its own width', () => {
    expect(heroArtWidth({ width: 1180, height: 820 })).toBe(1180);
  });

  it('never asks for more than the largest picture served', () => {
    expect(heroArtWidth({ width: 2048, height: 1536 })).toBe(1280);
  });
});
