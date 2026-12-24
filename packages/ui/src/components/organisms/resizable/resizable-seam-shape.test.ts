import { describe, expect, it } from 'vitest';
import { grabBox, gripBox, HANDLE_THICKNESS, stripBox } from './resizable-seam-shape';

describe('the boxes of a seam', () => {
  it('gives a panel seam a gutter across the way the group runs', () => {
    expect(grabBox('panel', 'horizontal')).toEqual({ w: HANDLE_THICKNESS });
    expect(grabBox('panel', 'vertical')).toEqual({ h: HANDLE_THICKNESS });
  });

  it('puts a column seam over the end of its header', () => {
    expect(grabBox('column', 'horizontal')).toMatchObject({ absolute: true, end: 0 });
  });

  it('runs the strip the length of the seam', () => {
    expect(stripBox('horizontal', 2)).toEqual({ absolute: true, top: 0, bottom: 0, w: 2 });
    expect(stripBox('vertical', 2)).toEqual({ absolute: true, start: 0, end: 0, h: 2 });
  });

  it('turns the grip with the seam', () => {
    const upright = gripBox('horizontal');

    expect(upright.h).toBeGreaterThan(upright.w);
    expect(gripBox('vertical')).toEqual({ w: upright.h, h: upright.w });
  });
});
