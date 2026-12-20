import { describe, expect, it } from 'vitest';
import { liesOnItsSide, wantsFullscreen } from './fullscreen-choice';

describe('whether the player fills the screen', () => {
  it('follows a phone onto its side until someone chooses', () => {
    expect(
      wantsFullscreen({ folded: false, requested: null, largeScreen: false, landscape: true }),
    ).toBe(true);
  });

  it('starts inline on a tablet in landscape', () => {
    expect(
      wantsFullscreen({ folded: false, requested: null, largeScreen: true, landscape: true }),
    ).toBe(false);
  });

  it('keeps the last choice over the posture', () => {
    expect(
      wantsFullscreen({ folded: false, requested: false, largeScreen: false, landscape: true }),
    ).toBe(false);
  });

  it('never fills a folded screen, whatever was chosen', () => {
    expect(
      wantsFullscreen({ folded: true, requested: true, largeScreen: true, landscape: false }),
    ).toBe(false);
  });
});

describe('whether the screen lies on its side', () => {
  it('goes by how the phone is held while a lock keeps the window upright', () => {
    expect(liesOnItsSide({ turnsFreely: false, posture: 'landscape', landscape: false })).toBe(
      true,
    );
  });

  it('goes by the window where the posture is not known', () => {
    expect(liesOnItsSide({ turnsFreely: false, posture: null, landscape: true })).toBe(true);
  });

  it('goes by the window on a foldable inner screen held upright, wider than it is tall', () => {
    expect(liesOnItsSide({ turnsFreely: true, posture: 'portrait', landscape: true })).toBe(true);
  });
});
