import { beforeEach, describe, expect, it, vi } from 'vitest';
import { verify } from './access';
import { type AccessConfig, configFrom } from './access-config';
import { AUD, assertionOf, claims, KID, keypair, published, TEAM } from './assertion.fixture';
import { resetKeyCache } from './signing-keys';

const NOW = 1_800_000_000_000;
const NOW_SECS = NOW / 1000;
const HOUR_MS = 60 * 60 * 1000;
const SKEW_SECS = 60;

const config: AccessConfig = { teamDomain: TEAM, aud: AUD, emails: ['owner@kroma.tv'] };

const refused = (status: number, reason: string) => ({ ok: false, status, reason });

function answering(document: unknown) {
  return vi.fn<typeof fetch>(() => Promise.resolve(Response.json(document)));
}

let pair: CryptoKeyPair;
let certs: ReturnType<typeof answering>;

beforeEach(async () => {
  resetKeyCache();
  pair = await keypair();
  certs = answering(await published(pair));
});

const judged = (token: string | undefined, fetcher: typeof fetch = certs, nowMs = NOW) =>
  verify(token, config, { nowMs, fetcher });

const judgedClaims = async (overrides: Record<string, unknown>) =>
  judged(await assertionOf(pair, claims(NOW, overrides)));

describe('the settings that open the administrator route', () => {
  it('are read trimmed, with every email lowercased', () => {
    const env = {
      ACCESS_TEAM_DOMAIN: ` ${TEAM} `,
      ACCESS_AUD: ` ${AUD} `,
      ADMIN_EMAILS: 'Owner@Kroma.tv, second@kroma.tv ,',
    };

    expect(configFrom(env)).toEqual({
      teamDomain: TEAM,
      aud: AUD,
      emails: ['owner@kroma.tv', 'second@kroma.tv'],
    });
  });

  it.each([
    ['nothing at all', {}],
    ['no team', { ACCESS_AUD: AUD, ADMIN_EMAILS: 'a@b.c' }],
    ['a blank team', { ACCESS_TEAM_DOMAIN: ' ', ACCESS_AUD: AUD, ADMIN_EMAILS: 'a@b.c' }],
    ['no audience', { ACCESS_TEAM_DOMAIN: TEAM, ADMIN_EMAILS: 'a@b.c' }],
    ['a blank audience', { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: ' ', ADMIN_EMAILS: 'a@b.c' }],
    ['no administrator', { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD }],
    ['only blanks', { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: '  ,  ' }],
  ])('keep it shut with %s', (_, env) => {
    expect(configFrom(env)).toBeNull();
  });
});

describe('an administrator', () => {
  it('is let through and named', async () => {
    expect(await judgedClaims({})).toEqual({ ok: true, email: 'owner@kroma.tv' });
  });

  it('is recognised whatever the spelling of the email', async () => {
    expect(await judgedClaims({ email: ' Owner@KROMA.tv ' })).toEqual({
      ok: true,
      email: 'owner@kroma.tv',
    });
  });

  it('is let through when the audience is a single string', async () => {
    expect(await judgedClaims({ aud: AUD })).toMatchObject({ ok: true });
  });

  it.each([
    ['expired a minute ago', { exp: NOW_SECS - SKEW_SECS }],
    ['starts in a minute', { nbf: NOW_SECS + SKEW_SECS }],
  ])('is let through while the clocks differ by a minute: %s', async (_, overrides) => {
    expect(await judgedClaims(overrides)).toMatchObject({ ok: true });
  });
});

describe('an assertion that is not one', () => {
  it.each([undefined, ''])('is refused when the request carries %j', async (token) => {
    expect(await judged(token)).toEqual(refused(401, 'no access assertion'));
  });

  it.each(['onlyonepart', 'two.parts', '.claims.signature', 'header..signature'])(
    'is refused when a part is missing: %s',
    async (token) => {
      expect(await judged(token)).toEqual(refused(401, 'malformed assertion'));
    },
  );

  it.each(['not.a.jwt', '!.a.b', 'bnVsbA.a.b'])(
    'is refused when its header cannot be read: %s',
    async (token) => {
      expect(await judged(token)).toEqual(refused(401, 'unexpected assertion header'));
    },
  );

  it.each([
    ['another algorithm', { alg: 'none', kid: KID }],
    ['no key', { alg: 'RS256' }],
    ['a blank key', { alg: 'RS256', kid: '' }],
  ])('is refused when its header names %s', async (_, header) => {
    const token = await assertionOf(pair, claims(NOW), header);

    expect(await judged(token)).toEqual(refused(401, 'unexpected assertion header'));
    expect(certs).not.toHaveBeenCalled();
  });

  it.each(['!', 'a', 'abc*', 'abcde', '💥'])(
    'is refused rather than thrown on when its signature is %s',
    async (signature) => {
      const [header, said] = (await assertionOf(pair, claims(NOW))).split('.');

      expect(await judged(`${header}.${said}.${signature}`)).toMatchObject({
        ok: false,
        status: 401,
      });
    },
  );

  it('is refused when it ends before its signature', async () => {
    const [header, said] = (await assertionOf(pair, claims(NOW))).split('.');

    expect(await judged(`${header}.${said}.`)).toEqual(refused(401, 'malformed assertion'));
    expect(await judged(`${header}.${said}.!`)).toEqual(refused(401, 'malformed assertion'));
  });
});

