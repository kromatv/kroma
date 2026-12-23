import { describe, expect, it } from 'vitest';
import { editDistance } from './edit-distance';

describe('editDistance', () => {
  it.each([
    ['modules', 'modules', 0],
    ['modles', 'modules', 1],
    ['moduules', 'modules', 1],
    ['modulez', 'modules', 1],
    ['nodules', 'modules', 1],
    ['', 'mod', 3],
    ['mod', '', 3],
    ['kitten', 'sitting', 3],
  ])('counts the letters to change from %s to %s', (a, b, distance) => {
    expect(editDistance(a, b)).toBe(distance);
  });

  it.each([
    ['ab', 'ba', 1],
    ['modlues', 'modules', 1],
    ['resaeu', 'reseau', 1],
    ['bibilotheuqe', 'bibliotheque', 2],
  ])('counts two neighbours swapped in %s as one change', (a, b, distance) => {
    expect(editDistance(a, b)).toBe(distance);
  });

  it('does not count a letter moved further away as a swap', () => {
    expect(editDistance('abc', 'cba')).toBe(2);
    expect(editDistance('ca', 'abc')).toBe(3);
  });
});
