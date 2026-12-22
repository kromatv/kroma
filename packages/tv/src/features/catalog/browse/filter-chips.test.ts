import { createTranslator } from '@kromatv/core';
import { describe, expect, it, vi } from 'vitest';
import {
  type FilterChoice,
  genreChoices,
  sortChoices,
} from '#tv/features/catalog/browse/filter-chips';

const t = createTranslator('en');

const GENRES = [
  { slug: 'horror', name: 'Horror', count: 144 },
  { slug: 'comedy', name: 'Comedy', count: 12 },
];

const labels = (choices: FilterChoice[]) => choices.map(({ label }) => label);
const active = (choices: FilterChoice[]) => labels(choices.filter((choice) => choice.active));

const picking = (genre: string | undefined, onGenre = vi.fn()) => ({
  onGenre,
  choices: genreChoices(t, { genres: GENRES, genre, onGenre }),
});

function press(choices: FilterChoice[], label: string) {
  choices.find((choice) => choice.label === label)?.onPress();
}

describe('the orders of a section', () => {
  it('are named, with the one picked active', () => {
    const choices = sortChoices(t, { sort: 'title', onSort: vi.fn() });

    expect(labels(choices)).toEqual(['Recently added', 'Release date', 'Title (A-Z)', 'Rating']);
    expect(active(choices)).toEqual(['Title (A-Z)']);
  });

  it('are picked by a press', () => {
    const onSort = vi.fn();

    press(sortChoices(t, { sort: 'added', onSort }), 'Title (A-Z)');

    expect(onSort).toHaveBeenCalledWith('title');
  });
});

describe('the genres of a section', () => {
  it('come after the choice of all of them, each with how many titles it holds', () => {
    const { choices: offered } = picking(undefined);

    expect(offered.map(({ label, count }) => [label, count])).toEqual([
      ['All', undefined],
      ['Horror', 144],
      ['Comedy', 12],
    ]);
    expect(active(offered)).toEqual(['All']);
  });

  it('show the one picked as active', () => {
    expect(active(picking('comedy').choices)).toEqual(['Comedy']);
  });

  it('are picked by a press', () => {
    const { choices: offered, onGenre } = picking('comedy');

    press(offered, 'Horror');

    expect(onGenre).toHaveBeenCalledWith('horror');
  });

  it.each(['Horror', 'All'])('are all shown again by a press on %s while in Horror', (label) => {
    const { choices: offered, onGenre } = picking('horror');

    press(offered, label);

    expect(onGenre).toHaveBeenCalledWith(undefined);
  });

  it('are not offered where the section names none', () => {
    expect(genreChoices(t, { genres: [], genre: undefined, onGenre: vi.fn() })).toEqual([]);
  });
});
