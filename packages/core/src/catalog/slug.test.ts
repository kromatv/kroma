import { describe, expect, it } from 'vitest';
import { slugify } from './slug';
import cases from './slug.fixture.json';

describe('slugify', () => {
  it.each(cases)('folds "$name" to "$slug"', ({ name, slug }) => {
    expect(slugify(name)).toBe(slug);
  });

  it('folds more names than it remembers', () => {
    const slugs = Array.from({ length: 5000 }, (_, at) => slugify(`Genre ${at}`));

    expect([slugs[0], slugs.at(-1)]).toEqual(['genre-0', 'genre-4999']);
  });

  it('is idempotent, so a slug read back off a URL folds to itself', () => {
    for (const { slug } of cases) {
      expect(slugify(slug)).toBe(slug);
    }
  });
});
