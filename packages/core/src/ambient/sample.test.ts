import { describe, expect, it } from 'vitest';
import { WHOLE_FRAME } from './frame';
import { paintFrame } from './frame.fixture';
import { sampleZones } from './sample';
import { edgeZones } from './zones';

const LEFT_AND_RIGHT = edgeZones({ across: 2, down: 1, depth: 0.25 }).slice(0, 2);

describe('sampleZones', () => {
  it('gives each zone the colour under it', () => {
    const frame = paintFrame(8, 8, (x) => (x < 4 ? [255, 0, 0] : [0, 0, 255]));

    const [left, right] = sampleZones(frame, WHOLE_FRAME, LEFT_AND_RIGHT);

    expect(left).toEqual([1, 0, 0]);
    expect(right).toEqual([0, 0, 1]);
  });

  it('averages in linear light, so black and white make a light grey', () => {
    const frame = paintFrame(8, 8, (x) => (x % 2 === 0 ? [0, 0, 0] : [255, 255, 255]));

    const [zone] = sampleZones(frame, WHOLE_FRAME, LEFT_AND_RIGHT);

    expect(zone?.[0]).toBeCloseTo(0.5);
  });

  it('leans toward the vivid pixels of a zone', () => {
    const frame = paintFrame(8, 8, (x) => (x === 0 ? [255, 0, 0] : [128, 128, 128]));

    const [zone] = sampleZones(frame, WHOLE_FRAME, LEFT_AND_RIGHT);
    const [r = 0, g = 0] = zone ?? [];

    expect(r - g).toBeGreaterThan(0.25);
  });

  it('samples inside the picture, not in the bars around it', () => {
    const frame = paintFrame(8, 8, (_, y) => (y < 2 ? [0, 0, 0] : [0, 255, 0]));

    const [zone] = sampleZones(frame, { x: 0, y: 0.25, w: 1, h: 0.75 }, LEFT_AND_RIGHT);

    expect(zone).toEqual([0, 1, 0]);
  });

  it('reads at least one pixel from a zone thinner than one', () => {
    const frame = paintFrame(4, 4, () => [255, 255, 255]);
    const thin = [{ edge: 'top' as const, rect: { x: 0, y: 0, w: 0.01, h: 0.01 } }];

    expect(sampleZones(frame, WHOLE_FRAME, thin)).toEqual([[1, 1, 1]]);
  });
});
