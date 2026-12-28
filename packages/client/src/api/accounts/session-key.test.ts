// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { clearSession, saveSession, UserId } from '.';
import { holdsSession, isSessionOf } from './session-key';

const user = {
  id: UserId.parse('ada'),
  email: 'ada@kroma.test',
  username: 'ada',
  permissions: [],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
};

it('says whether an account is open on this device', () => {
  const before = holdsSession();
  saveSession({ accessToken: 'access-1', user });
  const open = holdsSession();
  clearSession();

  expect([before, open, holdsSession()]).toEqual([false, true, false]);
});

it('says whose account is open on this device', () => {
  const before = isSessionOf('ada');
  saveSession({ accessToken: 'access-1', user });

  expect([before, isSessionOf('ada'), isSessionOf('ad')]).toEqual([false, true, false]);
});
