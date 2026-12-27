import { describe, expect, it } from 'vitest';
import { linearOf, luminance } from './color';
import { WHOLE_FRAME } from './frame';
import { paintFrame } from './frame.fixture';
import { sampleZones } from './sample';
import { edgeZones } from './zones';

const LEFT_AND_RIGHT = edgeZones({ across: 2, down: 1, depth: 0.25 }).slice(0, 2);

function expectColor(zone: readonly number[] | undefined, expected: readonly number[]) {
  expected.forEach((channel, i) => expect(zone?.[i]).toBeCloseTo(channel));
}

describe('sampleZones', () => {
  it('gives each zone the colour under it', () => {
    const frame = paintFrame(8, 8, (x) => (x < 4 ? [255, 0, 0] : [0, 0, 255]));

    const [left, right] = sampleZones(frame, WHOLE_FRAME, LEFT_AND_RIGHT);

    expectColor(left, [1, 0, 0]);
    expectColor(right, [0, 0, 1]);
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

  it('keeps the light level of the zone while leaning toward its vivid pixels', () => {
    const frame = paintFrame(8, 8, (x) => (x === 0 ? [255, 0, 0] : [0, 0, 0]));

    const [zone] = sampleZones(frame, WHOLE_FRAME, LEFT_AND_RIGHT);

    expectColor(zone, [0.25, 0, 0]);
  });

  it('samples inside the picture, not in the bars around it', () => {
    const frame = paintFrame(8, 8, (_, y) => (y < 2 ? [0, 0, 0] : [0, 255, 0]));

    const [zone] = sampleZones(frame, { x: 0, y: 0.25, w: 1, h: 0.75 }, LEFT_AND_RIGHT);

    expectColor(zone, [0, 1, 0]);
  });

  it('takes the pixels a short frame lacks for black', () => {
    const frame = paintFrame(8, 8, () => [255, 0, 0]);
    const short = { ...frame, data: frame.data.subarray(0, 4 * 8) };

    const [zone] = sampleZones(short, WHOLE_FRAME, LEFT_AND_RIGHT);

    expectColor(zone, [0.5, 0, 0]);
  });

  it('reads at least one pixel from a zone thinner than one', () => {
    const frame = paintFrame(4, 4, () => [255, 255, 255]);
    const thin = [{ edge: 'top' as const, rect: { x: 0, y: 0, w: 0.01, h: 0.01 } }];

    expectColor(sampleZones(frame, WHOLE_FRAME, thin)[0], [1, 1, 1]);
  });

  it('reads the one pixel a small zone of an inner picture stands on', () => {
    const frame = paintFrame(16, 8, (x, y) => [x * 15, y * 20, 200 - x * 5]);
    const inner = { x: 0.25, y: 0.25, w: 0.5, h: 0.5 };
    const zone = { edge: 'top' as const, rect: { x: 0.5, y: 0.5, w: 0.125, h: 0.25 } };

    expectColor(sampleZones(frame, inner, [zone])[0], [120, 80, 160].map(linearOf));
  });

  it('reads the last pixel for a zone that starts on the far corner', () => {
    const frame = paintFrame(8, 4, (x, y) => (x === 7 && y === 3 ? [255, 255, 255] : [0, 0, 0]));
    const corner = [{ edge: 'top' as const, rect: { x: 1, y: 1, w: 0.1, h: 0.1 } }];

    expectColor(sampleZones(frame, WHOLE_FRAME, corner)[0], [1, 1, 1]);
  });

  it('counts a fully vivid pixel five times in the hue, and once in the light', () => {
    const frame = paintFrame(2, 1, (x) => (x === 0 ? [255, 0, 0] : [255, 255, 255]));
    const whole = [{ edge: 'top' as const, rect: WHOLE_FRAME }];
    const red = luminance([1, 0, 0]);
    const scale = (red + 1) / 2 / ((5 * red + 1) / 6);

    expectColor(sampleZones(frame, WHOLE_FRAME, whole)[0], [scale, scale / 6, scale / 6]);
  });
});
