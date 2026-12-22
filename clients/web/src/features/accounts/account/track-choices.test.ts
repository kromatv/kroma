import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { trackChoices } from './track-choices';

const NAMES: Record<string, string> = { 'lang.af': 'Zulu', 'lang.zu': 'Afrikaans' };
const t: Translate = (key: string, _vars?: unknown) => NAMES[key] ?? key;

const choices = (track: Parameters<typeof trackChoices>[0]) =>
  trackChoices(track, { t, locale: 'en' });

describe('trackChoices', () => {
  it('leads with no preference, then every language by the name the reader sees', () => {
    const [first, ...languages] = choices('audioLanguage');

    expect(first).toEqual({ value: 'none', label: 'account.noPreference' });
    expect(languages[0]).toEqual({ value: 'zu', label: 'Afrikaans' });
    expect(languages.at(-1)).toEqual({ value: 'af', label: 'Zulu' });
  });

  it('offers no subtitles at all, and nothing of the kind for the sound', () => {
    const [, off] = choices('subtitleLanguage');

    expect(off).toEqual({ value: 'off', label: 'player.subtitlesOff' });
    expect(choices('audioLanguage').some(({ value }) => value === 'off')).toBe(false);
  });
});
