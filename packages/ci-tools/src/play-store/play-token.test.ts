import { describe, expect, it, vi } from 'vitest';
import { decode, pem } from '../pem.fixture';
import { replies } from '../replies.fixture';
import { playToken, readPlayAccount } from './play-token';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }));

const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

const keyPair = () =>
  crypto.subtle.generateKey(
    { ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ['sign', 'verify'],
  );

const formOf = (init: RequestInit | undefined) =>
  init?.body instanceof URLSearchParams ? init.body : new URLSearchParams();

describe('playToken', () => {
  it('trades a statement Google can verify for an access token', async () => {
    const pair = await keyPair();
    const account = { client_email: 'ci@kroma.test', private_key: await pem(pair.privateKey) };
    const fetcher = replies(Response.json({ access_token: 'granted', expires_in: 3599 }));

    const token = await playToken(account, fetcher, Date.UTC(2026, 11, 25, 12));

    const [url, init] = fetcher.mock.calls[0] ?? [];
    const form = formOf(init);
    const [header = '', claims = '', signature = ''] = (form.get('assertion') ?? '').split('.');
    const valid = await crypto.subtle.verify(
      RSA,
      pair.publicKey,
      Buffer.from(signature, 'base64url'),
      new TextEncoder().encode(`${header}.${claims}`),
    );
    expect(token).toBe('granted');
    expect(url).toBe('https://oauth2.googleapis.com/token');
    expect(init?.method).toBe('POST');
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    expect(valid).toBe(true);
    expect(decode(header)).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(decode(claims)).toEqual({
      iss: 'ci@kroma.test',
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat: 1_798_200_000,
      exp: 1_798_203_600,
    });
  });

  it('asks again when Google is down', async () => {
    const pair = await keyPair();
    const account = { client_email: 'ci@kroma.test', private_key: await pem(pair.privateKey) };
    const down = Response.json({ error: 'internal_failure' }, { status: 500 });
    const fetcher = replies(down, Response.json({ access_token: 'granted' }));

    expect(await playToken(account, fetcher)).toBe('granted');
  });

  it('says so when Google turns the account down', async () => {
    const pair = await keyPair();
    const account = { client_email: 'ci@kroma.test', private_key: await pem(pair.privateKey) };
    const fetcher = replies(Response.json({ error: 'invalid_grant' }, { status: 400 }));

    await expect(playToken(account, fetcher)).rejects.toThrow(
      'Google gave the service account no token: it answered 400',
    );
  });
});

describe('readPlayAccount', () => {
  it('reads the two fields it signs with', () => {
    const json = JSON.stringify({ type: 'service_account', client_email: 'e', private_key: 'k' });

    expect(readPlayAccount({ PLAY_SERVICE_ACCOUNT_JSON: json })).toEqual({
      client_email: 'e',
      private_key: 'k',
    });
  });

  it('is null without the secret, as on a fork', () => {
    expect(readPlayAccount({})).toBeNull();
  });

  it('refuses a key file without a private key', () => {
    expect(() => readPlayAccount({ PLAY_SERVICE_ACCOUNT_JSON: '{"client_email":"e"}' })).toThrow(
      /private_key/,
    );
  });
});
