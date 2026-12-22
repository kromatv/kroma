import { describe, expect, it } from 'vitest';
import { hashOf, LicenceKey, newLicenceId, newLicenceKey } from './licence-key';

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
