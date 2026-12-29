// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest';
import { fitStage } from '@kromatv/ui/kit';
import { installStage, STAGE_H, STAGE_W } from './stage';

function resizeTo(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
}

const scale = () => Number(document.documentElement.style.getPropertyValue('--kroma-stage-scale'));
const width = () =>
  Number.parseFloat(document.documentElement.style.getPropertyValue('--kroma-stage-width'));
const height = () =>
  Number.parseFloat(document.documentElement.style.getPropertyValue('--kroma-stage-height'));

const css = () => [...document.head.querySelectorAll('style')].at(-1)?.textContent ?? '';

beforeEach(() => {
  const before = new Set(document.head.children);
  document.documentElement.style.cssText = '';
  resizeTo(STAGE_W, STAGE_H);
  return () => {
    for (const added of [...document.head.children].filter((child) => !before.has(child))) {
      added.remove();
    }
  };
});

describe('fitting the canvas', () => {
  it('is the design canvas, 1:1, on a 1080p window', () => {
    installStage();
    expect(scale()).toBe(1);
    expect(width()).toBe(STAGE_W);
  });

  it('hands a window wider than 16:9 the extra width instead of a pillarbox', () => {
    resizeTo(2560, 1080);
    installStage();
    expect(scale()).toBeCloseTo(1, 6);
    expect(width()).toBe(2560);
  });

  it('scales a narrower window down instead of clipping its chrome', () => {
    resizeTo(1400, 900);
    installStage();
    expect(width()).toBe(STAGE_W);
    expect(scale()).toBeCloseTo(1400 / STAGE_W, 6);
  });

  it('hands a window taller than 16:9 the extra height instead of a letterbox', () => {
    resizeTo(1280, 800);
    installStage();
    expect(width()).toBe(STAGE_W);
    expect(height()).toBe(1200);
  });

  it('covers the window exactly', () => {
    for (const [w, h] of [
      [1024, 768],
      [1280, 720],
      [1440, 900],
      [1920, 1080],
      [2560, 1080],
      [3440, 1440],
      [600, 900],
    ] as Array<[number, number]>) {
      resizeTo(w, h);
      installStage();
      expect(Math.abs(width() * scale() - w)).toBeLessThanOrEqual(1);
      expect(Math.abs(height() * scale() - h)).toBeLessThanOrEqual(1);
    }
  });

  it('refits when the window is resized', () => {
    installStage();
    resizeTo(960, 540);
    window.dispatchEvent(new Event('resize'));
    const fit = fitStage(960, 540);
    expect(scale()).toBeCloseTo(fit.scale, 6);
    expect(width()).toBe(fit.width);
    expect(height()).toBe(fit.height);
  });
});

describe('the stage box', () => {
  it('is as large as the fit says, and scales from the centre', () => {
    installStage();
    expect(css()).toContain('height: var(--kroma-stage-height');
    expect(css()).toContain('width: var(--kroma-stage-width');
    expect(css()).toContain('transform-origin: center center');
  });

  it('falls back to the design size before the first fit is written', () => {
    installStage();
    expect(css()).toContain(`var(--kroma-stage-width, ${STAGE_W}px)`);
    expect(css()).toContain(`var(--kroma-stage-height, ${STAGE_H}px)`);
  });

  it('makes #root the containing block for the app’s fixed layers', () => {
    installStage();
    expect(css()).toContain('scale(var(--kroma-stage-scale, 1))');
  });

  it('paints the page, since nothing renders behind a browser', () => {
    installStage();
    expect(css()).toContain('var(--kroma-bg, #0a0a0c)');
    expect(css()).not.toContain('background: transparent');
  });

  it('stops the page itself scrolling', () => {
    installStage();
    expect(css()).toMatch(/html, body \{[^}]*overflow: hidden/);
  });
});
