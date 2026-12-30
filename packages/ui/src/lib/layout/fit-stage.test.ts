import { describe, expect, it } from 'vitest';
import { CANVAS } from '#ui/core/tokens/layout';
import { fitStage } from './fit-stage';

describe('fitStage', () => {
  it('is the design canvas, untouched, on a 1080p television', () => {
    expect(fitStage(CANVAS.width, CANVAS.height)).toEqual({
      scale: 1,
      width: CANVAS.width,
      height: CANVAS.height,
    });
  });

  it('draws the design at 2x on a 4K panel rather than twice as many columns', () => {
    expect(fitStage(3840, 2160)).toEqual({ scale: 2, width: CANVAS.width, height: CANVAS.height });
  });

  it('hands a wider-than-16:9 window the extra width as canvas', () => {
    const fit = fitStage(2560, 1080);
    expect(fit.scale).toBe(1);
    expect(fit.width).toBe(2560);
  });

  it('hands a taller-than-16:9 window the extra height as canvas', () => {
    const fit = fitStage(1280, 800);
    expect(fit.width).toBe(CANVAS.width);
    expect(fit.height).toBe(1200);
  });

  it('scales down rather than narrowing past the floor', () => {
    const fit = fitStage(1310, 790);
    expect(fit.width).toBe(CANVAS.width);
    expect(fit.scale).toBeCloseTo(1310 / CANVAS.width, 6);
  });

  it('holds the floor on a portrait window too', () => {
    const fit = fitStage(800, 1280);
    expect(fit.width).toBe(CANVAS.width);
    expect(fit.scale).toBeCloseTo(800 / CANVAS.width, 6);
  });

  it('fills the window, whatever its shape', () => {
    const windows: [number, number][] = [
      [1280, 800],
      [1366, 768],
      [1920, 1080],
      [2560, 1080],
      [3440, 1440],
      [800, 1280],
      [640, 480],
    ];
    for (const [w, h] of windows) {
      const fit = fitStage(w, h);
      expect(Math.abs(fit.width * fit.scale - w)).toBeLessThanOrEqual(1);
      expect(Math.abs(fit.height * fit.scale - h)).toBeLessThanOrEqual(1);
      expect(fit.height).toBeGreaterThanOrEqual(CANVAS.height);
    }
  });

  it('falls back to the design canvas for a window with no size yet', () => {
    expect(fitStage(0, 0)).toEqual({ scale: 1, width: CANVAS.width, height: CANVAS.height });
  });
});
