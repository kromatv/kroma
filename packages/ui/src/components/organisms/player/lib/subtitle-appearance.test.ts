import { describe, expect, it } from 'vitest';
import { DEFAULT_SUB_APPEARANCE, SUB_COLORS } from './subtitle-appearance';

describe('subtitle appearance constants', () => {
  it('defaults to a readable white shadowed 100% md style, with no box or window', () => {
    expect(DEFAULT_SUB_APPEARANCE).toEqual({
      size: 'md',
      color: '#FFFFFF',
      edge: 'shadow',
      font: 'default',
      opacity: 100,
      bgColor: '#000000',
      bgOpacity: 0,
      windowColor: '#000000',
      windowOpacity: 0,
    });
  });

  // CEA-708 names these eight, and an "App UI" caption declaration is graded
  // against offering all of them.
  it('exposes the eight CEA-708 colours', () => {
    expect(SUB_COLORS).toHaveLength(8);
    expect(SUB_COLORS).toEqual([
      '#FFFFFF',
      '#000000',
      '#FF0000',
      '#00FF00',
      '#0000FF',
      '#FFFF00',
      '#FF00FF',
      '#00FFFF',
    ]);
  });
});
