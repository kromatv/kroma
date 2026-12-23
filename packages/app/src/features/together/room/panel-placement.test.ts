import { describe, expect, it } from 'vitest';
import {
  dockStyles,
  panelPlacement,
  pictureWidth,
  SHUT_DOCK,
} from '#app/features/together/room/panel-placement';

describe('where the room panel goes', () => {
  it('docks beside the picture at 360 px in a wide window', () => {
    expect(panelPlacement({ width: 1440, height: 900 })).toEqual({ beside: true, panelWidth: 360 });
  });

  it('docks beside the picture at 360 px from 900 px wide, standing up or not', () => {
    expect(panelPlacement({ width: 900, height: 1200 })).toEqual({ beside: true, panelWidth: 360 });
  });

  it('docks beside the picture at 300 px on a phone lying on its side', () => {
    expect(panelPlacement({ width: 844, height: 390 })).toEqual({ beside: true, panelWidth: 300 });
  });

  it('goes under a 16:9 picture in a window standing up', () => {
    expect(panelPlacement({ width: 390, height: 844 })).toEqual({
      beside: false,
      pictureHeight: 219,
    });
  });

  it('goes under the picture in a square window', () => {
    expect(panelPlacement({ width: 600, height: 600 }).beside).toBe(false);
  });
});

describe('how wide the picture is', () => {
  const upright = { width: 390, height: 844 };
  const sideways = { width: 844, height: 390 };

  it('is the whole window while the panel is shut', () => {
    expect(pictureWidth(sideways, { open: false })).toBe(844);
  });

  it('is what the panel beside it leaves', () => {
    expect(pictureWidth(sideways, { open: true })).toBe(544);
  });

  it('is the whole window over a panel under it', () => {
    expect(pictureWidth(upright, { open: true })).toBe(390);
  });
});

describe('the styles of a docked room panel', () => {
  it('leaves the picture the whole stage while the panel is shut', () => {
    expect(SHUT_DOCK).toEqual({
      picture: { flex: 1, minWidth: 0, minHeight: 0 },
      panel: null,
    });
  });

  it('gives the panel its width beside a picture that takes the rest', () => {
    expect(dockStyles({ beside: true, panelWidth: 360 })).toEqual({
      picture: { flex: 1, minWidth: 0, minHeight: 0 },
      panel: { width: 360 },
    });
  });

  it('gives the picture its height above a panel that takes the rest', () => {
    expect(dockStyles({ beside: false, pictureHeight: 219 })).toEqual({
      picture: { height: 219 },
      panel: { flex: 1, minWidth: 0, minHeight: 0 },
    });
  });
});
