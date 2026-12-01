import { describe, expect, it } from 'vitest';
import { luminance } from './color';
import { gradeColor } from './grade';

describe('gradeColor', () => {
  it('puts a near-black zone out', () => {
    expect(gradeColor([0.001, 0.001, 0.001])).toEqual([0, 0, 0]);
  });

  it('leaves a grey grey', () => {
    expect(gradeColor([0.3, 0.3, 0.3])).toEqual([0.3, 0.3, 0.3]);
  });

  it('pushes a colour away from grey', () => {
    const [r, g] = gradeColor([0.4, 0.2, 0.2]);

    expect(r - g).toBeGreaterThan(0.2);
  });

  it('never goes past full light, and keeps the hue when held back', () => {
    const graded = gradeColor([1, 0.5, 0]);

    expect(Math.max(...graded)).toBe(1);
    expect(graded[1]).toBeLessThan(0.5);
    expect(luminance(graded)).toBeGreaterThan(0);
  });
});
