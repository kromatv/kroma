import { describe, expect, it } from 'vitest';
import type { GridCard } from '#tv/features/catalog/home/poster-grid.component';
import { personBody } from './person-body';

const card: GridCard = {
  id: 'm1',
  title: 'Dune',
  poster: () => null,
  colors: ['#000000', '#111111'],
  onClick: () => undefined,
};

describe('what a person screen shows under its header', () => {
  it('waits for the library, then for the provider when the library holds nothing', () => {
    expect(personBody(null, [card])).toBe('waiting');
    expect(personBody([], null)).toBe('waiting');
  });

  it('enters by the library as soon as it holds a title', () => {
    expect(personBody([card], null)).toBe('library');
    expect(personBody([card], [card])).toBe('library');
  });

  it('enters by the provider titles when the library holds none', () => {
    expect(personBody([], [card])).toBe('elsewhere');
  });

  it('says there is nothing when neither has a title', () => {
    expect(personBody([], [])).toBe('none');
  });
});
