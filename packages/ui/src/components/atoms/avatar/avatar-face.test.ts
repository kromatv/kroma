import { describe, expect, it } from 'vitest';
import { AVATAR_GRADIENT, AVATAR_GRADIENTS, gradientFor, initialsOf, inkOn } from './avatar-face';

describe('initialsOf', () => {
  it.each([
    ['Marie Curie', 'MC'],
    ['Jean Paul Van Damme', 'JD'],
    ['jean.dupont', 'JD'],
    ['ada_lovelace', 'AL'],
    ['marie-curie', 'MC'],
    [' -ada- ', 'AD'],
  ])('reads %s as %s', (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });

  it('keeps two letters of a single word, or the one it has', () => {
    expect(initialsOf('cher')).toBe('CH');
    expect(initialsOf('q')).toBe('Q');
  });

  it('answers a question mark for a name with no letter', () => {
    expect(initialsOf('  ')).toBe('?');
    expect(initialsOf('')).toBe('?');
  });
});

describe('gradientFor', () => {
  it('gives a seed the same gradient every time', () => {
    expect(gradientFor('user-1')).toBe(gradientFor('user-1'));
    expect(AVATAR_GRADIENTS).toContain(gradientFor('user-1'));
  });

  it('spreads the seeds over the whole palette', () => {
    const drawn = new Set(Array.from({ length: 60 }, (_, at) => gradientFor(`user-${at}`)));

    expect(drawn.size).toBe(AVATAR_GRADIENTS.length);
  });
});

describe('inkOn', () => {
  it('writes in the ink of the accent on the bright palette, in white on any other fill', () => {
    expect(inkOn(AVATAR_GRADIENT)).toBe('accentInk');
    expect(inkOn('linear-gradient(155deg, #2B2B33, #101014)')).toBe('white/95');
  });
});
