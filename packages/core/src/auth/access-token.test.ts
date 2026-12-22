import { KromaApiError } from '@kromatv/client';
import { UserId } from '@kromatv/client/accounts';
import { recordingClient } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import {
  adoptBearer,
  exchangeOnce,
  isTokenRefused,
  isTokenRevoked,
  relockToken,
  revokeToken,
} from './access-token';

const user = {
  id: UserId.parse('u1'),
  email: 'ada@kroma.tv',
  username: 'ada',
  permissions: [],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
};

const answered = (status: number, body?: object) => new KromaApiError(status, 'no', body);
const offline = new TypeError('Failed to fetch');
const revoked = { tokenInvalid: true };

function unreachable() {
  return recordingClient(() => {
    throw offline;
  });
}

describe('an access token that opened no session', () => {
  it.each([401, 403])('was refused when the server answers %s', (status) => {
    expect(isTokenRefused(answered(status))).toBe(true);
  });

  it.each([answered(400), answered(429), answered(502), offline])(
    'was not refused by %s, which says nothing about it',
    (error) => {
      expect(isTokenRefused(error)).toBe(false);
    },
  );

  it('is revoked only when the server says so of it', () => {
    expect(isTokenRevoked(answered(401, revoked))).toBe(true);
    expect(isTokenRevoked(answered(401, { pinRequired: true }))).toBe(false);
    expect(isTokenRevoked(answered(401))).toBe(false);
    expect(isTokenRevoked(answered(403, revoked))).toBe(false);
    expect(isTokenRevoked(offline)).toBe(false);
  });
});

describe('buying a session with an access token', () => {
  it('asks the server once for everyone waiting on it', async () => {
    const { client, calls } = recordingClient(() => ({ json: { token: 'bearer', user } }));

    const opened = await Promise.all([
      exchangeOnce(client, 'access'),
      exchangeOnce(client, 'access'),
    ]);

    expect(opened.map(({ token }) => token)).toEqual(['bearer', 'bearer']);
    expect(calls.map(({ path, body }) => [path, body])).toEqual([
      ['/auth/token', { accessToken: 'access' }],
    ]);
  });
});

describe('adopting the bearer of a session', () => {
  it('signs the requests and the media URLs of the client', () => {
    const { client } = recordingClient();

    adoptBearer(client, { token: 'bearer', mediaTicket: 'ticket', user });

    expect(client.sessionToken).toBe('bearer');
    expect(client.session.sessionMediaTicket()).toBe('ticket');
  });

  it('drops the media ticket of the session before when the new one has none', () => {
    const { client } = recordingClient();
    adoptBearer(client, { token: 'bearer', mediaTicket: 'ticket', user });

    adoptBearer(client, { token: 'next', user });

    expect(client.session.sessionMediaTicket()).toBeUndefined();
  });

  it('does nothing before there is a server', () => {
    expect(() => adoptBearer(null, { token: 'bearer', user })).not.toThrow();
  });
});

describe('telling the server a device is leaving', () => {
  it('revokes the token of an account that signs out', async () => {
    const { client, calls } = recordingClient();

    await revokeToken(client, 'access');

    expect(calls.map(({ path, body }) => [path, body])).toEqual([
      ['/auth/logout', { accessToken: 'access' }],
    ]);
  });

  it('locks the token of an account that goes back to the picker', async () => {
    const { client, calls } = recordingClient();

    await relockToken(client, 'access');

    expect(calls.map(({ path, body }) => [path, body])).toEqual([
      ['/auth/relock', { accessToken: 'access' }],
    ]);
  });

  it.each([revokeToken, relockToken])(
    'never stops the device when the server cannot be told (%o)',
    async (tell) => {
      await expect(tell(unreachable().client, 'access')).resolves.toBeUndefined();
      await expect(tell(null, 'access')).resolves.toBeUndefined();
    },
  );
});
