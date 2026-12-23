import { describe, expect, it } from 'vitest';
import { edgesOf } from './edge-sizes';

describe('edgesOf', () => {
  it.each([
    ['padding', { paddingTop: 1, paddingBottom: 2, paddingStart: 3, paddingEnd: 4, padding: 9 }],
    ['margin', { marginTop: 1, marginBottom: 2, marginStart: 3, marginEnd: 4, margin: 9 }],
  ] as const)('reads the %s of each edge first', (side, style) => {
    const axes = { [`${side}Vertical`]: 7, [`${side}Horizontal`]: 8 };

    expect(edgesOf({ ...axes, ...style }, side)).toEqual({ top: 1, bottom: 2, start: 3, end: 4 });
  });

  it.each(['padding', 'margin'] as const)(
    'falls back on the %s of the axis, then on the one all round',
    (side) => {
      const vertical = { [`${side}Vertical`]: 7, [side]: 9 };
      const horizontal = { [`${side}Horizontal`]: 8, [side]: 9 };

      expect(edgesOf(vertical, side)).toEqual({ top: 7, bottom: 7, start: 9, end: 9 });
      expect(edgesOf(horizontal, side)).toEqual({ top: 9, bottom: 9, start: 8, end: 8 });
    },
  );

  it('is nothing on every edge for a style that states none', () => {
    expect(edgesOf({ margin: 9 }, 'padding')).toEqual({ top: 0, bottom: 0, start: 0, end: 0 });
  });

  it('counts an edge that is not in px as none', () => {
    expect(edgesOf({ margin: '12%', marginTop: 4 }, 'margin')).toEqual({
      top: 4,
      bottom: 0,
      start: 0,
      end: 0,
    });
  });
});
