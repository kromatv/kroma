import { describe, expect, it } from 'vitest';
import { statColumns } from '#admin/shared/stats/stat-columns';

describe('the columns of a row of figures', () => {
  it.each([
    [1, 1],
    [3, 3],
    [4, 4],
    [6, 6],
    [7, 4],
    [8, 4],
    [12, 6],
  ])('lays %i figures in %i columns', (count, columns) => {
    expect(statColumns(count)).toBe(columns);
  });

  it('keeps one column for an empty row', () => {
    expect(statColumns(0)).toBe(1);
  });
});
