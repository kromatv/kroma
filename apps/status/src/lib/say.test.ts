import { describe, expect, it } from 'vitest';
import { speaker } from '#status/lib/say';
import { NOON } from '#status/test-support';

const english = speaker('en');

describe('speaker', () => {
  it('writes a date and a time the way the language does', () => {
    expect(english.date(NOON)).toBe('December 23, 2026');
    expect(speaker('fr').date(NOON)).toBe('23 décembre 2026');
    expect(speaker('fr').time(NOON)).toBe('12:00');
  });

  it.each([
    [10, '1 min'],
    [14 * 60, '14 min'],
    [3600, '1 hr'],
    [5700, '1 hr 35 min'],
    [86_400, '1 day'],
    [90_300, '1 day 1 hr'],
  ])('says how long %i seconds are as %s', (seconds, words) => {
    expect(english.lasting(seconds)).toBe(words);
  });

  it('never rounds a share up to all of the time', () => {
    expect(english.share(1)).toBe('100%');
    expect(english.share(0.999_999)).toBe('99.99%');
    expect(english.share(0.985)).toBe('98.5%');
  });

  it('puts names together as one list', () => {
    expect(english.names(['Relay', 'Licences'])).toBe('Relay and Licences');
  });
});
