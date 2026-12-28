import type { Translate, TVars } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { departmentLabel, formatDay, personAge, personFacts } from './person-facts';

const t = ((key: string, vars?: TVars) =>
  vars ? `${key}:${Object.values(vars).join(',')}` : key) as Translate;

describe('personAge', () => {
  it('counts whole years up to today', () => {
    expect(personAge('1988-04-30', null, new Date(2026, 6, 23))).toBe(38);
  });

  it('has not counted this year when the birthday is still ahead', () => {
    expect(personAge('1988-12-31', null, new Date(2026, 6, 23))).toBe(37);
  });

  it('counts the birthday itself', () => {
    expect(personAge('1988-07-23', null, new Date(2026, 6, 23))).toBe(38);
  });

  it('stops at the death date, whatever today is', () => {
    expect(personAge('1930-08-25', '2014-08-11', new Date(2026, 6, 23))).toBe(83);
  });

  it('is null without a usable birth date', () => {
    expect(personAge(null)).toBeNull();
    expect(personAge('')).toBeNull();
    expect(personAge('sometime in 1988')).toBeNull();
  });

  it('counts no year before the first birthday', () => {
    expect(personAge('2026-01-02', null, new Date(2026, 6, 23))).toBe(0);
  });

  it('is null rather than negative for a birth date in the future', () => {
    expect(personAge('2030-01-01', null, new Date(2026, 6, 23))).toBeNull();
  });
});

describe('formatDay', () => {
  it('reads a provider date as a local day, never a UTC instant', () => {
    // `new Date('1988-04-30')` is UTC midnight, the 29th in the Americas.
    expect(formatDay('1988-04-30', 'en-US')).toBe('April 30, 1988');
  });

  it('writes it in the reader s locale', () => {
    expect(formatDay('1988-04-30', 'fr-FR')).toBe('30 avril 1988');
  });

  it('is null for a missing or unparseable date', () => {
    expect(formatDay(null)).toBeNull();
    expect(formatDay('unknown')).toBeNull();
  });

  it('writes it in the language of the device when no reader is named', () => {
    expect(formatDay('1988-04-30')).toContain('1988');
  });

  it('falls back to the raw string when the runtime rejects the locale', () => {
    expect(formatDay('1988-04-30', 'not a language tag')).toBe('1988-04-30');
  });
});

describe('personFacts', () => {
  it('gives a living person their age on the birth line', () => {
    const facts = personFacts(
      t,
      { birthday: '1988-04-30', placeOfBirth: 'Havana, Cuba', knownFor: 'Acting' },
      'en-US',
    );
    expect(facts.map((f) => f.key)).toEqual(['born', 'birthplace', 'knownFor']);
    expect(facts[0]?.value).toMatch(/^person\.bornAge:April 30, 1988,\d+$/);
    expect(facts[2]?.value).toBe('person.dept.acting');
  });

  it('moves the age onto the death line once there is one', () => {
    const facts = personFacts(t, { birthday: '1930-08-25', deathday: '2014-08-11' }, 'en-US');
    expect(facts.map((f) => f.key)).toEqual(['born', 'died']);
    expect(facts[0]?.value).toBe('August 25, 1930');
    expect(facts[1]?.value).toBe('person.diedAge:August 11, 2014,83');
  });

  it('omits every fact the provider left blank, and is empty without a profile', () => {
    expect(personFacts(t, { biography: 'A life.' })).toEqual([]);
    expect(personFacts(t, null)).toEqual([]);
  });

  it('gives the death line no age when the birth date is unknown', () => {
    const facts = personFacts(t, { deathday: '2014-08-11' }, 'en-US');
    expect(facts).toEqual([{ key: 'died', label: 'person.died', value: 'August 11, 2014' }]);
  });
});

describe('departmentLabel', () => {
  it('translates the departments we know', () => {
    expect(departmentLabel(t, 'Acting')).toBe('person.dept.acting');
    expect(departmentLabel(t, 'Directing')).toBe('person.dept.directing');
    expect(departmentLabel(t, 'Writing')).toBe('person.dept.writing');
    expect(departmentLabel(t, 'Production')).toBe('person.dept.production');
    expect(departmentLabel(t, 'Sound')).toBe('person.dept.sound');
    expect(departmentLabel(t, 'Camera')).toBe('person.dept.camera');
  });

  it('shows an untranslated department verbatim, and nothing at all for none', () => {
    expect(departmentLabel(t, 'Visual Effects')).toBe('Visual Effects');
    expect(departmentLabel(t, null)).toBeNull();
    expect(departmentLabel(t, '')).toBeNull();
  });
});
