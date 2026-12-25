import { describe, expect, it } from 'vitest';
import { metadata } from '../../media.fixture';
import { Prose } from './prose';
import { PersonDetail } from './search';

describe('copy a metadata provider wrote', () => {
  it('reads two spaces after a full stop as one', () => {
    expect(Prose.parse('Né au Québec.  Après des études,   il tourne.')).toBe(
      'Né au Québec. Après des études, il tourne.',
    );
  });

  it('keeps its line breaks and its no-break spaces', () => {
    expect(Prose.parse('Premier.\n\nSecond : fin.')).toBe('Premier.\n\nSecond : fin.');
  });

  it('is how a title synopsis and a biography are read', () => {
    const meta = metadata({
      tagline: 'Work.  Life.',
      overview: 'Michael is out.  Jim and Pam play.',
    });
    const person = PersonDetail.parse({
      tmdbId: 137427,
      name: 'Denis Villeneuve',
      biography: 'Né au Québec.  Il tourne.',
      tmdbUrl: 'https://www.themoviedb.org/person/137427',
    });

    expect([meta.tagline, meta.overview, person.biography]).toEqual([
      'Work. Life.',
      'Michael is out. Jim and Pam play.',
      'Né au Québec. Il tourne.',
    ]);
  });
});
