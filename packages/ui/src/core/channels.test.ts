import { describe, expect, it } from 'vitest';
import { channelsOf, isLight } from './channels';

describe('the channels of a colour', () => {
  it('reads hex and rgb alike, whatever alpha they carry', () => {
    expect(channelsOf('#F4B642')).toEqual([244, 182, 66]);
    expect(channelsOf('#F4B64280')).toEqual([244, 182, 66]);
    expect(channelsOf('rgb(10, 10, 12)')).toEqual([10, 10, 12]);
    expect(channelsOf('rgba(10, 10, 12, 0.7)')).toEqual([10, 10, 12]);
  });

  it('is null for a colour that names no paint', () => {
    expect(channelsOf('transparent')).toBeNull();
    expect(channelsOf('var(--kroma-bg)')).toBeNull();
  });

  it('tells a ground for dark ink from one for light ink', () => {
    expect(isLight([247, 245, 241])).toBe(true);
    expect(isLight([10, 10, 12])).toBe(false);
    expect(isLight([130, 130, 132])).toBe(false);
  });
});
