import { expect, it } from 'vitest';
import { angleOf, inksOf, vectorOf } from './ground';

it.each([
  [0, { x1: 0.5, y1: 1, x2: 0.5, y2: 0 }],
  [90, { x1: 0, y1: 0.5, x2: 1, y2: 0.5 }],
  [180, { x1: 0.5, y1: 0, x2: 0.5, y2: 1 }],
])('draws %i degrees as CSS does', (angle, ends) => {
  const vector = vectorOf(angle);

  expect(vector.x1).toBeCloseTo(ends.x1);
  expect(vector.y1).toBeCloseTo(ends.y1);
  expect(vector.x2).toBeCloseTo(ends.x2);
  expect(vector.y2).toBeCloseTo(ends.y2);
});

it.each([0, 45, 90, 135, 200, 315])('finds %i degrees again from the two ends', (angle) => {
  expect(angleOf(vectorOf(angle))).toBe(angle);
});

it('lists the colours in the order they are painted', () => {
  const stops = [
    { ink: '#000000', at: 1 },
    { ink: '#FFFFFF', at: 0 },
  ];

  expect(inksOf({ kind: 'linear', stops, angle: 0 })).toEqual(['#FFFFFF', '#000000']);
  expect(inksOf({ kind: 'plain', ink: '#DC2626' })).toEqual(['#DC2626']);
});
