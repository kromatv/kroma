import { describe, expect, it } from 'vitest';
import { createTranslator } from '../i18n';
import { type BilledPerson, billing, creditWords } from './billing';

const t = createTranslator('en');

const actor = (name: string, character: string | null = null) => ({ name, character });
const maker = (name: string, job: string) => ({ name, job });
const actors = (count: number) => Array.from({ length: count }, (_, at) => actor(`Actor ${at}`));

const said = (people: readonly BilledPerson[]) => people.map(({ name, role }) => [name, role]);

describe('who a title page names', () => {
  it('leads with who directed it, then who plays in it, then the rest of the crew', () => {
    const people = billing(t, {
      cast: [actor('Zendaya', 'Chani')],
      crew: [
        maker('Jon Spaihts', 'Screenplay'),
        maker('Denis Villeneuve', 'Director'),
        maker('Hans Zimmer', 'Original Music Composer'),
      ],
    });

    expect(said(people)).toEqual([
      ['Denis Villeneuve', 'Director'],
      ['Zendaya', 'Chani'],
      ['Jon Spaihts', 'Writer'],
      ['Hans Zimmer', 'Composer'],
    ]);
  });

  it('names each person once, with everything they did', () => {
    const people = billing(t, {
      cast: [actor('Jordan Peele', 'Himself'), actor('Lupita Nyong’o', 'Red')],
      crew: [
        maker('Jordan Peele', 'Director'),
        maker('Jordan Peele', 'Writer'),
        maker('Jordan Peele', 'Screenplay'),
        maker('Lupita Nyong’o', 'Producer'),
      ],
    });

    expect(said(people)).toEqual([
      ['Jordan Peele', 'Director · Himself · Writer'],
      ['Lupita Nyong’o', 'Red · Producer'],
    ]);
  });

  it('takes the photo and the page from the credit that has them', () => {
    const [person] = billing(t, {
      cast: [{ ...actor('Jordan Peele'), profileUrl: '/peele.jpg', tmdbId: 291263 }],
      crew: [maker('Jordan Peele', 'Director')],
    });

    expect(person).toEqual({
      name: 'Jordan Peele',
      role: 'Director',
      acts: false,
      profileUrl: '/peele.jpg',
      tmdbId: 291263,
    });
  });

  it('gives the places of the last actors to the crew where few people fit', () => {
    const crew = [maker('Someone', 'Director'), maker('Somebody', 'Writer')];

    const people = billing(t, { cast: actors(20), crew }, 5);

    expect(people.map((person) => person.name)).toEqual([
      'Someone',
      'Actor 0',
      'Actor 1',
      'Actor 2',
      'Somebody',
    ]);
  });

  it('stops at the most people asked for, crew included', () => {
    const crew = [maker('A', 'Writer'), maker('B', 'Writer'), maker('C', 'Writer')];

    const people = billing(t, { cast: actors(2), crew }, 2);

    expect(people.map((person) => person.name)).toEqual(['A', 'B']);
  });

  it('is nobody for a title without credits', () => {
    expect(billing(t, {})).toEqual([]);
    expect(billing(t, { cast: null, crew: null })).toEqual([]);
  });
});

const wordsOf = (cast: ReturnType<typeof actor>[], crew: ReturnType<typeof maker>[]) =>
  billing(t, { cast, crew }).map(creditWords);

describe('the two lines of a credit', () => {
  it('put the character over who plays it', () => {
    expect(wordsOf([actor('Zendaya', 'Chani')], [])).toEqual([
      { first: 'Chani', second: 'Zendaya' },
    ]);
  });

  it('put who made the title over what they did, also when they play in it', () => {
    expect(
      wordsOf([actor('Jordan Peele', 'Himself')], [maker('Jordan Peele', 'Director')]),
    ).toEqual([{ first: 'Jordan Peele', second: 'Director · Himself' }]);
  });

  it('give the name alone where no part is known', () => {
    expect(wordsOf([actor('Zendaya')], [])).toEqual([{ first: 'Zendaya', second: '' }]);
  });
});
