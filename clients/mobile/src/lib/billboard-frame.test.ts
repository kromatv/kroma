import { describe, expect, it } from 'vitest';
import { billboardFrame } from './billboard-frame';

const phone = { room: 358, page: 390, windowHeight: 844, wide: false, hasBackdrop: true };

describe('the home billboard frame', () => {
  it('stands tall on an upright phone, over the backdrop', () => {
    expect(billboardFrame(phone)).toEqual({ width: 358, height: 430, art: 'backdrop' });
  });

  it('falls back to the poster for a title with no backdrop', () => {
    expect(billboardFrame({ ...phone, hasBackdrop: false })).toEqual({
      width: 358,
      height: 506,
      art: 'poster',
    });
  });

  it('turns 16:9 in a wide window', () => {
    const frame = billboardFrame({
      room: 1148,
      page: 1180,
      windowHeight: 820,
      wide: true,
      hasBackdrop: true,
    });

    expect(frame).toEqual({ width: 1080, height: 492, art: 'backdrop' });
  });

  it('turns 16:9 on a phone on its side, kept within the window height', () => {
    const frame = billboardFrame({
      room: 812,
      page: 844,
      windowHeight: 390,
      wide: false,
      hasBackdrop: true,
    });

    expect(frame).toEqual({ width: 812, height: 234, art: 'backdrop' });
  });
});
