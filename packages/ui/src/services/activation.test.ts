import { KromaApiError } from '@kromatv/client';
import { type StoredSession, UserId } from '@kromatv/client/accounts';
import { describe, expect, it } from 'vitest';
import { activationFailure, UNREACHABLE } from './activation';

const OPEN: StoredSession = {
  accessToken: 'access',
  user: {
    id: UserId.parse('u1'),
    email: '',
    username: 'ada',
    permissions: [],
    createdAt: '',
    hasPin: false,
  },
};
const LOCKED: StoredSession = { ...OPEN, user: { ...OPEN.user, hasPin: true } };

const answered = (status: number, body: object = {}) =>
  new KromaApiError(status, 'no', { error: 'non', ...body });

describe('a switch into a remembered account that failed', () => {
  it('is worth a retry when the server never answered', () => {
    expect(activationFailure(new TypeError('Failed to fetch'), LOCKED)).toBe(UNREACHABLE);
  });

  it.each([
    { said: { pinRequired: true }, account: OPEN },
    { said: {}, account: LOCKED },
  ])(
    'asks for the PIN when the server or the device says there is one: $said',
    ({ said, account }) => {
      const failure = activationFailure(answered(401, said), account);

      expect(failure).toEqual({ ok: false, needsPin: true, error: 'non' });
    },
  );

  it('asks for no PIN from an account that has none', () => {
    const failure = activationFailure(answered(401), OPEN);

    expect(failure).toEqual({ ok: false, needsPin: false, error: 'non' });
  });

  it('asks for no PIN when the token is revoked, whatever else is said', () => {
    const failure = activationFailure(
      answered(401, { tokenInvalid: true, pinRequired: true }),
      LOCKED,
    );

    expect(failure).toEqual({ ok: false, needsPin: false, error: 'non' });
  });

  it('asks for no PIN on an answer that is not about the token', () => {
    const failure = activationFailure(answered(500, { pinRequired: true }), LOCKED);

    expect(failure).toEqual({ ok: false, needsPin: false, error: 'non' });
  });

  it('keeps the PIN on screen while too many were tried, for as long as the server says', () => {
    const failure = activationFailure(answered(429, { retryAfter: 45 }), OPEN);

    expect(failure).toEqual({ ok: false, needsPin: true, retryAfter: 45, error: 'non' });
  });

  it('waits half a minute when the server names no delay', () => {
    expect(activationFailure(answered(429), OPEN)).toMatchObject({ retryAfter: 30 });
  });
});
