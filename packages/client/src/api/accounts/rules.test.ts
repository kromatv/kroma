import { describe, expect, it } from 'vitest';
import { emailRule, isEmail, isPassword, isUsername, passwordRule, usernameRule } from './rules';

describe('emailRule', () => {
  it('trims and lower-cases a valid email', () => {
    expect(emailRule.parse('  User@Example.COM ')).toBe('user@example.com');
  });

  it('rejects a malformed email', () => {
    expect(emailRule.safeParse('nope').success).toBe(false);
    expect(emailRule.safeParse('a@').success).toBe(false);
    expect(emailRule.safeParse('').success).toBe(false);
  });
});

describe('passwordRule', () => {
  it('requires at least 8 characters, as the server does', () => {
    expect(passwordRule.safeParse('abcdefgh').success).toBe(true);
    expect(passwordRule.safeParse('abcdefg').success).toBe(false);
  });
});

describe('usernameRule', () => {
  it('trims and requires a non-empty name', () => {
    expect(usernameRule.parse('  bob ')).toBe('bob');
    expect(usernameRule.safeParse('   ').success).toBe(false);
    expect(usernameRule.safeParse('').success).toBe(false);
  });
});

describe('convenience booleans', () => {
  it('mirror the rules without throwing', () => {
    expect(isEmail('a@b.co')).toBe(true);
    expect(isEmail('x')).toBe(false);
    expect(isPassword('abcdefgh')).toBe(true);
    expect(isPassword('a')).toBe(false);
    expect(isUsername('bob')).toBe(true);
    expect(isUsername('  ')).toBe(false);
  });
});
