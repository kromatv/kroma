import { type StoredSession, type User, UserId } from '@kromatv/client/accounts';
import { describe, expect, it } from 'vitest';
import { withUser } from './signed-in-user';

const ALEX: User = {
  id: UserId.parse('alex'),
  email: 'alex@kroma.tv',
  username: 'Alex',
  permissions: ['playback', 'downloads'],
  libraries: ['films'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
  flags: { watchTogether: true },
};

const session: StoredSession = { accessToken: 'access', serverUrl: 'http://home.test', user: ALEX };

describe('what the server says of the profile in use', () => {
  it('leaves the session as it is when nothing changed', () => {
    expect(withUser(session, structuredClone(ALEX))).toBe(session);
  });

  it.each([
    { username: 'Alexis' },
    { hasPin: true },
    { avatarUrl: '/avatars/alex' },
    { permissions: ['playback'] },
    { libraries: null },
    { permissions: ['playback', 'requests'] },
    { flags: { watchTogether: false } },
  ])('replaces the profile on %j and keeps its token', (change) => {
    const user = { ...ALEX, ...change };

    expect(withUser(session, user)).toEqual({ ...session, user });
  });

  it('is not taken for the profile in use when it is of somebody else', () => {
    expect(withUser(session, { ...ALEX, id: UserId.parse('lea') })).toBe(session);
  });

  it('signs nobody in on a television that was left', () => {
    expect(withUser(null, ALEX)).toBeNull();
  });
});
