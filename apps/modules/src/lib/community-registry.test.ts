import { RegistryDescriptor } from '@kromatv/registry';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { machineResponse } from './api';
import { communityRegistries } from './community-registry';
import { stubEdgeCache } from './edge-cache.fixture';
import { requestUrl } from './request-url.fixture';
import { INTEGRITY } from './signer.fixture';

const listed = vi.hoisted(() => {
  const none: unknown[] = [];
  return { registries: none };
});

vi.mock('../../community.json', () => ({ default: listed }));

const OFFICIAL = 'https://github.com/kromatv/modules/releases/download/modules/modules.json';
const LUMEN = {
  id: 'lumen',
  name: 'Lumen',
  author: 'Lumen',
  repo: 'lumen/kroma',
  url: 'https://lumen.test',
  prefix: 'io.lumen',
};
const ACME = { ...LUMEN, id: 'acme', name: 'Acme', url: 'https://acme.test', prefix: 'tv.acme' };

const ARTIFACT = { url: 'https://dl.test/a.kmod', size: 1, integrity: INTEGRITY };
const row = (id: string) => ({
  id,
  name: id,
  version: '1.0.0',
  tagline: 'Hi.',
  artifacts: [ARTIFACT],
});
const descriptor = { apiVersion: 1, name: 'Author', url: 'https://author.test', modules: [] };
const RECORD = {
  apiVersion: 1,
  id: 'io.lumen.notes',
  name: 'Notes',
  latest: '1.0.0',
  distTags: { latest: '1.0.0' },
  versions: { '1.0.0': { artifacts: [ARTIFACT] } },
};

const AUTHORS: Record<string, unknown> = {
  [OFFICIAL]: { schema: 2, modules: [{ id: 'io.lumen.maps', name: 'Maps', version: '1.0.0' }] },
  'https://lumen.test/registry.json': descriptor,
  'https://lumen.test/index.json': [row('io.lumen.notes'), row('io.lumen.maps')],
  'https://lumen.test/m/io.lumen.notes.json': RECORD,
  'https://acme.test/registry.json': descriptor,
  'https://acme.test/index.json': [row('tv.acme.notes')],
};

function web(documents: Record<string, unknown> = AUTHORS) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = requestUrl(input);
      return url in documents ? Response.json(documents[url]) : new Response('', { status: 404 });
    }),
  );
}

function listing(...registries: unknown[]) {
  vi.stubGlobal('caches', undefined);
  listed.registries = registries;
}

async function machine(path: string, init?: RequestInit): Promise<Response> {
  const request = new Request(`https://modules.kroma.tv${path}`, init);
  const res = await machineResponse(request, {}, { waitUntil: () => {} });
  if (!res) {
    throw new Error(`expected a machine response for ${path}`);
  }
  return res;
}

const Ids = z.array(z.object({ id: z.string() }));
const ids = async (res: Response) => Ids.parse(await res.json()).map((entry) => entry.id);

const stale = (url: string) =>
  `https://kroma-modules.cache/community-stale?url=${encodeURIComponent(url)}`;

afterEach(() => {
  listed.registries = [];
});

describe('the community registry', () => {
  it('describes itself under /community, listing every id it serves', async () => {
    listing(LUMEN, ACME);
    web();

    const res = await machine('/community/registry.json');

    expect(await res.json()).toEqual({
      apiVersion: 1,
      name: 'KROMA community',
      url: 'https://modules.kroma.tv/community',
      modules: ['io.lumen.notes', 'tv.acme.notes'],
    });
  });

  it('answers the descriptor at /community to a client that did not ask for a page', async () => {
    listing(LUMEN);
    web();

    const bodies = await Promise.all(
      ['/community', '/community/'].map(async (path) => (await machine(path)).json()),
    );

    expect(bodies.map((body) => RegistryDescriptor.parse(body).name)).toEqual([
      'KROMA community',
      'KROMA community',
    ]);
  });

  it('sends a browser at /community to the Community section of the page', async () => {
    const request = new Request('https://modules.kroma.tv/community', {
      headers: { accept: 'text/html' },
    });

    const res = await machineResponse(request, {}, { waitUntil: () => {} });

    expect(res?.status).toBe(302);
    expect(res?.headers.get('location')).toBe('/#community');
  });

  it('merges the index of every listed registry, less what the official catalog serves', async () => {
    listing(LUMEN, ACME);
    web();

    const res = await machine('/community/index.json');

    expect(await ids(res)).toEqual(['io.lumen.notes', 'tv.acme.notes']);
  });

  it('lets anyone cache its documents for five minutes', async () => {
    listing(LUMEN);
    web();

    const res = await machine('/community/index.json');

    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
  });

  it('skips a registry that cannot be read and still serves the others', async () => {
    listing(LUMEN, ACME);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    web({ ...AUTHORS, 'https://lumen.test/index.json': 'not an index' });

    expect(await ids(await machine('/community/index.json'))).toEqual(['tv.acme.notes']);
  });

  it('serves a registry from its week-old copy while the author host is down', async () => {
    const store = stubEdgeCache();
    listed.registries = [LUMEN];
    store.set(stale('https://lumen.test/registry.json'), Response.json(descriptor));
    store.set(stale('https://lumen.test/index.json'), Response.json([row('io.lumen.notes')]));
    web({ [OFFICIAL]: AUTHORS[OFFICIAL] });

    expect(await ids(await machine('/community/index.json'))).toEqual(['io.lumen.notes']);
  });

  it('serves a module record from the registry that reserved its prefix', async () => {
    listing(LUMEN, ACME);
    web();

    const res = await machine('/community/m/io.lumen.notes.json');

    expect(await res.json()).toEqual({ ...RECORD, icon: null });
  });

  it('404s a module no listed registry serves', async () => {
    listing(LUMEN, ACME);
    web();

    const statuses = await Promise.all(
      ['io.other.notes', 'io.lumen.maps', 'tv.kroma.vpn'].map(
        async (id) => (await machine(`/community/m/${id}.json`)).status,
      ),
    );

    expect(statuses).toEqual([404, 404, 404]);
  });
});

const shown = (id: string, summary: string) => ({
  id,
  name: id,
  version: '1.0.0',
  summary,
  icon: null,
});

describe('communityRegistries', () => {
  it('lists each registry with the modules it serves, as the page shows them', async () => {
    listing(LUMEN);
    web({
      ...AUTHORS,
      'https://lumen.test/index.json': [
        row('io.lumen.notes'),
        { ...row('io.lumen.lists'), tagline: undefined, description: 'Lists.' },
        { ...row('io.lumen.bare'), tagline: undefined },
      ],
    });

    const registries = await communityRegistries({}, () => {});

    expect(registries).toEqual([
      {
        ...LUMEN,
        modules: [
          shown('io.lumen.notes', 'Hi.'),
          shown('io.lumen.lists', 'Lists.'),
          shown('io.lumen.bare', ''),
        ],
      },
    ]);
  });

  it('leaves out a registry with nothing left to serve', async () => {
    listing(LUMEN);
    web({ ...AUTHORS, 'https://lumen.test/index.json': [row('io.lumen.maps')] });

    expect(await communityRegistries({}, () => {})).toEqual([]);
  });
});
