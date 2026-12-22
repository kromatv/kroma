import { expect, it } from 'vitest';
import { EMPTY_ACCOUNT, isAccountValid, isProfileValid, isSameProfile } from './owner-account';

const ANA = { username: 'Ana', email: 'ana@kroma.test' };
const PASSWORD = 'correct horse';

it('takes a name and an address, whatever spaces are around them', () => {
  expect(isProfileValid(ANA)).toBe(true);
  expect(isProfileValid({ username: ' Ana ', email: ' ana@kroma.test ' })).toBe(true);
});

it('refuses a profile with no name or with no address', () => {
  expect(isProfileValid({ ...ANA, username: ' ' })).toBe(false);
  expect(isProfileValid({ ...ANA, email: 'ana' })).toBe(false);
});

it('takes an account whose profile and password are both good', () => {
  expect(isAccountValid({ ...ANA, password: PASSWORD })).toBe(true);
});

it('refuses an account with a short password, a bad profile, or nothing in it', () => {
  expect(isAccountValid({ ...ANA, password: 'short' })).toBe(false);
  expect(isAccountValid({ ...ANA, email: 'ana', password: PASSWORD })).toBe(false);
  expect(isAccountValid(EMPTY_ACCOUNT)).toBe(false);
});

it('starts a new account with nothing typed', () => {
  expect(EMPTY_ACCOUNT).toEqual({ username: '', email: '', password: '' });
});

it('tells a profile from one with another name or another address', () => {
  expect(isSameProfile(ANA, { ...ANA })).toBe(true);
  expect(isSameProfile(ANA, { ...ANA, username: 'Ben' })).toBe(false);
  expect(isSameProfile(ANA, { ...ANA, email: 'ben@kroma.test' })).toBe(false);
});
