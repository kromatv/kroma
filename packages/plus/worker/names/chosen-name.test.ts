import { describe, expect, it } from 'vitest';
import { faultOf } from './chosen-name';

describe('a name somebody chose', () => {
  it.each([
    'max',
    'la-maison',
    'cinema-2',
    '123',
    'grape',
    'computer',
    'essex',
    'pineapple',
    'home-of-max',
    'a'.repeat(32),
    'abcdefghijklmnopqrs',
    'abcdefghijklmnopqrst1',
  ])('may be %s', (name) => {
    expect(faultOf(name)).toBeNull();
  });

  it.each([
    '',
    'ab',
    'a'.repeat(33),
    '-max',
    'max-',
    'ma--x',
    'xn--mx-bja',
    'Max',
    'mäx',
    'max.home',
    'max_home',
    'max home',
    'abcdefghijklmnopqrst',
  ])('is no name when it is "%s"', (name) => {
    expect(faultOf(name)).toBe('name-invalid');
  });

  it.each([
    ['www', 'the zone needs'],
    ['autodiscover', 'mail programs look for'],
    ['login', 'visitors would trust'],
    ['login-max', 'visitors would trust, beside another'],
    ['my-b4nk', 'visitors would trust, in digits'],
    ['log-in', 'visitors would trust, cut in two'],
    ['kroma-tv', 'is KROMA'],
    ['paypa1-help', 'is a brand, in digits'],
    ['net-flix', 'is a brand, cut in two'],
    ['nazi', 'is an insult'],
    ['f-u-c-k', 'is an insult, cut in letters'],
    ['sh0p-n1gger', 'is an insult, in digits'],
  ])('is refused when it is %s, which %s', (name) => {
    expect(faultOf(name)).toBe('name-refused');
  });
});
