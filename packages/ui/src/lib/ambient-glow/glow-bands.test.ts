import { WHOLE_FRAME } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { glowScene } from './glow-bands';

const PORTRAIT = { width: 900, height: 1600 };
const WIDE = { width: 1920, height: 1080 };

describe('glowScene', () => {
  it('lights above and below a film fitted into a portrait window', () => {
    const scene = glowScene(PORTRAIT, 16 / 9, WHOLE_FRAME);

    expect(scene.picture).toEqual({ left: 0, top: 546.875, width: 900, height: 506.25 });
    expect(scene.bands.map((band) => band.edge)).toEqual(['top', 'bottom']);
    expect(scene.bands[1]?.box).toEqual({ left: 0, top: 1053.125, width: 900, height: 546.875 });
  });

  it('lights beside a narrow film', () => {
    const scene = glowScene(WIDE, 4 / 3, WHOLE_FRAME);

    expect(scene.bands.map((band) => band.edge)).toEqual(['left', 'right']);
    expect(scene.bands[0]?.box).toEqual({ left: 0, top: 0, width: 240, height: 1080 });
  });

  it('lights the bars burned into a film that fills the window', () => {
    const scene = glowScene(WIDE, 16 / 9, { x: 0, y: 0.125, w: 1, h: 0.75 });

    expect(scene.bands.map((band) => band.edge)).toEqual(['top', 'bottom']);
    expect(scene.bands[0]?.box.height).toBe(135);
  });

  it('has nothing to light when the picture fills the stage', () => {
    expect(glowScene(WIDE, 16 / 9, WHOLE_FRAME).bands).toEqual([]);
  });

  it('leaves a sliver too thin to light', () => {
    expect(glowScene(WIDE, 1.8, WHOLE_FRAME).bands).toEqual([]);
  });

  it('takes the picture to fill the stage until the film says its shape', () => {
    expect(glowScene(PORTRAIT, undefined, WHOLE_FRAME).bands).toEqual([]);
  });
});
