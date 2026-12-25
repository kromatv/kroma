import type { Metadata } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { directorsOf, jobLabel, personInvolvement, personSegment, roleLabels } from './people';

const t = ((key: string) => key) as Translate;

function meta(p: {
  cast?: { name: string; profileUrl?: string | null }[];
  crew?: { name: string; job: string; profileUrl?: string | null }[];
}): Metadata {
  return { cast: p.cast ?? [], crew: p.crew ?? [] } as unknown as Metadata;
}

describe('personInvolvement', () => {
  it('aggregates acted flag, distinct jobs (first-seen order) and first profile photo', () => {
    const metas = [
      meta({ cast: [{ name: 'Greta Gerwig' }] }),
      meta({
        crew: [
          { name: 'Greta Gerwig', job: 'Director', profileUrl: '/gg.jpg' },
          { name: 'Greta Gerwig', job: 'Writer' },
        ],
      }),
      meta({ crew: [{ name: 'greta gerwig', job: 'Director', profileUrl: '/other.jpg' }] }),
    ];
    const inv = personInvolvement(metas, 'Greta Gerwig');
    expect(inv.acted).toBe(true);
    expect(inv.jobs).toEqual(['Director', 'Writer']);
    expect(inv.profileUrl).toBe('/gg.jpg');
  });

  it('skips null metadata entries', () => {
    const inv = personInvolvement([null, undefined, meta({ cast: [{ name: 'X' }] })], 'X');
    expect(inv.acted).toBe(true);
    expect(inv.jobs).toEqual([]);
    expect(inv.profileUrl).toBeNull();
  });

  it('walks past crew credits that name someone else', () => {
    const inv = personInvolvement(
      [
        meta({
          crew: [
            { name: 'Someone Else', job: 'Director' },
            { name: 'Z', job: 'Writer' },
          ],
        }),
      ],
      'Z',
    );
    expect(inv.jobs).toEqual(['Writer']);
  });

  it('reports no involvement for an unknown person', () => {
    const inv = personInvolvement([meta({ cast: [{ name: 'X' }] })], 'Y');
    expect(inv).toEqual({ acted: false, jobs: [], profileUrl: null });
  });

  it('takes the profile photo from the cast credit that carries one', () => {
    const inv = personInvolvement(
      [
        meta({ cast: [{ name: 'Z' }] }),
        meta({ cast: [{ name: 'Z', profileUrl: '/z.jpg' }] }),
        meta({ cast: [{ name: 'Z', profileUrl: '/later.jpg' }] }),
      ],
      'Z',
    );
    expect(inv.profileUrl).toBe('/z.jpg');
  });

  it('tolerates metadata that carries no credit lists at all', () => {
    expect(personInvolvement([{} as Metadata], 'Z')).toEqual({
      acted: false,
      jobs: [],
      profileUrl: null,
    });
  });

  it('takes the profile photo from a crew credit when cast has none', () => {
    const inv = personInvolvement(
      [
        meta({
          cast: [{ name: 'Z', profileUrl: null }],
          crew: [{ name: 'Z', job: 'Writer', profileUrl: '/z.jpg' }],
        }),
      ],
      'Z',
    );
    expect(inv.profileUrl).toBe('/z.jpg');
  });
});

describe('personSegment', () => {
  it('reaches a person by the provider id their credit kept', () => {
    expect(personSegment({ name: "Conan O'Brien", tmdbId: 10859 })).toBe('10859');
  });

  it('falls back to the folded name for a credit stored before ids were kept', () => {
    expect(personSegment({ name: "Conan O'Brien" })).toBe('conan-o-brien');
    expect(personSegment({ name: 'Timothée Chalamet', tmdbId: null })).toBe('timothee-chalamet');
  });
});

describe('roleLabels', () => {
  it('prepends the actor role then each distinct crew job, de-duplicated', () => {
    const labels = roleLabels(t, { acted: true, jobs: ['Director', 'Writer'], profileUrl: null });
    expect(labels).toEqual(['person.role.actor', 'person.role.director', 'person.role.writer']);
  });

  it('omits the actor role when the person only crewed', () => {
    const labels = roleLabels(t, { acted: false, jobs: ['Creator'], profileUrl: null });
    expect(labels).toEqual(['person.role.creator']);
  });

  it('de-duplicates identical resolved labels', () => {
    const labels = roleLabels(t, { acted: false, jobs: ['Gaffer', 'Gaffer'], profileUrl: null });
    expect(labels).toEqual(['Gaffer']);
  });
});

describe('directorsOf', () => {
  it('keeps directors and creators, in the order given', () => {
    const crew = [
      { name: 'Charlie', job: 'Writer' },
      { name: 'Michel', job: 'Director' },
      { name: 'Vince', job: 'Creator' },
      { name: 'Jon', job: 'Original Music Composer' },
    ];

    expect(directorsOf(crew).map((c) => c.name)).toEqual(['Michel', 'Vince']);
  });

  it('answers empty for a title with no crew', () => {
    expect(directorsOf(null)).toEqual([]);
    expect(directorsOf(undefined)).toEqual([]);
  });
});

describe('jobLabel', () => {
  it('translates known TMDB jobs', () => {
    expect(jobLabel(t, 'Director')).toBe('person.role.director');
    expect(jobLabel(t, 'Writer')).toBe('person.role.writer');
    expect(jobLabel(t, 'Creator')).toBe('person.role.creator');
    expect(jobLabel(t, 'Screenplay')).toBe('person.role.writer');
    expect(jobLabel(t, 'Producer')).toBe('person.role.producer');
  });

  it('returns an unknown job verbatim', () => {
    expect(jobLabel(t, 'Best Boy')).toBe('Best Boy');
  });
});
