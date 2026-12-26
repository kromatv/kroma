import { describe, expect, it } from 'vitest';
import { DEFAULT_STYLE_SCOPE } from '#ui/core';
import { SURFACE_WIDTH } from '#ui/lib/surface/surface-shell';
import { edgeOf, safeEdgeOf, sheetFrame } from './drawer-frame';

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

describe('the edge of a floating sheet', () => {
  it('is a card, as tall as the window on a side only', () => {
    const heights = (['end', 'bottom'] as const).map(
      (side) => edgeOf(side, 16, DEFAULT_STYLE_SCOPE).height,
    );

    expect(heights).toEqual(['100%', undefined]);
  });
});

describe("the room a sheet leaves for a phone's own bars", () => {
  const insets = { top: 54, right: 0, bottom: 34, left: 0 };

  it('leaves a floating card to the frame it already keeps', () => {
    expect(
      safeEdgeOf({ side: 'end', inset: 16, insets, keyboard: 0 }, DEFAULT_STYLE_SCOPE),
    ).toBeNull();
  });

  it('clears only the bar a top sheet touches', () => {
    expect(
      safeEdgeOf({ side: 'top', inset: 0, insets, keyboard: 0 }, DEFAULT_STYLE_SCOPE),
    ).toMatchObject({ paddingTop: 54, paddingBottom: 0 });
  });
});

describe('the room a sheet leaves for the keyboard', () => {
  const insets = { top: 54, right: 0, bottom: 34, left: 0 };

  it('lifts the bands of a bottom sheet above the keyboard', () => {
    expect(
      safeEdgeOf({ side: 'bottom', inset: 0, insets, keyboard: 336 }, DEFAULT_STYLE_SCOPE),
    ).toMatchObject({ paddingTop: 0, paddingBottom: 336 });
  });

  it('still clears the home indicator under a keyboard shorter than it', () => {
    expect(
      safeEdgeOf({ side: 'end', inset: 0, insets, keyboard: 20 }, DEFAULT_STYLE_SCOPE),
    ).toMatchObject({ paddingTop: 54, paddingBottom: 34 });
  });

  it('lifts a floating card by what its own gap leaves of the keyboard', () => {
    expect(
      safeEdgeOf({ side: 'bottom', inset: 16, insets, keyboard: 336 }, DEFAULT_STYLE_SCOPE),
    ).toMatchObject({ paddingTop: 0, paddingBottom: 320 });
  });

  it('leaves a top sheet hanging where it is', () => {
    expect(
      safeEdgeOf({ side: 'top', inset: 0, insets, keyboard: 336 }, DEFAULT_STYLE_SCOPE),
    ).toMatchObject({ paddingBottom: 0 });
  });
});
