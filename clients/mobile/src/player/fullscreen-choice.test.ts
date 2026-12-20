import { describe, expect, it } from 'vitest';
import { wantsFullscreen } from './fullscreen-choice';

describe('whether the player fills the screen', () => {
  it('follows a phone onto its side until someone chooses', () => {
    expect(
      wantsFullscreen({ folded: false, requested: null, tablet: false, landscape: true }),
    ).toBe(true);
  });

  it('starts inline on a tablet in landscape', () => {
    expect(wantsFullscreen({ folded: false, requested: null, tablet: true, landscape: true })).toBe(
      false,
    );
  });

  it('keeps the last choice over the posture', () => {
    expect(
      wantsFullscreen({ folded: false, requested: false, tablet: false, landscape: true }),
    ).toBe(false);
  });

  it('never fills a folded screen, whatever was chosen', () => {
    expect(wantsFullscreen({ folded: true, requested: true, tablet: true, landscape: false })).toBe(
      false,
    );
  });
});
