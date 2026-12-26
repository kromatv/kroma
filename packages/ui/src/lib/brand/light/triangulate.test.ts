import { describe, expect, it } from 'vitest';
import { outlinesOf, type Point, turnOf } from './outline';
import { leftward, rightward, trianglesOf } from './triangulate';

const FRAME = 'M0 0 H10 V10 H0 Z M3 3 L7 3 L7 7 L3 7 Z';

function surfaceOf(points: readonly Point[], corners: readonly number[]): number {
  return corners.reduce((sum, _, i) => {
    const three = corners.slice(i, i + 3).map((corner): Point => points[corner] ?? [0, 0]);
    return i % 3 === 0 ? sum + turnOf(three) / 2 : sum;
  }, 0);
}

describe('the lines of a drawing', () => {
  it('are its points in order, without the one that closes it', () => {
    const [outer, hole] = outlinesOf(FRAME.replace('Z', 'L0 0 Z'));

    expect(outer).toEqual([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]);
    expect(hole).toHaveLength(4);
  });

  it('follow its curves, one after the other', () => {
    const [line = []] = outlinesOf('M0 0 C0 5 5 10 10 10 15 10 20 5 20 0 Z');

    expect(line).toContainEqual([10, 10]);
    expect(line).toContainEqual([20, 0]);
    expect(Math.max(...line.map(([, y]) => y))).toBe(10);
  });
});

describe('the triangles of a shape', () => {
  it('fill it and leave its hole free', () => {
    const [outer = [], hole = []] = outlinesOf(FRAME);
    const lines = [leftward(outer), rightward(hole)];

    const corners = trianglesOf(lines);

    expect(surfaceOf(lines.flat(), corners)).toBeCloseTo(100 - 16);
  });

  it('fill one that turns back into itself', () => {
    const [line = []] = outlinesOf('M0 0 L10 0 L10 10 L5 2 L0 10 Z');
    const lines = [leftward(line)];

    expect(surfaceOf(lines.flat(), trianglesOf(lines))).toBeCloseTo(60);
  });

  it('do not mind which way the drawing went', () => {
    const [line = []] = outlinesOf('M0 0 V10 H10 V0 Z');

    expect(turnOf(line)).toBeLessThan(0);
    expect(turnOf(leftward(line))).toBeGreaterThan(0);
    expect(turnOf(rightward(line))).toBeLessThan(0);
  });
});
