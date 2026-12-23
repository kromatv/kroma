import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

import { AUD, assertionOf, claims, keypair, published, TEAM } from './assertion.fixture';
import { get, send } from './relay.fixture';
import { resetKeyCache } from './signing-keys';
import { memoryStore, row } from './test-support';

const DAY = 86_400;
const PATH = '/v1/admin/stats';
const CONFIGURED = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: 'owner@kroma.tv' };

let pair: CryptoKeyPair;
let logged: MockInstance<typeof console.error>;

beforeEach(async () => {
  resetKeyCache();
  pair = await keypair();
  const certs = await published(pair);
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json(certs)));
  logged = vi.spyOn(console, 'error').mockReturnValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const said = (overrides = {}) => assertionOf(pair, claims(Date.now(), overrides));

function collector() {
  const now = Math.floor(Date.now() / 1000);
  const settled = { firstSeen: now - 30 * DAY, lastSeen: now - DAY };
  return memoryStore([
    row({ id: 'counted', ...settled }),
    row({ id: 'set-aside', ...settled, flagged: true }),
    row({ id: 'gone', firstSeen: 0, lastSeen: 0 }),
  ]);
}

describe('GET /v1/admin/stats', () => {
  it('stays shut when no administrator is configured', async () => {
    const res = await send(collector(), get(PATH));

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      error: 'no administrator is configured for this collector',
    });
    expect(res.headers.get('cache-control')).toBe('no-store, private');
  });

  it('answers the aggregate, what is stored, what was set aside, and who reads it', async () => {
    const headers = { 'cf-access-jwt-assertion': await said() };

    const res = await send(collector(), get(PATH, headers), CONFIGURED);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      instances: 1,
      stored: 3,
      flagged: 1,
      viewer: 'owner@kroma.tv',
    });
  });

  it('is never cached, never shared across origins, and never an install', async () => {
    const headers = { 'cf-access-jwt-assertion': await said() };

    const res = await send(collector(), get(PATH, headers), CONFIGURED);

    expect(res.headers.get('cache-control')).toBe('no-store, private');
    expect(res.headers.get('vary')).toBe('Cf-Access-Jwt-Assertion, Cookie');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('strict-transport-security')).toContain('max-age=31536000');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(await res.text()).not.toContain('set-aside');
  });

  it.each([
    ['alone', (token: string) => `CF_Authorization=${token}`],
    ['among others', (token: string) => `theme=dark; CF_Authorization=${token}; lang=fr`],
  ])('takes the assertion of a browser session from its cookie, %s', async (_, cookie) => {
    const headers = { cookie: cookie(await said()) };

    const res = await send(collector(), get(PATH, headers), CONFIGURED);

    expect(res.status).toBe(200);
  });

  it('believes the header before the cookie', async () => {
    const headers = {
      'cf-access-jwt-assertion': 'not.a.jwt',
      cookie: `CF_Authorization=${await said()}`,
    };

    const res = await send(collector(), get(PATH, headers), CONFIGURED);

    expect(res.status).toBe(401);
  });

  it.each(['', 'theme=dark', 'XCF_Authorization=a.b.c'])(
    'turns away a caller whose cookie holds no assertion: %j',
    async (cookie) => {
      const res = await send(collector(), get(PATH, { cookie }), CONFIGURED);

      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'no access assertion' });
      expect(res.headers.get('cache-control')).toBe('no-store, private');
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
    },
  );

  it('turns away somebody who is not an administrator, and logs why without who', async () => {
    const headers = { 'cf-access-jwt-assertion': await said({ email: 'someone@else.example' }) };

    const res = await send(collector(), get(PATH, headers), CONFIGURED);

    expect(res.status).toBe(403);
    expect(logged.mock.calls).toEqual([
      ['{"event":"stats.access_denied","reason":"not an administrator of this collector"}'],
    ]);
  });
});
