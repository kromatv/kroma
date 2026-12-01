import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CommunityList } from './community';
import { type CommunityReading, readModule, readSources } from './community-sources';
import { requestUrl } from './request-url.fixture';
import { INTEGRITY, signer } from './signer.fixture';

const LUMEN = {
  id: 'lumen',
  name: 'Lumen',
  author: 'Lumen',
  repo: 'lumen/kroma',
  url: 'https://lumen.test/kroma',
  prefix: 'io.lumen',
};
const ACME = { ...LUMEN, id: 'acme', url: 'https://acme.test/registry.json', prefix: 'tv.acme' };

const ARTIFACT = { url: 'https://dl.test/a.kmod', size: 1, integrity: INTEGRITY };
const row = (id: string) => ({ id, name: id, version: '1.0.0', artifacts: [ARTIFACT] });
const descriptor = { apiVersion: 1, name: 'Lumen', url: 'https://elsewhere.test', modules: [] };

const READING: CommunityReading = { official: new Set(), waitUntil: () => {} };

function web(documents: Record<string, unknown>) {
  const asked: string[] = [];
  vi.stubGlobal('caches', undefined);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = requestUrl(input);
      asked.push(url);
      return url in documents ? Response.json(documents[url]) : new Response('', { status: 404 });
    }),
  );
  return asked;
}

const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);

const list = (...registries: CommunityList['registries']): CommunityList => ({ registries });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const lumen = (served: unknown) => ({
  'https://lumen.test/kroma/registry.json': descriptor,
  'https://lumen.test/kroma/index.json': [row('io.lumen.notes')],
  'https://lumen.test/kroma/m/io.lumen.notes.json': served,
});

const record = (artifact: object) => ({
  apiVersion: 1,
  id: 'io.lumen.notes',
  name: 'Notes',
  latest: '1.0.0',
  versions: { '1.0.0': { artifacts: [artifact] } },
});

describe('readSources', () => {
  it('reads the descriptor at the listed url, then the index beside it', async () => {
    const asked = web({
      'https://lumen.test/kroma/registry.json': descriptor,
      'https://lumen.test/kroma/index.json': [row('io.lumen.notes')],
    });

    const [source] = await readSources(list(LUMEN), READING);

    expect(asked).toEqual([
      'https://lumen.test/kroma/registry.json',
      'https://lumen.test/kroma/index.json',
    ]);
    expect(source?.indexUrl).toBe('https://lumen.test/kroma/index.json');
    expect(source?.modules.map((m) => m.id)).toEqual(['io.lumen.notes']);
  });

  it('keeps from each registry only the ids under its own prefix', async () => {
    web({
      'https://lumen.test/kroma/registry.json': descriptor,
      'https://lumen.test/kroma/index.json': [row('io.lumen.notes'), row('tv.acme.notes')],
      'https://acme.test/registry.json': descriptor,
      'https://acme.test/index.json': [row('tv.acme.notes'), row('io.lumen.maps')],
    });

    const sources = await readSources(list(LUMEN, ACME), READING);

    expect(sources.map((s) => s.modules.map((m) => m.id))).toEqual([
      ['io.lumen.notes'],
      ['tv.acme.notes'],
    ]);
  });

  it('drops an id the official catalog serves', async () => {
    web({
      'https://lumen.test/kroma/registry.json': descriptor,
      'https://lumen.test/kroma/index.json': [row('io.lumen.notes'), row('io.lumen.maps')],
    });

    const [source] = await readSources(list(LUMEN), {
      ...READING,
      official: new Set(['io.lumen.maps']),
    });

    expect(source?.modules.map((m) => m.id)).toEqual(['io.lumen.notes']);
  });

  it('skips and logs a registry that does not answer, and keeps the others', async () => {
    const logged = quiet();
    web({
      'https://acme.test/registry.json': descriptor,
      'https://acme.test/index.json': [row('tv.acme.notes')],
    });

    const sources = await readSources(list(LUMEN, ACME), READING);

    expect(sources.map((s) => s.entry.id)).toEqual(['acme']);
    expect(logged).toHaveBeenCalledWith('community registry skipped', 'lumen', expect.any(Error));
  });

  it('skips a registry that speaks a newer contract than this site', async () => {
    quiet();
    web({
      'https://lumen.test/kroma/registry.json': { ...descriptor, apiVersion: 99 },
      'https://lumen.test/kroma/index.json': [row('io.lumen.notes')],
    });

    expect(await readSources(list(LUMEN), READING)).toEqual([]);
  });
});

describe('readModule', () => {
  it('reads the record beside the index and keeps the signatures it serves', async () => {
    const author = signer();
    const signed = { ...ARTIFACT, signature: author.signature('io.lumen.notes', '1.0.0') };
    web({
      ...lumen(record(signed)),
      'https://lumen.test/kroma/index.json': [{ ...row('io.lumen.notes'), artifacts: [signed] }],
    });

    const found = await readModule(
      list({ ...LUMEN, publicKey: author.key }),
      'io.lumen.notes',
      READING,
    );

    expect(found?.versions['1.0.0']?.artifacts).toEqual([signed]);
  });

  it('asks no one for an id outside every prefix', async () => {
    const asked = web(lumen(record(ARTIFACT)));

    const found = await readModule(list(LUMEN), 'io.other.notes', READING);

    expect(found).toBeNull();
    expect(asked).toEqual([]);
  });

  it('answers nothing for an id its registry does not list', async () => {
    const asked = web(lumen(record(ARTIFACT)));

    const found = await readModule(list(LUMEN), 'io.lumen.maps', READING);

    expect(found).toBeNull();
    expect(asked).not.toContain('https://lumen.test/kroma/m/io.lumen.maps.json');
  });

  it('answers nothing for a record that names another module', async () => {
    web(lumen({ ...record(ARTIFACT), id: 'io.lumen.other' }));

    expect(await readModule(list(LUMEN), 'io.lumen.notes', READING)).toBeNull();
  });

  it('answers nothing and logs when the author host cannot be read', async () => {
    const logged = quiet();
    web({});

    const found = await readModule(list(LUMEN), 'io.lumen.notes', READING);

    expect(found).toBeNull();
    expect(logged).toHaveBeenCalled();
  });
});
