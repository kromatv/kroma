import { describe, expect, it } from 'vitest';
import { FILMS, filmOf, filmsWithin } from './films';
import { MINUTES } from './playground';

describe('filmsWithin', () => {
  it('grows with the evening, and holds a film as long as the evening itself', () => {
    const least = filmsWithin(MINUTES.least);

    expect(least.map(({ id }) => id)).toEqual(['charge', 'wing-it', 'coffee-run']);
    expect(filmsWithin(10).length).toBeGreaterThan(least.length);
    expect(filmsWithin(MINUTES.most)).toHaveLength(FILMS.length);
  });
});

describe('filmOf', () => {
  it('finds a film by its id', () => {
    expect(filmOf('sintel').title).toBe('Sintel');
  });
});
