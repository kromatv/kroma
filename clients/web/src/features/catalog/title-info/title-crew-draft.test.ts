import { createTranslator } from '@kromatv/core';
import { expect, it } from 'vitest';
import { withRow } from './title-credits-draft';
import { crewDraftOf, crewOf } from './title-crew-draft';

const t = createTranslator('fr');

const SHOWN = [
  { name: 'Denis Villeneuve', job: 'Director' },
  { name: 'Jon Spaihts', job: 'Screenplay', profileUrl: '/spaihts.jpg' },
];

it('lists who the page credits besides its directors, each job in the reader’s words', () => {
  const { rows, shown } = crewDraftOf(t, { written: null, shown: SHOWN });

  expect(shown).toBe(true);
  expect(rows.map(({ name, role, photo }) => [name, role, photo])).toEqual([
    ['Jon Spaihts', 'Scénariste', '/spaihts.jpg'],
  ]);
});

it('lists the crew written in place of the one the page shows', () => {
  const written = [
    { name: 'Jon Spaihts', job: 'Producer' },
    { name: 'Jane Doe', job: 'Puppeteer' },
  ];

  const { rows, shown } = crewDraftOf(t, { written, shown: SHOWN });

  expect(shown).toBe(false);
  expect(rows.map(({ name, role, photo }) => [name, role, photo])).toEqual([
    ['Jon Spaihts', 'Producteur', '/spaihts.jpg'],
    ['Jane Doe', 'Puppeteer', null],
  ]);
});

it('keeps each job under the name TMDB gives it, or as it was written', () => {
  const draft = crewDraftOf(t, { written: null, shown: SHOWN });
  const key = draft.rows[0]?.key ?? '';

  const composer = withRow(draft, key, { role: 'compositeur' });
  const puppeteer = withRow(draft, key, { role: ' Marionnettiste ' });
  const unsaid = withRow(draft, key, { role: '' });

  expect(crewOf(t, draft)).toBeNull();
  expect(crewOf(t, composer)).toEqual([{ name: 'Jon Spaihts', job: 'Original Music Composer' }]);
  expect(crewOf(t, puppeteer)).toEqual([{ name: 'Jon Spaihts', job: 'Marionnettiste' }]);
  expect(crewOf(t, unsaid)).toEqual([{ name: 'Jon Spaihts', job: '' }]);
});
