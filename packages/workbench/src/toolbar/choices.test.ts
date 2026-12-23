import { colors } from '@kromatv/ui/tokens';
import { describe, expect, it } from 'vitest';
import { FRAME_CHOICES, SURFACE_CHOICES } from './choices';

describe('the choices of the toolbar', () => {
  it('says how big each device is, and nothing of a frame that is not one', () => {
    expect(FRAME_CHOICES.map(({ label, note }) => [label, note])).toEqual([
      ['Fit', undefined],
      ['TV', '1920 × 1080'],
      ['Phone', '390 × 844'],
      ['Tablet', '834 × 1112'],
    ]);
  });

  it('shows the colour each surface paints', () => {
    expect(SURFACE_CHOICES.map(({ label, swatch }) => [label, swatch])).toEqual([
      ['Page', colors.bg],
      ['Card', colors.surface1],
      ['Raised', colors.surface2],
    ]);
  });
});
