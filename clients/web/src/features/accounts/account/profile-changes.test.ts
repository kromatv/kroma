import { describe, expect, it } from 'vitest';
import { profileChanges } from './profile-changes';

const ADA = { username: 'Ada', email: 'ada@kroma.test' };

describe('what of a profile has to be saved', () => {
  it('is nothing while both fields say what the server holds', () => {
    expect(profileChanges(ADA, { username: ' Ada ', email: 'ada@kroma.test ' })).toBeNull();
  });

  it('is only the field that changed, without the spaces around it', () => {
    expect(profileChanges(ADA, { ...ADA, username: ' Ada B. ' })).toEqual({ username: 'Ada B.' });
    expect(profileChanges(ADA, { ...ADA, email: ' ada@home.test ' })).toEqual({
      email: 'ada@home.test',
    });
  });

  it('is both fields when both changed', () => {
    const typed = { username: 'Ben', email: 'ben@kroma.test' };

    expect(profileChanges(ADA, typed)).toEqual(typed);
  });

  it.each([
    ['name', { username: ' ', email: 'ada@home.test' }],
    ['address', { username: 'Ben', email: ' ' }],
  ])('is nothing while the %s is empty', (_field, typed) => {
    expect(profileChanges(ADA, typed)).toBeNull();
  });
});
