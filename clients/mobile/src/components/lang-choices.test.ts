import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { isChosen, langChoices, searchLangs } from './lang-choices';

const t = createTranslator('fr');
const choices = langChoices({ t, locale: 'fr', offerOff: true });
const labels = (typed: string) => searchLangs(choices, typed).map(({ label }) => label);
const ticked = (stored: string | null | undefined) =>
  choices.filter((choice) => isChosen(choice, stored)).map(({ value }) => value);

describe('the choices of the language picker', () => {
  it('start with the ones that name no language', () => {
    expect(choices.slice(0, 2)).toEqual([
      { value: null, label: 'Aucune préférence' },
      { value: 'off', label: 'Désactivés' },
    ]);
    expect(choices.slice(2).every(({ value, code }) => value !== null && value === code)).toBe(
      true,
    );
  });

  it('leave subtitles off out where it means nothing', () => {
    const values = langChoices({ t, locale: 'fr' }).map(({ value }) => value);

    expect(values[0]).toBeNull();
    expect(values).not.toContain('off');
  });

  it('are searched by name and by code, accents and case aside', () => {
    expect(labels('  ALLEM ')).toEqual(['Allemand']);
    expect(labels('preference')).toEqual(['Aucune préférence']);
    expect(labels('fr-ca')).toEqual(['Français (Canada)']);
    expect(labels('undefined')).toEqual([]);
  });

  it('are all kept while nothing is typed', () => {
    expect(searchLangs(choices, '  ')).toEqual(choices);
  });
});

describe('the choice ticked', () => {
  it.each([
    [null, [null]],
    [undefined, [null]],
    ['', [null]],
    ['off', ['off']],
    ['de', ['de']],
    ['fr-CA', ['fr-CA']],
    ['pt-AO', ['pt']],
    ['tlh', []],
  ])('for %j is %j', (stored, values) => {
    expect(ticked(stored)).toEqual(values);
  });
});
