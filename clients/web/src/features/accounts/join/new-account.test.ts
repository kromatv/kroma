import { describe, expect, it } from 'vitest';
import { EMPTY_ACCOUNT, isComplete } from './new-account';

const TYPED = { ...EMPTY_ACCOUNT, email: 'ana@kroma.test', username: 'ana', password: 'a secret' };

describe('isComplete', () => {
  it('takes an email, a name and a password, with no picture', () => {
    expect(isComplete(TYPED)).toBe(true);
  });

  it.each([
    ['an email without an @', { email: 'ana' }],
    ['a name of spaces', { username: '  ' }],
    ['a password shorter than the server takes', { password: 'seven c' }],
  ])('refuses %s', (_, typed) => {
    expect(isComplete({ ...TYPED, ...typed })).toBe(false);
  });

  it('refuses an account nobody has filled in', () => {
    expect(isComplete(EMPTY_ACCOUNT)).toBe(false);
  });
});
