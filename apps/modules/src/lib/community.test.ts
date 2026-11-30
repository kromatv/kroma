import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REGISTRY_API_VERSION } from '@kromatv/registry';
import { describe, expect, it } from 'vitest';
import { CommunityList, loadCommunity, registryRoot } from './community';

const ENTRY = {
  id: 'acme-notes',
  name: 'Acme Notes',
  author: 'Acme',
  repo: 'acme/kroma-notes',
  url: 'https://acme.github.io/kroma-notes/registry.json',
};

const ROW = {
  id: 'tv.acme.notes',
  name: 'Notes',
  version: '0.2.0',
  tagline: 'Notes for the household.',
  artifacts: [{ url: 'https://dl.test/n.kmod', size: 1, integrity: `sha256-${'A'.repeat(43)}=` }],
};

function registry(documents: Record<string, unknown>) {
  return async (url: string) => {
    if (!(url in documents)) {
      throw new Error(`${url}: HTTP 404`);
    }
    return documents[url];
  };
}

const descriptor = (modules: string[]) => ({
  apiVersion: REGISTRY_API_VERSION,
  name: 'Acme',
  url: 'https://acme.github.io/kroma-notes',
  modules,
});

describe('CommunityList', () => {
  it('accepts the list this repository serves', () => {
    const file = readFileSync(join(import.meta.dirname, '../../community.json'), 'utf8');

    expect(CommunityList.safeParse(JSON.parse(file)).success).toBe(true);
  });

  it('accepts a registry named by its root or by its descriptor', () => {
    const list = {
      registries: [ENTRY, { ...ENTRY, id: 'other', url: 'https://mods.example.org' }],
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
      registries: [ENTRY, { ...ENTRY, id: 'again', url: 'https://acme.github.io/kroma-notes/' }],
    };

    expect(CommunityList.safeParse(list).success).toBe(false);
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

describe('loadCommunity', () => {
  it('lists each module a registry serves, summed up by its tagline', async () => {
    const fetchJson = registry({
      'https://acme.github.io/kroma-notes/registry.json': descriptor(['tv.acme.notes']),
      'https://acme.github.io/kroma-notes/index.json': [ROW],
    });

    const { registries } = await loadCommunity({ registries: [ENTRY] }, fetchJson);

    expect(registries).toEqual([
      {
        ...ENTRY,
        modules: [
          {
            id: 'tv.acme.notes',
            name: 'Notes',
            version: '0.2.0',
            summary: 'Notes for the household.',
            icon: null,
          },
        ],
      },
    ]);
  });

  it('skips a registry that does not answer and keeps the others', async () => {
    const other = { ...ENTRY, id: 'other', url: 'https://other.test' };
    const fetchJson = registry({
      'https://other.test/registry.json': descriptor(['tv.acme.notes']),
      'https://other.test/index.json': [ROW],
    });

    const { registries, skipped } = await loadCommunity({ registries: [ENTRY, other] }, fetchJson);

    expect(registries.map((r) => r.id)).toEqual(['other']);
    expect(skipped).toEqual([expect.stringContaining('acme-notes: Error: https://acme.github.io')]);
  });

  it('skips a registry whose documents do not parse', async () => {
    const fetchJson = registry({
      'https://acme.github.io/kroma-notes/registry.json': descriptor(['tv.acme.notes']),
      'https://acme.github.io/kroma-notes/index.json': [{ id: 'tv.acme.notes' }],
    });

    const { registries, skipped } = await loadCommunity({ registries: [ENTRY] }, fetchJson);

    expect(registries).toEqual([]);
    expect(skipped).toHaveLength(1);
  });

  it('skips a registry that serves no module', async () => {
    const fetchJson = registry({
      'https://acme.github.io/kroma-notes/registry.json': descriptor([]),
      'https://acme.github.io/kroma-notes/index.json': [],
    });

    const { skipped } = await loadCommunity({ registries: [ENTRY] }, fetchJson);

    expect(skipped).toEqual(['acme-notes: Error: serves no module']);
  });
});
