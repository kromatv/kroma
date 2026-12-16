import { describe, expect, it } from 'vitest';
import { heroFacts } from './hero-meta';

describe('the meta line of a title page', () => {
  it('joins the facts the catalogue knows on one line', () => {
    expect(heroFacts([2024, '2h46'])).toBe('2024 · 2h46');
  });

  it('leaves out a fact with no value', () => {
    expect(heroFacts([null, '', 2001, undefined, 0, 'Drama'])).toBe('2001 · Drama');
  });

  it('is empty for a title the catalogue knows nothing about', () => {
    expect(heroFacts([null, undefined])).toBe('');
  });
});
