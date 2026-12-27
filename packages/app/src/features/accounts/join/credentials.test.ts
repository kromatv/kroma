import { describe, expect, it } from 'vitest';
import { areComplete, NO_CREDENTIALS } from './credentials';

const TYPED = { email: 'ana@kroma.test', username: 'ana', password: 'a secret' };

describe('areComplete', () => {
  it('takes an email, a name and a password', () => {
    expect(areComplete(TYPED)).toBe(true);
  });

  it.each([
    ['an email without an @', { email: 'ana' }],
    ['a name of spaces', { username: '  ' }],
    ['a password shorter than the server takes', { password: 'seven c' }],
  ])('refuses %s', (_, typed) => {
    expect(areComplete({ ...TYPED, ...typed })).toBe(false);
  });

  it('refuses credentials nobody has filled in', () => {
    expect(areComplete(NO_CREDENTIALS)).toBe(false);
  });
});
