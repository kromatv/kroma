import { describe, expect, it } from 'vitest';
import { titleLine } from './title-line';

describe('a title as a person reads it', () => {
  it.each([
    [2021, 'Dune (2021)'],
    ['2021', 'Dune (2021)'],
    ['', 'Dune'],
    [null, 'Dune'],
  ])('with year %j is %s', (year, line) => {
    expect(titleLine({ title: 'Dune', year })).toBe(line);
  });
});
