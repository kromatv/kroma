import { describe, expect, it } from 'vitest';
import { KROMA_LIGHT } from '#ui/core';
import { createStyleRuntime } from '#ui/core/style-runtime';
import { glassWash, isPlainEdge, lensWash } from './glass-wash';

const DARK = { kind: 'pane', scope: createStyleRuntime({ ground: 'dark' }) } as const;
const LIGHT = { kind: 'pane', scope: createStyleRuntime({ theme: KROMA_LIGHT }) } as const;

describe('the wash of a glass', () => {
  it('is the theme ground for a surface that paints no fill', () => {
    expect(glassWash('transparent', DARK)).toEqual({
      wash: 'rgba(18, 18, 22, 0.55)',
      tint: 'dark',
    });
    expect(glassWash(undefined, DARK)).toEqual(glassWash('transparent', DARK));
  });

  it('is black on a theme whose ground is no colour it can read', () => {
    const colors = { ...KROMA_LIGHT.colors, surface1: 'Canvas' };
    const scope = createStyleRuntime({ theme: { ...KROMA_LIGHT, colors } });

    expect(glassWash('transparent', { kind: 'pane', scope }).wash).toBe('rgba(0, 0, 0, 0.55)');
  });

  it('is a pure white on paper, for dark ink, though the ground there is an off-white', () => {
    expect(glassWash('transparent', LIGHT)).toEqual({
      wash: 'rgba(255, 255, 255, 0.55)',
      tint: 'light',
    });
  });

  it('is heavier on the clear glass of a bar on paper, and only there', () => {
    expect(glassWash('transparent', { ...LIGHT, kind: 'bar' }).wash).toBe(
      'rgba(255, 255, 255, 0.7)',
    );
    expect(glassWash('transparent', { ...DARK, kind: 'bar' }).wash).toBe('rgba(18, 18, 22, 0.55)');
  });

  it('tops a light fill up with the ground', () => {
    expect(glassWash('rgba(242, 180, 66, 0.11)', DARK).wash).toBe('rgba(63, 50, 31, 0.55)');
  });

  it('thins a heavy fill, which keeps its own colour on any ground', () => {
    const thinned = { wash: 'rgba(10, 10, 12, 0.55)', tint: 'dark' };

    expect(glassWash('rgba(10, 10, 12, 0.7)', DARK)).toEqual(thinned);
    expect(glassWash('rgba(10, 10, 12, 0.7)', LIGHT)).toEqual(thinned);
  });

  it('stays as solid as a fill that hides what is behind it', () => {
    expect(glassWash('#F4B642', DARK)).toEqual({ wash: 'rgba(244, 182, 66, 1)', tint: 'light' });
    expect(glassWash('rgba(255, 255, 255, 0.9)', DARK).wash).toBe('rgba(255, 255, 255, 0.9)');
  });
});

describe('the wash of a lens', () => {
  it('is the fill it was given, however thin', () => {
    expect(lensWash('rgba(255, 255, 255, 0.12)', DARK)).toEqual({
      wash: 'rgba(255, 255, 255, 0.12)',
      tint: 'dark',
    });
    expect(lensWash('rgba(10, 10, 12, 0.12)', LIGHT).tint).toBe('light');
  });

  it('reads as light once its colour covers the ground', () => {
    expect(lensWash('rgba(244, 182, 66, 0.8)', DARK).tint).toBe('light');
  });

  it('is nothing at all for a surface that paints no fill', () => {
    expect(lensWash('transparent', DARK)).toEqual({ wash: 'rgba(18, 18, 22, 0)', tint: 'dark' });
  });
});

describe('an edge drawn on a glass', () => {
  it('is plain when it is a hairline of the ink', () => {
    expect(isPlainEdge('rgba(255, 255, 255, 0.14)')).toBe(true);
    expect(isPlainEdge('rgba(10, 10, 12, 0.2)')).toBe(true);
    expect(isPlainEdge('transparent')).toBe(true);
    expect(isPlainEdge('rgb(100, 100, 124)')).toBe(true);
  });

  it('is not when it says something in colour', () => {
    expect(isPlainEdge('#E8536A')).toBe(false);
    expect(isPlainEdge('rgb(100, 100, 125)')).toBe(false);
    expect(isPlainEdge('rgba(242, 180, 66, 0.45)')).toBe(false);
  });
});
