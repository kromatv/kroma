import { describe, expect, it } from 'vitest';
import { SURFACE_WIDTH } from '#ui/lib/surface-shell';
import { sheetFrame } from './drawer-frame';

const window = { width: 1920, height: 1080, scale: 1, fontScale: 1 };

const at = { width: 'md', height: undefined, full: false, inset: 0, window } as const;

describe('the frame of a top or bottom sheet', () => {
  it('takes the height it asks for', () => {
    expect(sheetFrame({ ...at, side: 'bottom', height: 320 }).height).toBe(320);
  });

  it('holds a taller sheet under the window, with room left to see the page', () => {
    expect(sheetFrame({ ...at, side: 'top', height: 5000 }).height).toBe(984);
  });

  it('is as tall as its content when it asks for no height', () => {
    expect(sheetFrame({ ...at, side: 'bottom' })).toMatchObject({
      height: undefined,
      maxHeight: 984,
      fills: false,
    });
  });

  it('travels the window height to leave the screen', () => {
    expect(sheetFrame({ ...at, side: 'bottom' }).distance).toBe(1080);
  });

  it('leaves no room below zero in a window shorter than the margin', () => {
    const short = { ...window, height: 40 };

    expect(sheetFrame({ ...at, side: 'bottom', height: 320, window: short }).height).toBe(0);
  });
});

describe('the frame of a side sheet', () => {
  it('is its step on the ladder, the whole height of the window', () => {
    expect(sheetFrame({ ...at, side: 'start', width: 'sm' })).toMatchObject({
      width: SURFACE_WIDTH.sm,
      fills: true,
      maxHeight: undefined,
    });
  });

  it('takes the whole window under its full-screen width', () => {
    expect(sheetFrame({ ...at, side: 'end', full: true }).width).toBe(1920);
  });
});