describe('an assertion the team did not sign', () => {
  it('is refused when its signature was changed', async () => {
    const token = await assertionOf(pair, claims(NOW));

    expect(await judged(`${token.slice(0, -6)}AAAAAA`)).toEqual(refused(401, 'bad signature'));
  });

  it('is refused when another key made it under a published name', async () => {
    const token = await assertionOf(await keypair(), claims(NOW));

    expect(await judged(token)).toEqual(refused(401, 'bad signature'));
  });

  it('is refused when its key is not published', async () => {
    const token = await assertionOf(pair, claims(NOW), { alg: 'RS256', kid: 'kid-2' });

    expect(await judged(token)).toEqual(refused(401, 'unknown signing key'));
  });
});

describe('a signed assertion that opens nothing', () => {
  it.each([
    ['no expiry', { exp: undefined }],
    ['no audience', { aud: undefined }],
    ['a blank issuer', { iss: '' }],
    ['an email that is not text', { email: 3 }],
  ])('is refused with %s', async (_, overrides) => {
    expect(await judgedClaims(overrides)).toEqual(refused(401, 'unexpected assertion claims'));
  });

  it.each([[['b'.repeat(64)]], ['b'.repeat(64)], [[]]])(
    'is refused when it was minted for %j',
    async (aud) => {
      expect(await judgedClaims({ aud })).toEqual(
        refused(401, 'assertion is for another application'),
      );
    },
  );

  it.each(['https://evil.cloudflareaccess.com', TEAM])(
    'is refused when it was issued by %s',
    async (iss) => {
      expect(await judgedClaims({ iss })).toEqual(refused(401, 'assertion is from another team'));
    },
  );

  it('is refused once it expired', async () => {
    expect(await judgedClaims({ exp: NOW_SECS - SKEW_SECS - 1 })).toEqual(refused(401, 'expired'));
  });

  it('is refused before it starts', async () => {
    expect(await judgedClaims({ nbf: NOW_SECS + SKEW_SECS + 1 })).toEqual(
      refused(401, 'not yet valid'),
    );
  });

  it.each([{ email: 'someone@else.example' }, { email: ' ' }, { email: undefined }])(
    'is refused for somebody who is not an administrator: %j',
    async (overrides) => {
      expect(await judgedClaims(overrides)).toEqual(
        refused(403, 'not an administrator of this collector'),
      );
    },
  );
});

describe('the keys of the identity provider', () => {
  it('are asked of the team, and kept for an hour', async () => {
    const token = await assertionOf(pair, claims(NOW, { exp: NOW_SECS + 2 * HOUR_MS }));

    await judged(token);
    await judged(token, certs, NOW + HOUR_MS - 1);
    expect(certs.mock.calls).toEqual([[`https://${TEAM}/cdn-cgi/access/certs`]]);

    await judged(token, certs, NOW + HOUR_MS);
    expect(certs).toHaveBeenCalledTimes(2);
  });

  it('are asked again for another team', async () => {
    const token = await assertionOf(pair, claims(NOW));
    await judged(token);

    const other = { ...config, teamDomain: 'other.cloudflareaccess.com' };
    const verdict = await verify(token, other, { nowMs: NOW, fetcher: certs });

    expect(verdict).toEqual(refused(401, 'assertion is from another team'));
    expect(certs).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['answers an error', () => Response.json({}, { status: 500 })],
    ['answers something that is not JSON', () => new Response('<html>nope</html>')],
    ['publishes no key', () => Response.json({ keys: [] })],
    ['publishes keys of another kind', () => Response.json({ keys: [{ kid: KID, kty: 'EC' }] })],
  ])('refuse everybody when the provider %s', async (_, answer) => {
    const token = await assertionOf(pair, claims(NOW));

    const verdict = await judged(token, () => Promise.resolve(answer()));

    expect(verdict).toEqual(refused(503, 'cannot reach the identity provider'));
  });

  it('are asked again after an answer that could not be used', async () => {
    const token = await assertionOf(pair, claims(NOW));
    await judged(token, answering({}));

    expect(await judged(token)).toMatchObject({ ok: true });
  });
});
