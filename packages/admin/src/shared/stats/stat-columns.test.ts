import { describe, expect, it } from 'vitest';
import { statColumns } from '#admin/shared/stats/stat-columns';

describe('the columns of a row of figures', () => {
  it.each([
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 2],
    [5, 3],
    [6, 3],
    [7, 3],
  ])('lays %i figures in %i columns on a phone', (count, columns) => {
    expect(statColumns(count, 'compact')).toBe(columns);
  });

  it.each([
    [3, 3],
    [4, 4],
    [6, 6],
    [7, 4],
    [8, 4],
    [12, 6],
  ])('lays %i figures in %i columns where there is room', (count, columns) => {
    expect(statColumns(count, 'regular')).toBe(columns);
  });

  it('keeps one column for an empty row', () => {
    expect(statColumns(0, 'compact')).toBe(1);
  });
});
