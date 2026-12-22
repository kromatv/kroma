import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetKeyCache } from './keys';
import { AUD, OWNER, ownerClaims, serving, TEAM, type Team, team } from './test-support';
import { verify } from './verify';

const NOW = 1_800_000_000_000;
const NOW_SECS = NOW / 1000;
const HOUR = 60 * 60 * 1000;
const CONFIG = { teamDomain: TEAM, aud: AUD, emails: [OWNER] };

let access: Team;

const check = (token: string, fetcher = access.certs, nowMs = NOW) =>
  verify(token, CONFIG, { nowMs, fetcher });

beforeEach(async () => {
  resetKeyCache();
  access = await team();
});

describe('an assertion', () => {
  it.each([
    [{}],
    [{ aud: AUD }],
    [{ email: ' Owner@Kroma.tv ' }],
    [{ exp: NOW_SECS - 60 }],
    [{ nbf: NOW_SECS + 60 }],
  ])('lets a named administrator through with %o', async (claims) => {
    const token = await access.sign({ ...ownerClaims(NOW), ...claims });

    expect(await check(token)).toEqual({ ok: true, email: OWNER });
  });

  it.each([
    ['assertion is for another application', 401, { aud: ['b'.repeat(64)] }],
    ['assertion is from another team', 401, { iss: 'https://evil.cloudflareaccess.com' }],
    ['expired', 401, { exp: NOW_SECS - 61 }],
    ['not yet valid', 401, { nbf: NOW_SECS + 61 }],
    ['unexpected assertion claims', 401, { exp: 'tomorrow' }],
    ['not an administrator of this service', 403, { email: 'someone@else.example' }],
    ['not an administrator of this service', 403, { email: undefined }],
  ])('is refused as "%s"', async (reason, status, claims) => {
    const token = await access.sign({ ...ownerClaims(NOW), ...claims });

    expect(await check(token)).toEqual({ ok: false, status, reason });
  });

  it('is refused when a key the team does not publish signed it', async () => {
    const other = await team();
    const token = await other.sign(ownerClaims(NOW));

    expect(await check(token)).toEqual({ ok: false, status: 401, reason: 'bad signature' });
  });

  it('is refused when it names a key the team does not have', async () => {
    const token = await access.sign(ownerClaims(NOW));
    const certs = serving({ keys: [{ kid: 'kid-2', kty: 'RSA', n: 'AQAB', e: 'AQAB' }] });

    expect(await check(token, certs)).toEqual({
      ok: false,
      status: 401,
      reason: 'unknown signing key',
    });
  });

  it.each(['!', 'a', 'abc*', 'abcde', '', '\u{1F4A5}'])(
    'is refused rather than thrown on when its signature is "%s"',
    async (signature) => {
      const token = await access.sign(ownerClaims(NOW));
      const signed = token.slice(0, token.lastIndexOf('.'));

      expect(await check(`${signed}.${signature}`)).toMatchObject({ ok: false, status: 401 });
    },
  );

  it.each(['not.a.jwt', 'onlyonepart', '', '..'])('is refused when it is "%s"', async (token) => {
    expect(await check(token)).toEqual({
      ok: false,
      status: 401,
      reason: 'unexpected assertion header',
    });
  });
});

describe('the identity provider', () => {
  it.each([
    ['answers an error', serving({}, 500)],
    ['answers something else', serving({ keys: [] })],
    ['answers no JSON', () => Promise.resolve(new Response('<html>nope</html>'))],
  ])('lets nobody in when it %s', async (_, certs) => {
    const token = await access.sign(ownerClaims(NOW));

    expect(await check(token, certs)).toEqual({
      ok: false,
      status: 503,
      reason: 'cannot reach the identity provider',
    });
  });

  it('is asked for its keys once an hour', async () => {
    const certs = vi.fn(access.certs);
    const token = await access.sign({ ...ownerClaims(NOW), exp: NOW_SECS + 7200 });

    await check(token, certs);
    await check(token, certs, NOW + HOUR - 1);
    await check(token, certs, NOW + HOUR);

    expect(certs).toHaveBeenCalledTimes(2);
    expect(certs).toHaveBeenCalledWith(`https://${TEAM}/cdn-cgi/access/certs`);
  });
});
