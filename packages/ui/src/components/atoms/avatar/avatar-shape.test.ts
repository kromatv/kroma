import { describe, expect, it } from 'vitest';
import { shapeOf } from './avatar-shape';

describe('shapeOf', () => {
  it('rounds the square of the design to a whole pixel', () => {
    expect(shapeOf({ size: 45, circle: false }).corner).toBe(7);
  });

  it('keeps one roundness the same share of any size', () => {
    expect(shapeOf({ size: 48, roundness: 0.25, circle: false }).corner).toBe(12);
    expect(shapeOf({ size: 160, roundness: 0.25, circle: false }).corner).toBe(40);
  });

  it('is a circle when asked, or once the roundness reaches half the size', () => {
    expect(shapeOf({ size: 96, roundness: 0, circle: true }).corner).toBe('circle');
    expect(shapeOf({ size: 96, roundness: 0.5, circle: false }).corner).toBe('circle');
    expect(shapeOf({ size: 96, roundness: 4, circle: false }).corner).toBe('circle');
  });

  it('is square under zero, and the square of the design for a roundness that is no number', () => {
    expect(shapeOf({ size: 100, roundness: -1, circle: false }).corner).toBe(0);
    expect(shapeOf({ size: 100, roundness: Number.NaN, circle: false }).corner).toBe(16);
  });

  it('brings the badge in as the corner gets rounder', () => {
    expect(shapeOf({ size: 96, roundness: 0, circle: false }).badgeInset).toBe(8);
    expect(shapeOf({ size: 96, circle: true }).badgeInset).toBe(14);
  });
});
