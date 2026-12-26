import { describe, expect, it } from 'vitest';
import {
  fractionOf,
  nearestThumb,
  placed,
  sameValues,
  snap,
  steppedBy,
  withThumbAt,
} from './slider-values';

const PERCENT = { min: 0, max: 100, step: 1 };
const UNIT = { min: 0, max: 1, step: 0.1 };

describe('snap', () => {
  it('rounds to the nearest step from the minimum', () => {
    expect(snap(37, { min: 0, max: 100, step: 5 })).toBe(35);
  });

  it('holds a value inside the range', () => {
    expect([snap(-4, PERCENT), snap(140, PERCENT)]).toEqual([0, 100]);
  });

  it('counts in ones when the step says nothing', () => {
    expect(snap(2.4, { min: 0, max: 10, step: 0 })).toBe(2);
  });

  it('lands on the step itself rather than a float beside it', () => {
    expect(snap(0.1 + 0.2, UNIT)).toBe(0.3);
  });

  it('keeps the decimals of a step written as an exponent', () => {
    expect(snap(3e-7, { min: 0, max: 1, step: 1e-7 })).toBe(3e-7);
  });

  it('never rounds past a maximum that is off the grid', () => {
    expect(snap(10, { min: 0, max: 10, step: 4 })).toBe(8);
  });
});

describe('placed', () => {
  it('draws the values in ascending order whatever order they came in', () => {
    expect(placed({ ...PERCENT, value: [70, 10, 20] })).toEqual([10, 20, 70]);
  });
});

describe('withThumbAt', () => {
  it('moves one thumb and leaves the others where they are', () => {
    expect(withThumbAt({ ...PERCENT, value: [10, 20, 70] }, 2, 64)).toEqual([10, 20, 64]);
  });

  it('stops a thumb at its neighbour so a range keeps its order', () => {
    expect(withThumbAt({ ...PERCENT, value: [25, 50] }, 0, 80)).toEqual([50, 50]);
  });

  it('changes nothing for a thumb the slider does not have', () => {
    expect(withThumbAt({ ...PERCENT, value: [25, 50] }, 4, 80)).toEqual([25, 50]);
  });
});

describe('steppedBy', () => {
  it('moves a thumb by whole steps', () => {
    expect(steppedBy({ ...UNIT, value: [0.3, 0.7] }, 1, -2)).toEqual([0.3, 0.5]);
  });

  it('changes nothing for a thumb the slider does not have', () => {
    expect(steppedBy({ ...PERCENT, value: [50] }, 1, 1)).toEqual([50]);
  });
});

describe('nearestThumb', () => {
  it('picks the thumb nearest the press', () => {
    expect(nearestThumb([10, 20, 70], 52)).toBe(2);
  });

  it('picks, of two thumbs in one place, the one that can move towards the press', () => {
    expect([nearestThumb([50, 50], 80), nearestThumb([50, 50], 20)]).toEqual([1, 0]);
  });
});

describe('fractionOf', () => {
  it('places a value along the track', () => {
    expect(fractionOf(25, { min: 0, max: 200, step: 1 })).toBe(0.125);
  });

  it('places everything at the start of a range with no length', () => {
    expect(fractionOf(5, { min: 5, max: 5, step: 1 })).toBe(0);
  });
});

describe('sameValues', () => {
  it('compares the values rather than the arrays', () => {
    expect([
      sameValues([1, 2], [1, 2]),
      sameValues([1, 2], [1, 3]),
      sameValues([1], [1, 1]),
    ]).toEqual([true, false, false]);
  });
});
