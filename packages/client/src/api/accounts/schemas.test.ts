import { describe, expect, it } from 'vitest';
import { hasPermission, InviteCheck, PairingStatus, ResetCreated, User } from './schemas';

const user = {
  id: 'u1',
  email: 'max@kroma.tv',
  username: 'max',
  permissions: ['playback', 'users.manage'],
  createdAt: '2026-01-01',
  hasPin: false,
};

describe('hasPermission', () => {
  it('reads a capability the account holds', () => {
    expect(hasPermission(User.parse(user), 'users.manage')).toBe(true);
  });

  it('refuses one it does not', () => {
    expect(hasPermission(User.parse(user), 'settings.manage')).toBe(false);
  });

  it('reads a session persisted before capabilities existed as holding none', () => {
    expect(hasPermission({ permissions: undefined as unknown as string[] }, 'playback')).toBe(
      false,
    );
  });
});

describe('the account schema', () => {
  it('keeps a capability this build has never heard of, rather than throwing', () => {
    const ahead = { ...user, permissions: ['playback', 'holodeck.manage'] };

    expect(User.parse(ahead).permissions).toContain('holodeck.manage');
  });

  it('reads a clock this build has never heard of as none, and an older server as silent', () => {
    expect(User.parse({ ...user, timeFormat: '24h' }).timeFormat).toBe('24h');
    expect(User.parse({ ...user, timeFormat: 'swatch' }).timeFormat).toBeNull();
    expect(User.parse(user)).not.toHaveProperty('timeFormat');
  });

  it('refuses a body that is not an account at all', () => {
    expect(() => User.parse({ ...user, id: 42 })).toThrow();
  });
});

describe('the pairing status', () => {
  it('reads each arm of the union the two polls answer with', () => {
    expect(PairingStatus.parse({ status: 'pending' })).toEqual({ status: 'pending' });
    expect(PairingStatus.parse({ status: 'expired' })).toEqual({ status: 'expired' });
    expect(
      PairingStatus.parse({
        status: 'authorized',
        token: 't',
        accessToken: 'a',
        user: User.parse(user),
      }).status,
    ).toBe('authorized');
  });

  it('refuses a status nothing answers with', () => {
    expect(() => PairingStatus.parse({ status: 'sideways' })).toThrow();
  });
});

describe('a minted reset', () => {
  it('reads a delivery this build does not know as a manual one', () => {
    const reset = { token: 't', code: '123456', url: null, expiresAt: 1, delivered: 'pigeon' };

    expect(ResetCreated.parse(reset).delivered).toBe('manual');
  });
});

describe('the check of an invitation', () => {
  it('names the account that waits on it, for the join form to start from', () => {
    const checked = InviteCheck.parse({
      valid: true,
      expiresAt: 1,
      username: 'ana',
      email: 'ana@old.test',
    });

    expect(checked.username).toBe('ana');
    expect(checked.email).toBe('ana@old.test');
  });

  it('names nobody for an invitation that creates an account, and for a dead one', () => {
    expect(InviteCheck.parse({ valid: true, expiresAt: 1 }).username).toBeUndefined();
    expect(InviteCheck.parse({ valid: false })).toEqual({ valid: false });
  });
});
