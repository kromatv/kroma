import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LISTED_CERTIFICATE, LISTED_DUIDS } from './listed.fixture';
import {
  coversSet,
  duidsIn,
  keptDuids,
  keptUntil,
  readSamsungProfile,
  SAMSUNG_FILES,
  SAMSUNG_PROFILE,
} from './profile';

vi.mock('node:os', () => import('../../../shared/home.fixture'));

const { authorKey, authorChain, distributorKey, distributorChain } = SAMSUNG_FILES;

const keep = (...files: string[]) =>
  files.forEach((file) => writeFileSync(file, LISTED_CERTIFICATE));

beforeEach(() => {
  rmSync(SAMSUNG_PROFILE, { recursive: true, force: true });
  mkdirSync(SAMSUNG_PROFILE, { recursive: true });
});

describe('readSamsungProfile', () => {
  it('answers both halves once Samsung has issued both', () => {
    keep(authorKey, authorChain, distributorKey, distributorChain);

    expect(readSamsungProfile()).toEqual({
      name: 'samsung',
      author: { key: authorKey, chain: authorChain },
      distributor: { key: distributorKey, chain: distributorChain },
    });
  });

  it('answers nothing while a half is missing', () => {
    keep(authorKey, authorChain);

    expect(readSamsungProfile()).toBeNull();
  });
});

describe('duidsIn', () => {
  it('reads every set a distributor certificate lists', () => {
    const names =
      'URI:URN:tizen:packageid=, URI:URN:tizen:deviceid=1900A2C4D6E8, URI:URN:tizen:deviceid=AB12CD34EF56';

    expect(duidsIn(names)).toEqual(['1900A2C4D6E8', 'AB12CD34EF56']);
  });

  it('answers none for a certificate that lists no alternative name', () => {
    expect(duidsIn(undefined)).toEqual([]);
  });
});

describe('a kept chain', () => {
  it('says which sets it was issued for, and until when', () => {
    keep(distributorChain);

    expect(keptDuids()).toEqual(LISTED_DUIDS);
    expect(keptUntil(distributorChain)?.getUTCFullYear()).toBe(2126);
  });

  it('says nothing before it is kept', () => {
    expect(keptDuids()).toEqual([]);
    expect(keptUntil(distributorChain)).toBeNull();
  });

  it('says nothing when it holds no certificate', () => {
    writeFileSync(distributorChain, '');

    expect(keptDuids()).toEqual([]);
    expect(keptUntil(distributorChain)).toBeNull();
  });
});

describe('coversSet', () => {
  it('answers yes for a set the kept distributor certificate lists', () => {
    keep(authorChain, distributorChain);

    expect(coversSet('1900A2C4D6E8')).toBe(true);
  });

  it('answers no for a set the certificate does not list', () => {
    keep(authorChain, distributorChain);

    expect(coversSet('ZZ99ZZ99ZZ99')).toBe(false);
  });

  it('answers no once a kept certificate has run out', () => {
    keep(authorChain, distributorChain);
    vi.setSystemTime('2200-01-01');

    expect(coversSet('1900A2C4D6E8')).toBe(false);
  });

  it('answers no while a half is missing', () => {
    keep(distributorChain);

    expect(coversSet('1900A2C4D6E8')).toBe(false);
  });
});
