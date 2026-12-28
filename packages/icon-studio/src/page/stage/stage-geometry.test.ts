import { expect, it } from 'vitest';
import { BELL, designOf } from '../../design/icon-design.fixture';
import { around, frameOf, moved, resized, turned } from './stage-geometry';

it('drags the glyph by whole units, and holds it to the middle', () => {
  expect(moved({ x: 0, y: 40 }, { x: 25.4, y: -35 })).toEqual({ x: 25, y: 0 });
  expect(moved({ x: 0, y: 0 }, { x: -10, y: 9.9 })).toEqual({ x: -10, y: 0 });
});

it('frames the glyph by its own proportions', () => {
  const wide = { ...BELL, box: [0, 0, 40, 20] } satisfies typeof BELL;

  expect(frameOf(designOf({ glyph: wide, size: 0.5, x: 10, y: -20 }))).toEqual({
    left: 138,
    top: 172,
    width: 256,
    height: 128,
  });
});

it('resizes by how far the corner now is from the centre, within the limits', () => {
  const corner = { x: 60, y: 80 };

  expect(resized(0.5, corner, { x: 60, y: 80 })).toBe(1);
  expect(resized(0.5, corner, { x: 600, y: 800 })).toBe(1.5);
  expect(resized(0.5, corner, { x: -60, y: -80 })).toBe(0.05);
  expect(resized(0.5, corner, { x: 6, y: 8 })).toBe(0.55);
});

it.each([
  [0, { x: 100, y: 100 }, 90],
  [0, { x: 100, y: 97 }, 90],
  [0, { x: 100, y: 90 }, 84],
  [0, { x: 20, y: 0 }, 11],
  [0, { x: 2, y: 0 }, 0],
  [0, { x: -2, y: 0 }, 0],
  [170, { x: 100, y: 100 }, -100],
  [-170, { x: -100, y: 100 }, 100],
])('turns from %i by a knob dragged %j to %i', (turn, by, expected) => {
  expect(turned(turn, { x: 0, y: -100 }, by)).toBe(expected);
});

it('carries a point round the centre', () => {
  const { x, y } = around({ x: 30, y: 40 }, 60);

  expect(x).toBeCloseTo(-19.641);
  expect(y).toBeCloseTo(45.981);
});
