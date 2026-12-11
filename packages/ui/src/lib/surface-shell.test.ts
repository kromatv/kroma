import { describe, expect, it } from 'vitest';
import { DIALOG_PAD, dialogPad, surfaceFrame, surfaceGutter } from './surface-shell';

describe('the frame a floating surface keeps', () => {
  it('spends a desk gutter on a window that has the width for one', () => {
    expect(dialogPad(1440)).toBe(DIALOG_PAD);
    expect(surfaceGutter(1440)).toBe(64);
  });

  it('leaves a phone held upright the column rather than the frame', () => {
    const phone = 390;

    expect(dialogPad(phone)).toBeLessThan(DIALOG_PAD);
    expect(phone - surfaceGutter(phone) * 2 - dialogPad(phone) * 2).toBeGreaterThan(300);
  });

  it('steps at the same width on both, so a panel never pads wide in a narrow frame', () => {
    expect(dialogPad(599)).toBe(dialogPad(390));
    expect(surfaceGutter(599)).toBe(surfaceGutter(390));
    expect(dialogPad(600)).toBe(DIALOG_PAD);
    expect(surfaceGutter(600)).toBe(64);
  });
});

describe('the frame of a surface on a phone with system bars', () => {
  it('adds the insets the device reports to the gutter on each edge', () => {
    expect(surfaceFrame(390, { top: 54, right: 0, bottom: 34, left: 0 })).toEqual({
      pt: 70,
      pb: 50,
      px: 16,
    });
  });

  it('frames both sides by the wider side inset, so a turned phone stays centred', () => {
    expect(surfaceFrame(844, { top: 0, right: 47, bottom: 21, left: 47 }).px).toBe(111);
  });
});
