import { describe, expect, it } from 'vitest';
import { createTranslator } from '../i18n';
import { crewJobLabels, crewJobNamed, jobLabel, knownJobLabel } from './crew-jobs';

const t = createTranslator('en');

describe('jobLabel', () => {
  it.each([
    ['Director', 'Director'],
    ['Creator', 'Creator'],
    ['Writer', 'Writer'],
    ['Screenplay', 'Writer'],
    ['Story', 'Story'],
    ['Producer', 'Producer'],
    ['Original Music Composer', 'Composer'],
    ['Director of Photography', 'Cinematographer'],
    ['Editor', 'Editor'],
  ])('names the TMDB job %s for the reader', (job, label) => {
    expect(jobLabel(t, job)).toBe(label);
  });

  it('says a job the catalogs do not name as it is', () => {
    expect(jobLabel(t, 'Best Boy')).toBe('Best Boy');
    expect(knownJobLabel(t, 'Best Boy')).toBeUndefined();
    expect(knownJobLabel(t, null)).toBeUndefined();
  });
});

describe('the jobs a person writes', () => {
  it('are each offered once, in the reader’s words', () => {
    expect(crewJobLabels(t)).toEqual([
      'Writer',
      'Story',
      'Producer',
      'Composer',
      'Cinematographer',
      'Editor',
    ]);
  });

  it('are kept under the name TMDB gives them, whatever the capitals', () => {
    expect(crewJobNamed(t, ' composer ')).toBe('Original Music Composer');
    expect(crewJobNamed(createTranslator('fr'), 'Scénariste')).toBe('Writer');
  });

  it('are kept as written when TMDB has no such job', () => {
    expect(crewJobNamed(t, ' Puppeteer ')).toBe('Puppeteer');
    expect(crewJobNamed(t, ' ')).toBe('');
  });
});
