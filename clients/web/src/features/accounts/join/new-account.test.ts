import { describe, expect, it } from 'vitest';
import { EMPTY_ACCOUNT, isComplete, registerFailure } from './new-account';

const TYPED = { ...EMPTY_ACCOUNT, email: 'ana@kroma.test', username: 'ana', password: 'four' };

describe('isComplete', () => {
  it('takes an email, a name and a password, with no photo', () => {
    expect(isComplete(TYPED)).toBe(true);
  });

  it.each([
    ['an email without an @', { email: 'ana' }],
    ['a name of spaces', { username: '  ' }],
    ['a password under four characters', { password: 'abc' }],
  ])('refuses %s', (_, typed) => {
    expect(isComplete({ ...TYPED, ...typed })).toBe(false);
  });

  it('refuses an account nobody has filled in', () => {
    expect(isComplete(EMPTY_ACCOUNT)).toBe(false);
  });
});

describe('registerFailure', () => {
  it.each(['failed (403)', 'Invalid invitation', 'the invite expired'])(
    'blames the invitation for "%s"',
    (message) => {
      expect(registerFailure(new Error(message))).toBe('auth.inviteInvalid');
    },
  );

  it.each(['failed (409)', 'Déjà pris', 'already exists'])(
    'blames the email for "%s"',
    (message) => {
      expect(registerFailure(new Error(message))).toBe('auth.emailTaken');
    },
  );

  it.each([new Error('offline'), '403', undefined])('has no better reason for %s', (reason) => {
    expect(registerFailure(reason)).toBe('auth.registerFailed');
  });
});
