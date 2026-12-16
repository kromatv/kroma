import { describe, expect, it } from 'vitest';
import { billboardFrame } from './billboard-frame';

const phone = { page: 390, windowHeight: 844, hasBackdrop: true };

describe('the home billboard frame', () => {
  it('stands tall on an upright phone, over the backdrop', () => {
    expect(billboardFrame(phone)).toEqual({
      maxWidth: 480,
      aspectRatio: 1 / 1.2,
      maxHeight: 506,
      art: 'backdrop',
    });
  });

  it('falls back to the poster for a title with no backdrop', () => {
    expect(billboardFrame({ ...phone, hasBackdrop: false })).toMatchObject({
      aspectRatio: 1 / 1.42,
      art: 'poster',
    });
  });

  it('turns 16:9 on a wide page', () => {
    expect(billboardFrame({ page: 1180, windowHeight: 820, hasBackdrop: false })).toEqual({
      maxWidth: 1080,
      aspectRatio: 1 / 0.56,
      maxHeight: 492,
      art: 'backdrop',
    });
  });

  it('turns 16:9 on a phone on its side, kept within the window height', () => {
    expect(billboardFrame({ page: 667, windowHeight: 375, hasBackdrop: true })).toMatchObject({
      aspectRatio: 1 / 0.56,
      maxHeight: 225,
    });
  });
});
