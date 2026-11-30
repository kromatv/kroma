import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CommunityList, prefixCovers, registryRoot } from './community';

const ENTRY = {
  id: 'acme-notes',
  name: 'Acme Notes',
  author: 'Acme',
  repo: 'acme/kroma-notes',
  url: 'https://acme.github.io/kroma-notes/registry.json',
  prefix: 'tv.acme',
};

const KEY = `ed25519-${'A'.repeat(43)}=`;

describe('CommunityList', () => {
  it('accepts the list this repository serves', () => {
    const file = readFileSync(join(import.meta.dirname, '../../community.json'), 'utf8');

    expect(CommunityList.safeParse(JSON.parse(file)).success).toBe(true);
  });

  it('accepts a registry named by its root or by its descriptor', () => {
    const list = {
      registries: [
        ENTRY,
        { ...ENTRY, id: 'other', url: 'https://mods.example.org', prefix: 'org.example' },
      ],
    };

    expect(CommunityList.safeParse(list).success).toBe(true);
  });

  it('refuses a registry that is not served over https', () => {
    const list = { registries: [{ ...ENTRY, url: 'http://acme.github.io/kroma-notes' }] };

    expect(CommunityList.safeParse(list).success).toBe(false);
  });

  it('refuses a URL that names another document than the descriptor', () => {
    const list = { registries: [{ ...ENTRY, url: 'https://acme.github.io/x/index.json' }] };

    expect(CommunityList.safeParse(list).success).toBe(false);
  });

  it('refuses the same registry listed twice under two ids', () => {
    const list = {
      registries: [
        ENTRY,
        { ...ENTRY, id: 'again', url: 'https://acme.github.io/kroma-notes/', prefix: 'org.again' },
      ],
    };

    expect(CommunityList.safeParse(list).success).toBe(false);
  });

  it('refuses a prefix of a single label', () => {
    const list = { registries: [{ ...ENTRY, prefix: 'acme' }] };

    expect(CommunityList.safeParse(list).success).toBe(false);
  });

  it('refuses the official namespace and anything under it', () => {
    const lists = ['tv.kroma', 'tv.kroma.extra'].map((prefix) => ({
      registries: [{ ...ENTRY, prefix }],
    }));

    expect(lists.map((list) => CommunityList.safeParse(list).success)).toEqual([false, false]);
  });

  it('accepts a prefix that only starts with the same letters as the official one', () => {
    const list = { registries: [{ ...ENTRY, prefix: 'tv.kromatic' }] };

    expect(CommunityList.safeParse(list).success).toBe(true);
  });

  it('refuses two registries reserving the same prefix or one inside the other', () => {
    const pairs = [
      ['tv.acme', 'tv.acme'],
      ['tv.acme', 'tv.acme.notes'],
      ['tv.acme.notes', 'tv.acme'],
    ];
    const lists = pairs.map(([first, second]) => ({
      registries: [
        { ...ENTRY, prefix: first },
        { ...ENTRY, id: 'other', url: 'https://other.test', prefix: second },
      ],
    }));

    expect(lists.map((list) => CommunityList.safeParse(list).success)).toEqual([
      false,
      false,
      false,
    ]);
  });

  it('accepts a public key the registry signs with, and refuses one that is not a key', () => {
    const lists = [KEY, 'ed25519-short'].map((publicKey) => ({
      registries: [{ ...ENTRY, publicKey }],
    }));

    expect(lists.map((list) => CommunityList.safeParse(list).success)).toEqual([true, false]);
  });

  it('refuses a field the list does not define', () => {
    const list = { registries: [{ ...ENTRY, verified: true }] };

    expect(CommunityList.safeParse(list).success).toBe(false);
  });
});

describe('registryRoot', () => {
  it('drops the descriptor and the trailing slash off a registry URL', () => {
    expect(
      ['https://a.test/x/registry.json', 'https://a.test/x/', 'https://a.test/x'].map(registryRoot),
    ).toEqual(['https://a.test/x', 'https://a.test/x', 'https://a.test/x']);
  });
});

describe('prefixCovers', () => {
  it('covers the prefix itself and every id under it, and nothing that only shares letters', () => {
    const ids = ['io.lumen', 'io.lumen.notes', 'io.lumen.a.b', 'io.lumenx', 'io.lume', 'io'];

    expect(ids.map((id) => prefixCovers('io.lumen', id))).toEqual([
      true,
      true,
      true,
      false,
      false,
      false,
    ]);
  });
});
