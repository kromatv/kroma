import { b64url } from '@kromatv/relay-grant';
import { describe, expect, it } from 'vitest';
import { firstKeyOf, hashOf, LicenceKey, newLicenceId, newLicenceKey } from './licence-key';
import { VECTORS } from './test-support';

const KEY = 'KROMA-0123A-BCDEF-GHJKM-NPQRS-TVWXY';

describe('a licence key', () => {
  it.each([
    'kroma-0123a-bcdef-ghjkm-npqrs-tvwxy',
    ' 0123ABCDEFGHJKMNPQRSTVWXY ',
    'KROMA o123a-bcdef ghjkm-npqrs-tvwxy',
    'KROMA-0I23A-BCDEF-GHJKM-NPQRS-TVWXY',
    'KROMA-0l23A-BCDEF-GHJKM-NPQRS-TVWXY',
  ])('is read from %s', (typed) => {
    expect(LicenceKey.parse(typed)).toBe(KEY);
  });

  it.each(['', 'KROMA', `${KEY}0`, KEY.slice(0, -1), KEY.replace('Y', 'U'), 'x'.repeat(65)])(
    'is not read from "%s"',
    (typed) => {
      expect(LicenceKey.safeParse(typed).success).toBe(false);
    },
  );

  it('is new every time and reads back as itself', () => {
    const first = newLicenceKey();
    const second = newLicenceKey();

    expect(first).not.toBe(second);
    expect(LicenceKey.parse(first)).toBe(first);
  });

  it('bought by a subscription is the same each time, and another for any other', async () => {
    const [seed, other] = [VECTORS.issuer.seed, VECTORS.relay.seed];

    const key = await firstKeyOf('sub_1', seed);

    expect(LicenceKey.parse(key)).toBe(key);
    expect(await firstKeyOf('sub_1', seed)).toBe(key);
    expect(await firstKeyOf('sub_2', seed)).not.toBe(key);
    expect(await firstKeyOf('sub_1', other)).not.toBe(key);
  });

  it('bought by a subscription is worked out as it was for whoever bought it first', async () => {
    const seed = b64url(new Uint8Array(32).fill(7));

    expect(await firstKeyOf('sub_1', seed)).toBe('KROMA-CK5EF-96N1W-2D0VF-55AB1-PJS8E');
  });

  it('is stored as a hash that does not hold it', async () => {
    const hash = await hashOf(KEY);

    expect(hash).toHaveLength(43);
    expect(hash).not.toContain('0123A');
    expect(await hashOf(newLicenceKey())).not.toBe(hash);
  });
});

describe('a licence id', () => {
  it('is random', () => {
    expect(newLicenceId()).toMatch(/^lic_[\w-]{22}$/);
    expect(newLicenceId()).not.toBe(newLicenceId());
  });
});
